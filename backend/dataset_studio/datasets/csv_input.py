import csv
import io
import os
import re
import stat
from contextlib import contextmanager
from pathlib import Path

import pandas as pd

from dataset_studio.errors import StudioError
from dataset_studio.schemas import Column, ImportOptions, Preview

MAX_BYTES = 32 * 1024 * 1024
MAX_COLUMNS = 200
MAX_CELLS = 2_000_000
MAX_ROWS = 500_000
MAX_FIELD = 32_768
EXAMPLE = Path(__file__).resolve().parents[1] / "examples" / "retail_orders.csv"

NUMBER = re.compile(r"[+-]?(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?")
INTEGER = re.compile(r"[+-]?(?:0|[1-9][0-9]*)")
LEADING_ZERO = re.compile(r"[+-]?0[0-9]+")
ISO_DATE = re.compile(r"\d{4}-\d{2}-\d{2}(?:[T ].+)?")


def file_format(name: str):
    suffix = Path(name).suffix.lower()
    if suffix not in {".csv", ".tsv"}:
        raise StudioError("UNSUPPORTED_FORMAT", "Select a CSV or TSV file.")
    return "tsv" if suffix == ".tsv" else "csv"


@contextmanager
def source_file(value: str):
    requested = Path(value)
    file_format(requested.name)
    if not requested.is_absolute() or "\0" in value:
        raise StudioError("INVALID_PATH", "Select a local file with an absolute path.")
    try:
        path = requested.resolve(strict=True)
        flags = os.O_RDONLY | getattr(os, "O_BINARY", 0) | getattr(os, "O_NONBLOCK", 0)
        with os.fdopen(os.open(path, flags), "rb") as file:
            info = os.fstat(file.fileno())
            if not stat.S_ISREG(info.st_mode):
                raise StudioError("INVALID_PATH", "Select a regular file.")
            if not 0 < info.st_size <= MAX_BYTES:
                validate_size(info.st_size)
            yield file.read(MAX_BYTES + 1), requested.name, str(requested)
    except FileNotFoundError as exc:
        raise StudioError(
            "FILE_NOT_FOUND", "This file may have been moved or deleted.", 404
        ) from exc
    except (OSError, RuntimeError) as exc:
        raise StudioError("FILE_UNREADABLE", "The selected file could not be read.") from exc


def validate_size(size: int):
    if not size:
        raise StudioError("EMPTY_FILE", "The selected file is empty.")
    if size > MAX_BYTES:
        raise StudioError("FILE_TOO_LARGE", "Imports are limited to 32 MiB.", 413)


def select_delimiter(text: str, name: str, options: ImportOptions) -> str:
    if options.delimiter != "auto":
        return options.delimiter
    pending = io.StringIO(text, newline="")
    for _ in range(options.skip_rows):
        if not pending.readline():
            break
    start = pending.tell()
    default = "\t" if file_format(name) == "tsv" else ","
    candidates = {}
    for delimiter in (",", ";", "\t", "|"):
        pending.seek(start)
        reader = csv.reader(pending, delimiter=delimiter, strict=True)
        widths = []
        try:
            for row in reader:
                if row:
                    widths.append(len(row))
                if len(widths) == 12:
                    break
        except csv.Error:
            pass
        if widths and widths[0] > 1:
            candidates[delimiter] = (widths.count(widths[0]), delimiter == default)
    return max(candidates, key=candidates.__getitem__) if candidates else default


def infer(values: pd.Series, decimal: str) -> tuple[pd.Series, str]:
    present = values.dropna()
    if present.empty:
        return values, "empty"
    lowered = present.str.lower()
    if lowered.isin(["true", "false"]).all():
        return values.str.lower().map({"true": True, "false": False}).astype("boolean"), "boolean"
    if present.str.fullmatch(INTEGER).all() and present.str.len().max() <= 20:
        integers = [int(value) for value in present]
        if min(integers) >= -(2**63) and max(integers) < 2**63:
            result = pd.Series(pd.NA, index=values.index, dtype="Int64")
            result.loc[present.index] = integers
            return result, "integer"
        return values, "category"
    if present.str.fullmatch(LEADING_ZERO).any() or present.str.fullmatch(INTEGER).all():
        return values, "category"
    normalized = present.str.replace(decimal, ".", regex=False) if decimal != "." else present
    if decimal == "," and present.str.contains(".", regex=False).any():
        return values, "category"
    infinity = lowered.isin(["inf", "+inf", "-inf", "infinity", "+infinity", "-infinity"])
    ordinary = normalized.str.fullmatch(NUMBER)
    if (ordinary | infinity).all():
        numbers = normalized.map(float)
        if numbers[ordinary].abs().eq(float("inf")).any():
            return values, "category"
        result = pd.Series(float("nan"), index=values.index)
        result.loc[present.index] = numbers
        return result, "number"
    if present.str.fullmatch(ISO_DATE).all():
        dates = pd.to_datetime(values, format="ISO8601", utc=True, errors="coerce")
        if dates.notna().sum() == len(present):
            return dates, "datetime"
    return values, "category"


def parse_csv(
    content: bytes, name: str, options: ImportOptions, *, preview: bool = False
) -> tuple[pd.DataFrame, list[Column], str]:
    file_format(name)
    validate_size(len(content))
    try:
        text = content.decode(options.encoding)
    except UnicodeError as exc:
        raise StudioError(
            "INVALID_ENCODING", "Cannot decode this file. Choose another encoding."
        ) from exc
    if "\0" in text:
        raise StudioError("INVALID_ENCODING", "The decoded file contains NUL characters.")
    delimiter = select_delimiter(text, name, options)
    reader = csv.reader(io.StringIO(text, newline=""), delimiter=delimiter, strict=True)
    try:
        for _ in range(options.skip_rows):
            next(reader, None)
        first = next((row for row in reader if row), None)
        if first is None:
            raise StudioError("EMPTY_FILE", "No CSV records were found with these settings.")
        if len(first) > MAX_COLUMNS:
            raise StudioError("TOO_MANY_COLUMNS", f"Imports are limited to {MAX_COLUMNS} columns.")
        names = (
            [name.strip() for name in first]
            if options.header
            else [f"Column {index + 1}" for index in range(len(first))]
        )
        if any(not label or len(label) > 512 for label in names):
            raise StudioError("INVALID_HEADER", "Header names must contain 1–512 characters.")
        if len(names) != len(set(names)):
            raise StudioError("DUPLICATE_COLUMNS", "Column names must be unique.")
        missing = {"", "nan", *options.missing_values}
        rows = [] if options.header else [_record(first, missing, reader.line_num)]
        for row in reader:
            if not row:
                continue
            if len(row) != len(names):
                raise StudioError(
                    "CSV_ROW_WIDTH",
                    f"Line {reader.line_num} contains {len(row)} fields; expected {len(names)}.",
                    line=reader.line_num,
                    expected=len(names),
                    actual=len(row),
                )
            rows.append(_record(row, missing, reader.line_num))
            if preview and len(rows) >= 12:
                break
            if len(rows) > MAX_ROWS or len(rows) * len(names) > MAX_CELLS:
                raise StudioError(
                    "DATASET_LIMIT", "The dataset exceeds the row or cell limit.", 413
                )
    except csv.Error as exc:
        raise StudioError(
            "INVALID_CSV", f"Malformed CSV at line {reader.line_num}.", line=reader.line_num
        ) from exc
    frame = pd.DataFrame(rows, columns=names, dtype="string")
    columns = []
    for name in names:
        frame[name], kind = infer(frame[name], options.decimal)
        columns.append(Column(name=name, kind=kind))
    return frame, columns, delimiter


def _record(row: list[str], missing: set[str], line: int) -> list[str | None]:
    if any(len(value) > MAX_FIELD for value in row):
        raise StudioError("FIELD_TOO_LONG", f"A field at line {line} exceeds 32,768 characters.")
    return [None if value in missing or value.lower() == "nan" else value for value in row]


def preview_csv(content: bytes, name: str, options: ImportOptions) -> Preview:
    from dataset_studio.datasets.values import table

    frame, columns, delimiter = parse_csv(content, name, options, preview=True)
    return Preview(
        name=name, delimiter=delimiter, columns=columns, rows=table(frame), disk_bytes=len(content)
    )
