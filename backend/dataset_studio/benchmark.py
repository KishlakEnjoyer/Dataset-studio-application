"""Microbenchmark the main analytical operations against a reproducible synthetic table."""

import argparse
from random import Random
from statistics import median
from time import perf_counter

from dataset_studio.analysis.profile import distribution, overview
from dataset_studio.datasets.workspace import Workspace, get_rows
from dataset_studio.schemas import ImportOptions, RowQuery


def run(rows: int, repeats: int):
    random = Random(42)
    payload = (
        "region,quantity,price,returned\n"
        + "".join(
            f"{random.choice(['East', 'West'])},{random.randint(1, 10)},"
            f"{random.uniform(1, 100):.2f},false\n"
            for _ in range(rows)
        )
    ).encode()
    timings: dict[str, list[float]] = {}

    def record(action, start):
        timings.setdefault(action, []).append((perf_counter() - start) * 1000)

    for _ in range(repeats):
        workspace = Workspace()
        start = perf_counter()
        data = workspace.load(payload, "benchmark.csv", ImportOptions())
        record("import", start)
        active = workspace.get(data.id)
        start = perf_counter()
        overview(data, active.frame)
        record("overview", start)
        start = perf_counter()
        get_rows(active.frame, RowQuery(search="West", sort="price"))
        record("search and sort", start)
        start = perf_counter()
        distribution(active.frame["price"], data.columns[2], 20, 10)
        record("histogram", start)
    for action, values in timings.items():
        print(f"{action:16} {median(values):9.1f} ms")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--rows", type=int, default=50_000)
    parser.add_argument("--repeats", type=int, default=3)
    args = parser.parse_args()
    if not 1 <= args.rows <= 500_000 or args.repeats < 1:
        parser.error("Use 1–500,000 rows and at least one repeat.")
    run(args.rows, args.repeats)
