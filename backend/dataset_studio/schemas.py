from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

Cell = str | int | float | bool | None
Kind = Literal["integer", "number", "category", "boolean", "datetime", "empty"]


class ImportOptions(BaseModel):
    model_config = ConfigDict(extra="forbid")

    delimiter: Literal["auto", ",", ";", "\t", "|"] = "auto"
    encoding: Literal["utf-8-sig", "utf-16", "cp1252", "cp1251", "latin-1"] = "utf-8-sig"
    header: bool = True
    skip_rows: int = Field(default=0, ge=0, le=10000)
    decimal: Literal[".", ","] = "."
    missing_values: list[str] = Field(default_factory=list, max_length=30)


class FileImport(ImportOptions):
    path: str = Field(min_length=1, max_length=4096)


class Column(BaseModel):
    name: str
    kind: Kind


class Preview(BaseModel):
    name: str
    delimiter: str
    columns: list[Column]
    rows: list[list[Cell]]
    disk_bytes: int


class Dataset(BaseModel):
    id: str
    name: str
    source_path: str | None
    format: Literal["csv", "tsv"]
    row_count: int
    column_count: int
    disk_bytes: int
    memory_bytes: int
    loaded_at: datetime
    version: int = 1
    status: Literal["ready"] = "ready"
    columns: list[Column]


class ColumnSummary(Column):
    filled: int
    missing: int
    missing_pct: float | None
    unique: int
    unique_pct: float | None
    semantic: Literal["possible identifier"] | None = None


class Frequency(BaseModel):
    value: Cell
    count: int
    percentage: float


class Numeric(BaseModel):
    minimum: float | None
    maximum: float | None
    mean: float | None
    median: float | None
    std: float | None
    variance: float | None
    q1: float | None
    q3: float | None
    iqr: float | None
    skew: float | None
    kurtosis: float | None
    zeros: int
    negatives: int
    infinite: int
    outliers: int
    lower_fence: float | None
    upper_fence: float | None


class Dates(BaseModel):
    earliest: str
    latest: str
    range_seconds: float


class ColumnDetail(BaseModel):
    summary: ColumnSummary
    numeric: Numeric | None = None
    dates: Dates | None = None
    top: list[Frequency]
    samples: list[Cell]


class Issue(BaseModel):
    id: str
    rule: str
    severity: Literal["warning", "info"]
    column: str | None = None
    count: int
    message: str
    recommendation: str
    potential: bool = False


class Overview(BaseModel):
    dataset: Dataset
    columns: list[ColumnSummary]
    type_counts: dict[str, int]
    missing_cells: int
    missing_pct: float | None
    duplicate_rows: int
    constant_columns: int
    issues: list[Issue]
    preview: list[list[Cell]]


class ColumnFilter(BaseModel):
    column: str = Field(max_length=512)
    mode: Literal["contains", "equals", "range", "missing", "filled"]
    value: str = Field(default="", max_length=512)
    minimum: float | None = Field(default=None, allow_inf_nan=False)
    maximum: float | None = Field(default=None, allow_inf_nan=False)


class RowQuery(BaseModel):
    offset: int = Field(default=0, ge=0)
    limit: int = Field(default=100, ge=1, le=250)
    search: str = Field(default="", max_length=300)
    sort: str | None = Field(default=None, max_length=512)
    descending: bool = False
    filters: list[ColumnFilter] = Field(default_factory=list, max_length=20)


class Row(BaseModel):
    id: int
    cells: list[Cell]


class Rows(BaseModel):
    total: int
    filtered: int
    rows: list[Row]


class Bin(BaseModel):
    start: float
    end: float
    count: int


class Distribution(BaseModel):
    kind: Literal["histogram", "categories"]
    bins: list[Bin] = Field(default_factory=list)
    categories: list[Frequency] = Field(default_factory=list)
    missing: int
    excluded_infinite: int = 0
    total: int


class ExportRows(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=500)
    columns: list[str] = Field(min_length=1, max_length=200)


class CsvExport(BaseModel):
    csv: str


class Health(BaseModel):
    status: Literal["ok"] = "ok"
    version: str = "0.1.0"
