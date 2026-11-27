import { useLocale } from "../lib/i18n";
import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { useWorkspace } from "../app/store";
import {
  Button,
  Empty,
  ErrorState,
  Loading,
  PageHeading,
  Panel,
  TypeLabel,
} from "../components/ui";
import { kinds } from "../lib/format";
import type { Dataset, Models } from "../services/api";
import type { Locale } from "../lib/i18n";
import { useOverview } from "./Overview";

type Summary = Models["ColumnSummary"];
const metrics = [
  ["name", "Column"],
  ["kind", "Type"],
  ["filled", "Non-null"],
  ["missing", "Missing"],
  ["missing_pct", "Missing %"],
  ["unique", "Unique"],
  ["unique_pct", "Unique %"],
  ["semantic", "Semantic hint"],
] as const;
type Metric = (typeof metrics)[number][0];
function value({ t, pct, count }: Locale, summary: Summary, key: Metric) {
  const raw = summary[key];
  if (raw == null) return "—";
  if (key === "kind") return t(kinds[summary.kind]);
  if (key === "semantic") return t("Possible identifier");
  if (typeof raw === "number")
    return key.endsWith("_pct") ? pct(raw) : count(raw);
  return String(raw);
}

export function Statistics({ dataset }: { dataset: Dataset }) {
  const locale = useLocale();
  const { t, count, errorMessage, language } = locale;
  const query = useOverview(dataset);
  const inspect = useWorkspace((state) => state.inspect);
  const [sort, setSort] = useState<{ key: Metric; desc: boolean }>();
  const [by, setBy] = useState<Metric>("name");
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const filtered = (query.data?.columns ?? [])
      .map((column, index) => ({ column, index }))
      .filter(({ column }) =>
        value(locale, column, by)
          .toLocaleLowerCase(language)
          .includes(search.toLocaleLowerCase(language)),
      );
    if (!sort) return filtered;
    return filtered.sort((a, b) => {
      const left = a.column[sort.key];
      const right = b.column[sort.key];
      if (left == null) return right == null ? 0 : 1;
      if (right == null) return -1;
      const result =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : value(locale, a.column, sort.key).localeCompare(
              value(locale, b.column, sort.key),
              language,
            );
      return sort.desc ? -result : result;
    });
  }, [query.data, by, search, sort, locale, language]);
  return (
    <div className="page">
      <PageHeading title={t("Column Statistics")} />
      <Panel
        title={t("Column summary")}
        action={
          <span className="muted">
            {t("{count} columns", { count: count(rows.length) })}
          </span>
        }
      >
        <div className="table-tools">
          <label className="inline-control">
            {t("Filter by")}
            <select
              value={by}
              onChange={(event) => setBy(event.target.value as Metric)}
            >
              {metrics.map(([key, label]) => (
                <option key={key} value={key}>
                  {t(label)}
                </option>
              ))}
            </select>
          </label>
          <label className="search-field">
            <Search size={15} />
            <input
              aria-label={t("Filter statistics")}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("Filter values…")}
            />
          </label>
        </div>
        {query.isPending ? (
          <Loading />
        ) : query.isError ? (
          <ErrorState
            message={errorMessage(query.error)}
            retry={() => void query.refetch()}
          />
        ) : (
          <div className="table-scroll">
            <table className="statistics-table">
              <thead>
                <tr>
                  {metrics.map(([key, label]) => (
                    <th
                      key={key}
                      scope="col"
                      aria-sort={
                        sort?.key === key
                          ? sort.desc
                            ? "descending"
                            : "ascending"
                          : undefined
                      }
                    >
                      <Button
                        variant="ghost"
                        onClick={() =>
                          setSort({
                            key,
                            desc: sort?.key === key && !sort.desc,
                          })
                        }
                      >
                        {t(label)}
                        {sort?.key === key && (sort.desc ? " ↓" : " ↑")}
                      </Button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(({ column, index }) => (
                  <tr key={column.name}>
                    {metrics.map(([key]) => (
                      <td key={key}>
                        {key === "name" ? (
                          <Button
                            variant="ghost"
                            onClick={() => inspect(index)}
                          >
                            {column.name}
                          </Button>
                        ) : key === "kind" ? (
                          <TypeLabel kind={column.kind} />
                        ) : (
                          value(locale, column, key)
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && (
              <Empty>{t("No columns match this filter.")}</Empty>
            )}
          </div>
        )}
        <p className="panel-caption">
          {t("Unique % uses filled values as its denominator.")}
        </p>
      </Panel>
    </div>
  );
}
