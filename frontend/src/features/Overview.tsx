import { useLocale } from "../lib/i18n";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  Box,
  Copy,
  Database,
  FileSpreadsheet,
  HardDrive,
  LayoutGrid,
  Table2,
} from "lucide-react";
import { useWorkspace } from "../app/store";
import { PreviewTable } from "../components/PreviewTable";
import {
  chartBars,
  HorizontalBars,
  MiniDistribution,
} from "../components/charts";
import {
  Button,
  Empty,
  ErrorState,
  Loading,
  PageHeading,
  Panel,
} from "../components/ui";
import { kinds } from "../lib/format";
import { api } from "../services/api";
import type { ColumnKind, Dataset, Models } from "../services/api";

export function useOverview(dataset: Dataset) {
  return useQuery({
    queryKey: [dataset.id, "overview"],
    queryFn: () => api.overview(dataset.id),
  });
}

export function Overview({ dataset }: { dataset: Dataset }) {
  const { t, bytes, date, errorMessage } = useLocale();
  const query = useOverview(dataset);
  const go = useWorkspace((state) => state.go);
  const inspect = useWorkspace((state) => state.inspect);
  const chart = useWorkspace((state) => state.chart);
  return (
    <div className="page">
      <PageHeading
        title={t("Overview")}
        action={
          <Button onClick={() => go("explorer")}>
            <Table2 size={16} />
            {t("Explore Data")}
            <ArrowRight size={13} />
          </Button>
        }
      />
      <div className="dataset-strip">
        <span className="dataset-icon">
          <FileSpreadsheet size={18} />
        </span>
        <div>
          <strong>{dataset.name}</strong>
          <small>
            {dataset.source_path
              ? t("Local file")
              : dataset.name === "retail_orders.csv"
                ? t("Retail orders")
                : t("Imported file")}{" "}
            · {date(dataset.loaded_at)}
          </small>
        </div>
        <span className="file-format">{dataset.format.toUpperCase()}</span>
        <span className="strip-size">
          <HardDrive size={14} />
          {t("{size} on disk", { size: bytes(dataset.disk_bytes) })}
        </span>
      </div>
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState
          message={errorMessage(query.error)}
          retry={() => void query.refetch()}
        />
      ) : (
        <OverviewBody
          data={query.data}
          onColumn={inspect}
          onChart={chart}
          explorer={() => go("explorer")}
          quality={() => go("quality")}
        />
      )}
    </div>
  );
}

function OverviewBody({
  data,
  onColumn,
  onChart,
  explorer,
  quality,
}: {
  data: Models["Overview"];
  onColumn: (index: number) => void;
  onChart: (index: number) => void;
  explorer: () => void;
  quality: () => void;
}) {
  const { t, count, pct, bytes, issueText } = useLocale();
  const { dataset } = data;
  const missing = data.columns
    .filter((column) => column.missing)
    .sort((a, b) => b.missing - a.missing);
  const stats = [
    {
      icon: Database,
      name: t("Rows"),
      value: count(dataset.row_count),
      detail: null,
    },
    {
      icon: LayoutGrid,
      name: t("Columns"),
      value: count(dataset.column_count),
      detail: t("{count} numeric", {
        count: count(
          (data.type_counts.integer ?? 0) + (data.type_counts.number ?? 0),
        ),
      }),
    },
    {
      icon: Activity,
      name: t("Missing values"),
      value: count(data.missing_cells),
      detail: t("{percent} of all cells", { percent: pct(data.missing_pct) }),
    },
    {
      icon: Copy,
      name: t("Duplicate rows"),
      value: count(data.duplicate_rows),
      detail: t("{percent} of all rows", {
        percent: pct(
          dataset.row_count
            ? (data.duplicate_rows / dataset.row_count) * 100
            : null,
        ),
      }),
    },
    {
      icon: Box,
      name: t("Memory usage"),
      value: bytes(dataset.memory_bytes),
      detail: null,
    },
  ];
  return (
    <>
      <div className="metric-grid">
        {stats.map((stat) => (
          <section className="metric-card" key={stat.name}>
            <div>
              <stat.icon size={15} />
              <h2>{stat.name}</h2>
            </div>
            <strong>{stat.value}</strong>
            {stat.detail && <span>{stat.detail}</span>}
          </section>
        ))}
      </div>
      <div className="overview-grid">
        <Panel
          title={t("Feature distribution")}
          className="overview-distribution"
        >
          <FeatureDistribution dataset={dataset} onChart={onChart} />
        </Panel>
        <Panel title={t("Column types")} className="overview-types">
          <HorizontalBars
            bars={Object.entries(data.type_counts).map(([kind, value]) => ({
              label: t(kinds[kind as ColumnKind]),
              value,
            }))}
            total={dataset.column_count}
          />
          <div className="panel-caption">
            {t("{columns} columns across {types} types", {
              columns: count(dataset.column_count),
              types: count(Object.keys(data.type_counts).length),
            })}
          </div>
        </Panel>
        <Panel
          title={t("Dataset preview")}
          className="overview-preview"
          action={
            <Button variant="ghost" onClick={explorer}>
              {t("View all rows")}
              <ArrowRight size={13} />
            </Button>
          }
        >
          <PreviewTable
            columns={dataset.columns}
            rows={data.preview}
            onColumn={onColumn}
          />
        </Panel>
        <Panel
          title={t("Missing values")}
          action={
            <Button variant="ghost" onClick={quality}>
              {t("Details")}
              <ArrowRight size={13} />
            </Button>
          }
        >
          {missing.length ? (
            <HorizontalBars
              bars={missing.slice(0, 6).map((column) => ({
                label: column.name,
                value: column.missing_pct ?? 0,
              }))}
              total={100}
              format={pct}
              tone="warning"
            />
          ) : (
            <Empty>{t("No missing values in this dataset.")}</Empty>
          )}
        </Panel>
        <Panel
          title={t("Data quality")}
          action={
            <Button variant="ghost" onClick={quality}>
              {t("View checks")}
              <ArrowRight size={13} />
            </Button>
          }
        >
          <dl className="profile-summary">
            <div>
              <dt>{t("Completeness")}</dt>
              <dd>
                {pct(data.missing_pct == null ? null : 100 - data.missing_pct)}
              </dd>
            </div>
            <div>
              <dt>{t("Unique rows")}</dt>
              <dd>{count(dataset.row_count - data.duplicate_rows)}</dd>
            </div>
            <div>
              <dt>{t("Constant columns")}</dt>
              <dd>{count(data.constant_columns)}</dd>
            </div>
            <div>
              <dt>{t("Potential issues")}</dt>
              <dd>
                {count(data.issues.filter((issue) => issue.potential).length)}
              </dd>
            </div>
          </dl>
          {data.issues.length > 0 && (
            <ul className="overview-warnings">
              {data.issues.slice(0, 3).map((issue) => (
                <li key={issue.id}>
                  <span className={"issue-dot " + issue.severity} />
                  <span>
                    {issue.column ? issue.column + " · " : ""}
                    {
                      issueText(
                        issue,
                        data.columns.find(
                          (column) => column.name === issue.column,
                        )?.missing_pct,
                      ).message
                    }
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}

function FeatureDistribution({
  dataset,
  onChart,
}: {
  dataset: Dataset;
  onChart: (index: number) => void;
}) {
  const { t, metric, errorMessage } = useLocale();
  const candidates = dataset.columns
    .map((column, index) => ({ column, index }))
    .filter(
      ({ column }) => column.kind === "integer" || column.kind === "number",
    );
  const defaultColumn =
    candidates.find(({ column }) => column.kind === "number")?.index ??
    candidates[0]?.index ??
    0;
  const [selected, setSelected] = useState(defaultColumn);
  const query = useQuery({
    queryKey: [dataset.id, "distribution", selected, 16, 10],
    queryFn: () => api.distribution(dataset.id, selected, 16, 10),
    enabled: candidates.length > 0,
  });
  if (!candidates.length)
    return (
      <Empty>
        {t("Open a dataset with numeric values to see a histogram.")}
      </Empty>
    );
  return (
    <>
      <div className="chart-controls overview-chart-controls">
        <label>
          {t("Column")}{" "}
          <select
            aria-label={t("Distribution column")}
            value={selected}
            onChange={(event) => setSelected(Number(event.target.value))}
          >
            {candidates.map(({ column, index }) => (
              <option key={index} value={index}>
                {column.name}
              </option>
            ))}
          </select>
        </label>
        <Button variant="ghost" onClick={() => onChart(selected)}>
          {t("Explore distribution")}
          <ArrowRight size={13} />
        </Button>
      </div>
      {query.isPending ? (
        <Loading label={t("Loading histogram")} />
      ) : query.isError ? (
        <ErrorState
          message={errorMessage(query.error)}
          retry={() => void query.refetch()}
        />
      ) : (
        <MiniDistribution bars={chartBars(query.data, metric)} />
      )}
    </>
  );
}
