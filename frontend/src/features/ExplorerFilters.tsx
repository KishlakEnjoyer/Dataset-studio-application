import { useLocale } from "../lib/i18n";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button, IconButton, Modal } from "../components/ui";
import type { Dataset, Models } from "../services/api";

type Filter = Models["ColumnFilter"];
export function ExplorerFilters({
  dataset,
  filters,
  save,
  close,
}: {
  dataset: Dataset;
  filters: Filter[];
  save: (filters: Filter[]) => void;
  close: () => void;
}) {
  const { t } = useLocale();
  const [draft, setDraft] = useState(filters);
  const set = (index: number, filter: Filter) =>
    setDraft((value) =>
      value.map((entry, position) => (position === index ? filter : entry)),
    );
  const add = () =>
    setDraft([
      ...draft,
      { column: dataset.columns[0]?.name ?? "", mode: "contains", value: "" },
    ]);
  return (
    <Modal
      open
      setOpen={(value) => {
        if (!value) close();
      }}
      title={t("Column filters")}
      description={t(
        "Rows must match every filter. Text matching is case-insensitive.",
      )}
      className="filters-modal"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          save(draft);
          close();
        }}
      >
        <div className="modal-body filter-form">
          {draft.map((filter, index) => {
            const kind = dataset.columns.find(
              (column) => column.name === filter.column,
            )?.kind;
            return (
              <div key={index} className="filter-row">
                <label>
                  {t("Column")}
                  <select
                    value={filter.column}
                    onChange={(event) =>
                      set(index, {
                        column: event.target.value,
                        mode: "contains",
                        value: "",
                      })
                    }
                  >
                    {dataset.columns.map(({ name }) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <label>
                  {t("Condition")}
                  <select
                    value={filter.mode}
                    onChange={(event) =>
                      set(index, {
                        column: filter.column,
                        mode: event.target.value as Filter["mode"],
                        value: "",
                      })
                    }
                  >
                    <option value="contains">{t("Contains")}</option>
                    <option value="equals">{t("Equals")}</option>
                    {(kind === "number" || kind === "integer") && (
                      <option value="range">{t("Numeric range")}</option>
                    )}
                    <option value="missing">{t("Is missing")}</option>
                    <option value="filled">{t("Is filled")}</option>
                  </select>
                </label>
                {(filter.mode === "contains" || filter.mode === "equals") && (
                  <label>
                    {t("Value")}
                    <input
                      value={filter.value ?? ""}
                      maxLength={512}
                      onChange={(event) =>
                        set(index, { ...filter, value: event.target.value })
                      }
                    />
                  </label>
                )}
                {filter.mode === "range" && (
                  <>
                    <label>
                      {t("Minimum")}
                      <input
                        type="number"
                        step="any"
                        value={filter.minimum ?? ""}
                        onChange={(event) =>
                          set(index, {
                            ...filter,
                            minimum: event.target.value
                              ? event.target.valueAsNumber
                              : null,
                          })
                        }
                      />
                    </label>
                    <label>
                      {t("Maximum")}
                      <input
                        type="number"
                        step="any"
                        value={filter.maximum ?? ""}
                        onChange={(event) =>
                          set(index, {
                            ...filter,
                            maximum: event.target.value
                              ? event.target.valueAsNumber
                              : null,
                          })
                        }
                      />
                    </label>
                  </>
                )}
                <IconButton
                  type="button"
                  label={t("Remove filter")}
                  onClick={() =>
                    setDraft(draft.filter((_, position) => position !== index))
                  }
                >
                  <X size={16} />
                </IconButton>
              </div>
            );
          })}
          <Button
            type="button"
            variant="ghost"
            disabled={draft.length >= 20}
            onClick={add}
          >
            <Plus size={16} />
            {t("Add filter")}
          </Button>
        </div>
        <div className="modal-actions">
          <Button
            type="button"
            onClick={() => {
              save([]);
              close();
            }}
          >
            {t("Clear filters")}
          </Button>
          <Button type="submit" variant="primary">
            {t("Apply Filters")}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
