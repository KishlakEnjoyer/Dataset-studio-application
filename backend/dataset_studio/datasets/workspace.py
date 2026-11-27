import csv
import io
from dataclasses import dataclass, field
from datetime import UTC, datetime
from threading import Lock
from uuid import uuid4

import pandas as pd

from dataset_studio.analysis.profile import detail, distribution, overview
from dataset_studio.datasets.csv_input import EXAMPLE, file_format, parse_csv, source_file
from dataset_studio.datasets.values import cell, table
from dataset_studio.errors import StudioError
from dataset_studio.schemas import (
    Cell,
    ColumnDetail,
    ColumnFilter,
    Dataset,
    Distribution,
    ExportRows,
    FileImport,
    ImportOptions,
    Overview,
    Row,
    RowQuery,
    Rows,
)


@dataclass
class ActiveDataset:
    info: Dataset
    frame: pd.DataFrame
    lock: Lock = field(default_factory=Lock)
    profile: Overview | None = None
    details: dict[str, ColumnDetail] = field(default_factory=dict)
    charts: dict[tuple[str, int, int], Distribution] = field(default_factory=dict)

    def inspect(self) -> Overview:
        with self.lock:
            if self.profile is None:
                self.profile = overview(self.info, self.frame)
            return self.profile

    def column(self, index: int) -> str:
        if index >= len(self.info.columns):
            raise StudioError("COLUMN_NOT_FOUND", "Column could not be found.", 404)
        return self.info.columns[index].name

    def get_column_detail(self, index: int) -> ColumnDetail:
        name = self.column(index)
        summary = self.inspect().columns[index]
        with self.lock:
            if name not in self.details:
                self.details[name] = detail(self.frame[name], summary)
            return self.details[name]

    def get_distribution(self, index: int, bins: int, top: int) -> Distribution:
        name = self.column(index)
        key = (name, bins, top)
        with self.lock:
            if key not in self.charts:
                if len(self.charts) >= 32:
                    del self.charts[next(iter(self.charts))]
                self.charts[key] = distribution(
                    self.frame[name], self.info.columns[index], bins, top
                )
            return self.charts[key]


class Workspace:
    def __init__(self):
        self.active: ActiveDataset | None = None
        self.lock = Lock()

    def current(self) -> Dataset | None:
        with self.lock:
            return self.active.info if self.active else None

    def import_file(self, request: FileImport) -> Dataset:
        with source_file(request.path) as (content, name, source):
            return self.load(content, name, request, source)

    def example(self) -> Dataset:
        return self.load(EXAMPLE.read_bytes(), EXAMPLE.name, ImportOptions(), None)

    def load(
        self, content: bytes, name: str, options: ImportOptions, source: str | None = None
    ) -> Dataset:
        with self.lock:
            frame, columns, _ = parse_csv(content, name, options)
            memory = int(frame.memory_usage(deep=True).sum())
            if memory > 192 * 1024 * 1024:
                raise StudioError("MEMORY_LIMIT", "The parsed dataset exceeds 192 MiB.", 413)
            info = Dataset(
                id=str(uuid4()),
                name=name,
                source_path=source,
                format=file_format(name),
                row_count=len(frame),
                column_count=len(columns),
                disk_bytes=len(content),
                memory_bytes=memory,
                loaded_at=datetime.now(UTC),
                columns=columns,
            )
            self.active = ActiveDataset(info, frame)
            return info

    def get(self, dataset_id: str) -> ActiveDataset:
        with self.lock:
            if self.active is None or self.active.info.id != dataset_id:
                raise StudioError("DATASET_NOT_FOUND", "This dataset is no longer open.", 404)
            return self.active

    def close(self, dataset_id: str):
        with self.lock:
            if self.active is None or self.active.info.id != dataset_id:
                raise StudioError("DATASET_NOT_FOUND", "This dataset is no longer open.", 404)
            self.active = None


def _series(frame: pd.DataFrame, column: str) -> pd.Series:
    if column not in frame.columns:
        raise StudioError("COLUMN_NOT_FOUND", "Column could not be found.", 404)
    return frame[column]


def _filter(frame: pd.DataFrame, rule: ColumnFilter) -> pd.Series:
    series = _series(frame, rule.column)
    match rule.mode:
        case "missing":
            return series.isna()
        case "filled":
            return series.notna()
        case "range":
            if not pd.api.types.is_numeric_dtype(series.dtype) or pd.api.types.is_bool_dtype(
                series.dtype
            ):
                raise StudioError("INVALID_FILTER", "Range filters require a numeric column.")
            if (
                rule.minimum is not None
                and rule.maximum is not None
                and rule.minimum > rule.maximum
            ):
                raise StudioError("INVALID_FILTER", "The minimum must not exceed the maximum.")
            mask = series.notna()
            if rule.minimum is not None:
                mask = mask & (series >= rule.minimum)
            if rule.maximum is not None:
                mask = mask & (series <= rule.maximum)
            return mask.fillna(False)
        case "equals":
            return series.astype("string").str.casefold().eq(rule.value.casefold()).fillna(False)
        case "contains":
            return series.astype("string").str.contains(
                rule.value, case=False, regex=False, na=False
            )


def get_rows(frame: pd.DataFrame, query: RowQuery) -> Rows:
    subset = frame
    for rule in query.filters:
        subset = subset.loc[_filter(subset, rule)]
    if query.search:
        mask = pd.Series(False, index=subset.index)
        for column in subset:
            mask |= (
                subset[column]
                .astype("string")
                .str.contains(query.search, regex=False, case=False, na=False)
            )
        subset = subset.loc[mask]
    if query.sort is not None:
        _series(subset, query.sort)
        subset = subset.sort_values(query.sort, ascending=not query.descending, kind="stable")
    page = subset.iloc[query.offset : query.offset + query.limit]
    return Rows(
        total=len(frame),
        filtered=len(subset),
        rows=[
            Row(id=index, cells=values)
            for index, values in zip(page.index, table(page), strict=True)
        ],
    )


def get_cell(dataset: ActiveDataset, row: int, column: int) -> Cell:
    name = dataset.column(column)
    if row not in dataset.frame.index:
        raise StudioError("ROW_NOT_FOUND", "Row could not be found.", 404)
    return cell(dataset.frame.at[row, name])


def _spreadsheet_safe(value: Cell) -> Cell:
    if isinstance(value, str) and (
        value.startswith(("\t", "\r", "\n")) or value.lstrip().startswith(("=", "+", "-", "@"))
    ):
        return "'" + value
    return value


def export_rows(frame: pd.DataFrame, request: ExportRows) -> str:
    if len(set(request.ids)) != len(request.ids) or len(set(request.columns)) != len(
        request.columns
    ):
        raise StudioError("INVALID_SELECTION", "Export rows and columns must be unique.")
    if not all(index in frame.index for index in request.ids):
        raise StudioError("ROW_NOT_FOUND", "One or more selected rows could not be found.", 404)
    for name in request.columns:
        _series(frame, name)
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(map(_spreadsheet_safe, request.columns))
    subset = frame.loc[request.ids, request.columns]
    for row in subset.itertuples(index=False, name=None):
        writer.writerow(_spreadsheet_safe(cell(value)) for value in row)
        if stream.tell() > 8 * 1024 * 1024:
            raise StudioError("EXPORT_LIMIT", "The selection is too large for one export.", 413)
    return stream.getvalue()
