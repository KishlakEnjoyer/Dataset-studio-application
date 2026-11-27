import math

import numpy as np
import pandas as pd

from dataset_studio.schemas import Cell


def cell(value) -> Cell:
    if pd.isna(value):
        return None
    if isinstance(value, pd.Timestamp):
        return value.isoformat()
    if isinstance(value, np.generic):
        value = value.item()
    if isinstance(value, float) and math.isinf(value):
        return "−∞" if value < 0 else "∞"
    if isinstance(value, int) and not isinstance(value, bool) and abs(value) > 2**53 - 1:
        return str(value)
    return value


def finite(value) -> float | None:
    value = float(value)
    return value if math.isfinite(value) else None


def compact(value: Cell) -> Cell:
    if isinstance(value, str) and len(value) > 512:
        return value[:511] + "…"
    return value


def table(frame: pd.DataFrame) -> list[list[Cell]]:
    return [
        [compact(cell(value)) for value in row] for row in frame.itertuples(index=False, name=None)
    ]
