from collections import Counter

import numpy as np
import pandas as pd

from dataset_studio.datasets.values import cell, compact, finite, table
from dataset_studio.quality.rules import assess
from dataset_studio.schemas import (
    Bin,
    Column,
    ColumnDetail,
    ColumnSummary,
    Dataset,
    Dates,
    Distribution,
    Frequency,
    Numeric,
    Overview,
)


def percent(numerator: int, denominator: int) -> float | None:
    return 100 * numerator / denominator if denominator else None


def summarize(series: pd.Series, column: Column) -> ColumnSummary:
    filled = int(series.count())
    unique = int(series.nunique())
    missing = len(series) - filled
    return ColumnSummary(
        **column.model_dump(),
        filled=filled,
        missing=missing,
        missing_pct=percent(missing, len(series)),
        unique=unique,
        unique_pct=percent(unique, filled),
        semantic="possible identifier" if unique > 20 and unique / filled >= 0.95 else None,
    )


def infinities(frame: pd.DataFrame, columns: list[Column]) -> dict[str, int]:
    return {
        column.name: int(np.isinf(frame[column.name].to_numpy(dtype=float, na_value=np.nan)).sum())
        for column in columns
        if column.kind == "number"
    }


def overview(dataset: Dataset, frame: pd.DataFrame) -> Overview:
    summaries = [summarize(frame[column.name], column) for column in dataset.columns]
    missing = sum(column.missing for column in summaries)
    duplicates = int(frame.duplicated().sum())
    return Overview(
        dataset=dataset,
        columns=summaries,
        type_counts=dict(Counter(c.kind for c in summaries)),
        missing_cells=missing,
        missing_pct=percent(missing, frame.size),
        duplicate_rows=duplicates,
        constant_columns=sum(column.unique == 1 for column in summaries),
        issues=assess(summaries, len(frame), duplicates, infinities(frame, dataset.columns)),
        preview=table(frame.head(5)),
    )


def frequencies(series: pd.Series, limit: int) -> list[Frequency]:
    present = series.dropna()
    return [
        Frequency(
            value=compact(cell(value)), count=int(count), percentage=100 * int(count) / len(present)
        )
        for value, count in present.value_counts().head(limit).items()
    ]


def numeric_stats(series: pd.Series) -> Numeric:
    numbers = series.dropna().astype("float64")
    bounded = numbers[np.isfinite(numbers)]
    q1, q3 = bounded.quantile([0.25, 0.75]).tolist()
    iqr = q3 - q1
    lower, upper = q1 - 1.5 * iqr, q3 + 1.5 * iqr
    with np.errstate(over="ignore", invalid="ignore"):
        return Numeric(
            minimum=finite(bounded.min()),
            maximum=finite(bounded.max()),
            mean=finite(bounded.mean()),
            median=finite(bounded.median()),
            std=finite(bounded.std()),
            variance=finite(bounded.var()),
            q1=finite(q1),
            q3=finite(q3),
            iqr=finite(iqr),
            skew=finite(bounded.skew()),
            kurtosis=finite(bounded.kurt()),
            zeros=int((bounded == 0).sum()),
            negatives=int((bounded < 0).sum()),
            infinite=len(numbers) - len(bounded),
            outliers=int(((bounded < lower) | (bounded > upper)).sum()),
            lower_fence=finite(lower),
            upper_fence=finite(upper),
        )


def detail(series: pd.Series, summary: ColumnSummary) -> ColumnDetail:
    dates = None
    if summary.kind == "datetime" and summary.filled:
        earliest, latest = series.min(), series.max()
        dates = Dates(
            earliest=earliest.isoformat(),
            latest=latest.isoformat(),
            range_seconds=(latest.to_pydatetime() - earliest.to_pydatetime()).total_seconds(),
        )
    return ColumnDetail(
        summary=summary,
        numeric=numeric_stats(series) if summary.kind in {"number", "integer"} else None,
        dates=dates,
        top=frequencies(series, 10),
        samples=[compact(cell(value)) for value in series.dropna().drop_duplicates().head(5)],
    )


def distribution(series: pd.Series, column: Column, bins: int, top: int) -> Distribution:
    missing = int(series.isna().sum())
    if column.kind not in {"integer", "number"}:
        return Distribution(
            kind="categories",
            categories=frequencies(series, top),
            missing=missing,
            total=len(series),
        )
    filled = series.dropna().to_numpy(dtype=np.float64)
    values = filled[np.isfinite(filled)]
    result = Distribution(
        kind="histogram",
        missing=missing,
        total=len(series),
        excluded_infinite=len(filled) - len(values),
    )
    if not len(values):
        return result
    low, high = float(values.min()), float(values.max())
    if low == high:
        result.bins = [Bin(start=low, end=high, count=len(values))]
        return result
    # Convex interpolation stays finite even when high - low cannot be represented.
    fractions = np.linspace(0, 1, bins + 1)
    edges = np.unique((1 - fractions) * low + fractions * high)
    indices = np.searchsorted(edges[1:-1], values, side="right")
    counts = np.bincount(indices, minlength=len(edges) - 1)
    result.bins = [
        Bin(start=float(edges[index]), end=float(edges[index + 1]), count=int(count))
        for index, count in enumerate(counts)
    ]
    return result
