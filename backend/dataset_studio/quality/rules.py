from dataset_studio.schemas import ColumnSummary, Issue


def assess(
    columns: list[ColumnSummary], rows: int, duplicates: int, infinite: dict[str, int]
) -> list[Issue]:
    issues = []

    def add(
        rule, message, recommendation, count, *, column=None, potential=False, severity="warning"
    ):
        issues.append(
            Issue(
                id=f"{rule}:{column or ''}",
                rule=rule,
                severity=severity,
                column=column,
                count=count,
                message=message,
                recommendation=recommendation,
                potential=potential,
            )
        )

    if not rows:
        add("empty_dataset", "The dataset contains headers only.", "Check the source file.", 0)
    if duplicates:
        add(
            "duplicate_rows",
            f"{duplicates:,} repeated rows after the first occurrence.",
            "Check whether repeated observations are expected.",
            duplicates,
            potential=True,
        )
    for column in columns:
        name = column.name
        if rows and not column.filled:
            add(
                "empty_column",
                "Every value is missing.",
                "Verify the source of this field.",
                column.missing,
                column=name,
            )
        elif column.missing_pct is not None and column.missing_pct >= 30:
            add(
                "missing_values",
                f"{column.missing_pct:.1f}% of values are missing.",
                "Check how this field was collected.",
                column.missing,
                column=name,
                potential=True,
            )
        if column.unique == 1:
            add(
                "constant_column",
                "Only one distinct filled value was observed.",
                "Review whether this field is useful for analysis.",
                1,
                column=name,
                severity="info",
            )
        if count := infinite.get(name):
            add(
                "infinite_values",
                "Infinite numeric values were observed.",
                "Verify how these values were produced.",
                count,
                column=name,
            )
        if column.semantic:
            add(
                "possible_id",
                "At least 95% of filled values are distinct.",
                "Confirm whether this field is an identifier.",
                column.unique,
                column=name,
                potential=True,
                severity="info",
            )
    return issues
