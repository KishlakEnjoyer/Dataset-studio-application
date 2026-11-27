import { useLocale } from "../lib/i18n";
import { useQuery } from "@tanstack/react-query";
import { ChartNoAxesColumnIncreasing, X } from "lucide-react";
import { usePreferences, useWorkspace } from "../app/store";
import {
  Button,
  CellText,
  ErrorState,
  IconButton,
  Loading,
  Resizer,
  TypeLabel,
  custom,
} from "../components/ui";
import {
  chartBars,
  HorizontalBars,
  MiniDistribution,
} from "../components/charts";
import type { Message } from "../lib/messages";
import type { Dataset, Models } from "../services/api";
import { api } from "../services/api";
import { useOverview } from "./Overview";

type Numeric = Models["Numeric"];
const numbers: [keyof Numeric, Message | "Q1" | "Q3" | "IQR"][] = [
  ["minimum", "Minimum"],
  ["maximum", "Maximum"],
  ["mean", "Mean"],
  ["median", "Median"],
  ["std", "Sample std. dev."],
  ["variance", "Sample variance"],
  ["q1", "Q1"],
  ["q3", "Q3"],
  ["iqr", "IQR"],
  ["skew", "Skewness"],
  ["kurtosis", "Excess kurtosis"],
  ["zeros", "Zero values"],
  ["negatives", "Negative values"],
  ["infinite", "Infinite values"],
  ["outliers", "Potential outliers"],
  ["lower_fence", "Lower fence"],
  ["upper_fence", "Upper fence"],
];

export function Inspector({
  dataset,
  index,
}: {
  dataset: Dataset;
  index: number;
}) {
  const { t, count, metric, pct, utcDateTime, issueText, errorMessage } =
    useLocale();
  const width = usePreferences((state) => state.preferences.inspectorWidth);
  const update = usePreferences((state) => state.update);
  const inspect = useWorkspace((state) => state.inspect);
  const chart = useWorkspace((state) => state.chart);
  const detail = useQuery({
    queryKey: [dataset.id, "column", index],
    queryFn: () => api.column(dataset.id, index),
  });
  const dist = useQuery({
    queryKey: [dataset.id, "distribution", index, 12, 5],
    queryFn: () => api.distribution(dataset.id, index, 12, 5),
  });
  const column = dataset.columns[index];
  const issues = useOverview(dataset).data?.issues.filter(
    (issue) => issue.column === column?.name,
  );
  if (!column) return null;
  const data = detail.data;
  return (
    <aside
      aria-label={t("Column inspector")}
      className="inspector"
      style={custom({ "--inspector-width": width + "px" })}
    >
      <Resizer
        width={width}
        onResize={(inspectorWidth) => update({ inspectorWidth })}
        min={250}
        max={450}
        direction={-1}
      />
      <header>
        <span>{t("Column inspector")}</span>
        <IconButton label={t("Close inspector")} onClick={() => inspect(null)}>
          <X size={16} />
        </IconButton>
      </header>
      <div className="inspector-body">
        <h2>{column.name}</h2>
        <TypeLabel kind={column.kind} />
        {detail.isPending ? (
          <Loading label={t("Loading column")} />
        ) : detail.isError ? (
          <ErrorState
            message={errorMessage(detail.error)}
            retry={() => void detail.refetch()}
          />
        ) : (
          data && (
            <>
              <section>
                <h3>{t("Summary")}</h3>
                <dl className="profile-summary">
                  <div>
                    <dt>{t("Filled")}</dt>
                    <dd>{count(data.summary.filled)}</dd>
                  </div>
                  <div>
                    <dt>{t("Missing")}</dt>
                    <dd>
                      {count(data.summary.missing)} ·{" "}
                      {pct(data.summary.missing_pct)}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("Distinct")}</dt>
                    <dd>{count(data.summary.unique)}</dd>
                  </div>
                  {data.summary.semantic && (
                    <div>
                      <dt>{t("Semantic hint")}</dt>
                      <dd>{t("Possible identifier")}</dd>
                    </div>
                  )}
                </dl>
              </section>
              <section>
                <h3>{t("Distribution")}</h3>
                {dist.isPending ? (
                  <Loading label={t("Loading chart")} />
                ) : dist.isError ? (
                  <ErrorState
                    message={errorMessage(dist.error)}
                    retry={() => void dist.refetch()}
                  />
                ) : dist.data.kind === "histogram" ? (
                  <MiniDistribution bars={chartBars(dist.data, metric)} />
                ) : (
                  <HorizontalBars bars={chartBars(dist.data, metric)} />
                )}
                <Button variant="ghost" onClick={() => chart(index)}>
                  <ChartNoAxesColumnIncreasing size={14} />
                  {t("Open Distributions")}
                </Button>
              </section>
              {data.numeric && (
                <section>
                  <h3>{t("Numeric statistics")}</h3>
                  <dl className="profile-summary">
                    {numbers.map(([key, label]) => (
                      <div key={key}>
                        <dt>
                          {label === "Q1" || label === "Q3" || label === "IQR"
                            ? label
                            : t(label)}
                        </dt>
                        <dd>{metric(data.numeric?.[key])}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className="muted">
                    {t(
                      "Potential outliers fall beyond Q1 − 1.5 × IQR or Q3 + 1.5 × IQR. Statistics use finite values.",
                    )}
                  </p>
                </section>
              )}
              {data.dates && (
                <section>
                  <h3>{t("Date range (UTC)")}</h3>
                  <dl className="profile-summary">
                    <div>
                      <dt>{t("Earliest")}</dt>
                      <dd>{utcDateTime(data.dates.earliest)}</dd>
                    </div>
                    <div>
                      <dt>{t("Latest")}</dt>
                      <dd>{utcDateTime(data.dates.latest)}</dd>
                    </div>
                    <div>
                      <dt>{t("Span")}</dt>
                      <dd>
                        {t("{count} days", {
                          count: metric(data.dates.range_seconds / 86_400),
                        })}
                      </dd>
                    </div>
                  </dl>
                </section>
              )}
              {data.top.length > 0 && (
                <section>
                  <h3>{t("Most frequent values")}</h3>
                  <dl className="profile-summary">
                    {data.top.map((row, order) => (
                      <div key={order}>
                        <dt>
                          <CellText value={row.value} />
                        </dt>
                        <dd>
                          {count(row.count)} · {pct(row.percentage)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="muted">{t("Percentages use filled values.")}</p>
                </section>
              )}
              {data.samples.length > 0 && (
                <section>
                  <h3>{t("Sample values")}</h3>
                  <div className="sample-list">
                    {data.samples.map((value, index) => (
                      <code key={index}>
                        <CellText value={value} />
                      </code>
                    ))}
                  </div>
                </section>
              )}
              {issues && issues.length > 0 && (
                <section>
                  <h3>{t("Quality findings")}</h3>
                  <ul className="inspector-issues">
                    {issues.map((issue) => {
                      const text = issueText(issue, data.summary.missing_pct);
                      return (
                        <li key={issue.id}>
                          {text.message} {text.recommendation}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              )}
            </>
          )
        )}
      </div>
    </aside>
  );
}
