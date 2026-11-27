import { useLocale } from "../lib/i18n";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, Info } from "lucide-react";
import { useWorkspace } from "../app/store";
import {
  Button,
  Empty,
  ErrorState,
  Loading,
  PageHeading,
  Panel,
} from "../components/ui";
import type { Dataset } from "../services/api";
import type { Message } from "../lib/messages";
import { useOverview } from "./Overview";

const labels: Partial<Record<string, Message>> = {
  empty_dataset: "Header-only dataset",
  duplicate_rows: "Duplicate rows",
  empty_column: "Empty column",
  missing_values: "High missingness",
  constant_column: "Constant column",
  possible_id: "Possible identifier",
  infinite_values: "Infinite values",
};
export function Quality({ dataset }: { dataset: Dataset }) {
  const { t, count, pct, errorMessage, issueText } = useLocale();
  const [filter, setFilter] = useState("all");
  const inspect = useWorkspace((state) => state.inspect);
  const query = useOverview(dataset);
  const data = query.data;
  const issues = data?.issues.filter(
    (issue) =>
      filter === "all" ||
      (filter === "potential" ? issue.potential : issue.severity === filter),
  );
  return (
    <div className="page">
      <PageHeading title={t("Data Quality")} />
      {query.isPending ? (
        <Loading />
      ) : query.isError ? (
        <ErrorState
          message={errorMessage(query.error)}
          retry={() => void query.refetch()}
        />
      ) : (
        data && (
          <>
            <div className="quality-summary">
              <Panel
                title={t("Completeness")}
                action={
                  <CircleHelp
                    size={15}
                    aria-label={t("Filled cells divided by all cells")}
                  />
                }
              >
                <strong>
                  {pct(
                    data.missing_pct == null ? null : 100 - data.missing_pct,
                  )}
                </strong>
                <p>{t("Filled cells ÷ all cells")}</p>
              </Panel>
              <Panel title={t("Unique rows")}>
                <strong>
                  {count(dataset.row_count - data.duplicate_rows)}
                </strong>
                <p>{t("Distinct records in the dataset")}</p>
              </Panel>
              <Panel title={t("Check results")}>
                <strong>{count(data.issues.length)}</strong>
                <p>
                  {t("{count} potentially relevant findings", {
                    count: count(
                      data.issues.filter((issue) => issue.potential).length,
                    ),
                  })}
                </p>
              </Panel>
            </div>
            <Panel
              title={t("Findings")}
              action={
                <label className="inline-control">
                  {t("Filter")}
                  <select
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                  >
                    <option value="all">{t("All findings")}</option>
                    <option value="warning">{t("Warnings")}</option>
                    <option value="info">{t("Information")}</option>
                    <option value="potential">{t("Potential issues")}</option>
                  </select>
                </label>
              }
            >
              {!issues?.length &&
                (data.issues.length ? (
                  <Empty>{t("No findings match this filter.")}</Empty>
                ) : (
                  <div className="notice success">
                    <CheckCircle2 size={17} />
                    {t("The basic checks found no issues.")}
                  </div>
                ))}
              <ul className="issue-list">
                {issues?.map((issue) => {
                  const Icon =
                    issue.severity === "warning" ? AlertTriangle : Info;
                  const index = dataset.columns.findIndex(
                    ({ name }) => name === issue.column,
                  );
                  const label = labels[issue.rule];
                  const text = issueText(
                    issue,
                    data.columns[index]?.missing_pct,
                  );
                  return (
                    <li key={issue.id}>
                      <span className={"issue-icon " + issue.severity}>
                        <Icon size={17} />
                      </span>
                      <div>
                        <strong>{label ? t(label) : issue.rule}</strong>{" "}
                        {issue.potential && (
                          <span className="potential">
                            {t("Potential issue")}
                          </span>
                        )}
                        <p>
                          {text.message} {text.recommendation}
                        </p>
                      </div>
                      {index >= 0 && (
                        <Button variant="ghost" onClick={() => inspect(index)}>
                          {issue.column}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </>
        )
      )}
    </div>
  );
}
