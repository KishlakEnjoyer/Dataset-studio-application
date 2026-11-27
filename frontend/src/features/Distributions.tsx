import { useLocale } from "../lib/i18n";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChartNoAxesColumnIncreasing } from "lucide-react";
import { usePreferences, useWorkspace } from "../app/store";
import { chartBars, InteractiveChart } from "../components/charts";
import {
  Empty,
  ErrorState,
  Loading,
  PageHeading,
  Panel,
} from "../components/ui";
import { api } from "../services/api";
import type { Dataset } from "../services/api";

export function Distributions({ dataset }: { dataset: Dataset }) {
  const { t, count, metric, errorMessage } = useLocale();
  const preferences = usePreferences((state) => state.preferences);
  const requestedColumn = useWorkspace((state) => state.chartColumn);
  const [selected, setSelected] = useState(requestedColumn ?? 0);
  const [bins, setBins] = useState(preferences.bins);
  const [top, setTop] = useState(preferences.categories);
  const column = dataset.columns[selected];
  const numeric = column?.kind === "integer" || column?.kind === "number";
  const query = useQuery({
    queryKey: [dataset.id, "distribution", selected, bins, top],
    queryFn: () => api.distribution(dataset.id, selected, bins, top),
    enabled: Boolean(column),
  });
  const bars = useMemo(
    () => (query.data ? chartBars(query.data, metric) : []),
    [query.data, metric],
  );
  return (
    <div className="page">
      <PageHeading title={t("Distributions")} />
      <Panel
        title={numeric ? t("Histogram") : t("Category frequency")}
        action={<ChartNoAxesColumnIncreasing size={17} className="muted" />}
      >
        <div className="chart-controls">
          <label>
            {t("Column")}
            <select
              value={selected}
              onChange={(event) => setSelected(Number(event.target.value))}
            >
              {dataset.columns.map((entry, index) => (
                <option value={index} key={entry.name}>
                  {entry.name}
                </option>
              ))}
            </select>
          </label>
          {numeric ? (
            <label>
              {t("Bins")}
              <select
                value={bins}
                onChange={(event) => setBins(Number(event.target.value))}
              >
                {[...new Set([5, 10, 15, 20, 30, 40, 60, 80, preferences.bins])]
                  .sort((a, b) => a - b)
                  .map((value) => (
                    <option key={value}>{value}</option>
                  ))}
              </select>
            </label>
          ) : (
            <label>
              {t("Top values")}
              <select
                value={top}
                onChange={(event) => setTop(Number(event.target.value))}
              >
                {[...new Set([3, 5, 10, 15, 20, 30, preferences.categories])]
                  .sort((a, b) => a - b)
                  .map((value) => (
                    <option key={value}>{value}</option>
                  ))}
              </select>
            </label>
          )}
        </div>
        {!column ? (
          <Empty>{t("No columns available.")}</Empty>
        ) : query.isPending ? (
          <Loading label={t("Loading distribution")} />
        ) : query.isError ? (
          <ErrorState
            message={errorMessage(query.error)}
            retry={() => void query.refetch()}
          />
        ) : (
          <>
            <InteractiveChart
              key={selected + ":" + bins + ":" + top}
              bars={bars}
              title={column.name}
              histogram={numeric}
            />
            <div className="panel-caption">
              {[
                t("{total} rows · {missing} missing", {
                  total: count(query.data.total),
                  missing: count(query.data.missing),
                }),
                query.data.excluded_infinite
                  ? t("{count} infinite values excluded", {
                      count: count(query.data.excluded_infinite),
                    })
                  : null,
                numeric
                  ? null
                  : t("up to {count} most frequent values shown", {
                      count: count(top),
                    }),
              ]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </>
        )}
      </Panel>
    </div>
  );
}
