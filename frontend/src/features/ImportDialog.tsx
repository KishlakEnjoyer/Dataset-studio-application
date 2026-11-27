import { useLocale } from "../lib/i18n";
import { useEffect, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Upload } from "lucide-react";
import { Button, ErrorState, Loading, Modal } from "../components/ui";
import { PreviewTable } from "../components/PreviewTable";
import { api } from "../services/api";
import type { DataSource, Dataset, ImportOptions } from "../services/api";

const initial: ImportOptions = {
  delimiter: "auto",
  encoding: "utf-8-sig",
  header: true,
  skip_rows: 0,
  decimal: ".",
  missing_values: [],
};

export function ImportDialog({
  source,
  options,
  close,
  complete,
  setBusy,
}: {
  source: DataSource;
  options?: ImportOptions;
  close: () => void;
  complete: (dataset: Dataset, options: ImportOptions) => void;
  setBusy: (value: boolean) => void;
}) {
  const { t, bytes, count, errorMessage } = useLocale();
  const [draft, setDraft] = useState<ImportOptions>({ ...initial, ...options });
  const [missing, setMissing] = useState(
    draft.missing_values?.join(", ") ?? "",
  );
  const [applied, apply] = useState(draft);
  const current = {
    ...draft,
    missing_values: missing
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean),
  };
  const changed = JSON.stringify(current) !== JSON.stringify(applied);
  const preview = useQuery({
    queryKey: ["preview", source.name, applied],
    queryFn: () => api.preview(source, applied),
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const importFile = useMutation({
    mutationFn: () => api.import(source, applied),
    onSuccess: (dataset) => complete(dataset, applied),
  });
  useEffect(() => {
    setBusy(importFile.isPending);
    return () => setBusy(false);
  }, [importFile.isPending, setBusy]);
  return (
    <Modal
      open
      setOpen={(value) => {
        if (!value && !importFile.isPending) close();
      }}
      title={t("Import dataset")}
      description={t("Review the preview and adjust how the file is read.")}
      className="import-modal"
    >
      <div className="modal-body">
        <div className="import-file">
          <FileSpreadsheet size={19} />
          <strong>{source.name}</strong>
          {preview.data && <span>{bytes(preview.data.disk_bytes)}</span>}
        </div>
        <form
          id="import-options"
          className="import-options"
          onSubmit={(event) => {
            event.preventDefault();
            importFile.reset();
            if (changed) apply(current);
            else void preview.refetch();
          }}
        >
          <label>
            {t("Delimiter")}
            <select
              value={draft.delimiter}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  delimiter: event.target.value as ImportOptions["delimiter"],
                })
              }
            >
              <option value="auto">{t("Automatic")}</option>
              <option value=",">{t("Comma")}</option>
              <option value=";">{t("Semicolon")}</option>
              <option value={"\t"}>{t("Tab")}</option>
              <option value="|">{t("Pipe")}</option>
            </select>
          </label>
          <label>
            {t("Encoding")}
            <select
              value={draft.encoding}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  encoding: event.target.value as ImportOptions["encoding"],
                })
              }
            >
              <option value="utf-8-sig">UTF-8</option>
              <option value="utf-16">UTF-16</option>
              <option value="cp1252">Windows-1252</option>
              <option value="cp1251">Windows-1251</option>
              <option value="latin-1">Latin-1</option>
            </select>
          </label>
          <label>
            {t("Decimal separator")}
            <select
              value={draft.decimal}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  decimal: event.target.value as ImportOptions["decimal"],
                })
              }
            >
              <option value=".">{t("Period")}</option>
              <option value=",">{t("Comma")}</option>
            </select>
          </label>
          <label>
            {t("Skip rows")}
            <input
              value={draft.skip_rows}
              type="number"
              min={0}
              max={10000}
              required
              onChange={(event) =>
                setDraft({
                  ...draft,
                  skip_rows: event.target.valueAsNumber || 0,
                })
              }
            />
          </label>
          <label className="missing-input">
            {t("Additional missing values")}
            <input
              value={missing}
              onChange={(event) => setMissing(event.target.value)}
              placeholder={t("Comma-separated, e.g. N/A, unknown")}
            />
          </label>
          <label className="check-label">
            <input
              type="checkbox"
              checked={draft.header}
              onChange={(event) =>
                setDraft({ ...draft, header: event.target.checked })
              }
            />{" "}
            {t("First row is a header")}
          </label>
        </form>
        {preview.isFetching ? (
          <Loading label={t("Reading preview")} />
        ) : preview.isError ? (
          <ErrorState message={errorMessage(preview.error)} />
        ) : (
          preview.data && (
            <div className="import-preview">
              <div className="subheading">
                <strong>{t("Import preview")}</strong>
                <span>
                  {t("First {count} rows · provisional types", {
                    count: count(preview.data.rows.length),
                  })}
                </span>
              </div>
              <PreviewTable
                columns={preview.data.columns}
                rows={preview.data.rows}
              />
            </div>
          )
        )}
        {importFile.isError && (
          <ErrorState message={errorMessage(importFile.error)} />
        )}
      </div>
      <div className="modal-actions">
        <Button onClick={close} disabled={importFile.isPending}>
          {t("Cancel")}
        </Button>
        <Button
          type="submit"
          form="import-options"
          disabled={preview.isFetching || importFile.isPending}
        >
          {t("Refresh Preview")}
        </Button>
        <Button
          variant="primary"
          onClick={() => importFile.mutate()}
          disabled={
            changed ||
            !preview.data ||
            preview.isFetching ||
            importFile.isPending
          }
        >
          <Upload size={15} />
          {importFile.isPending ? t("Importing…") : t("Import Dataset")}
        </Button>
      </div>
    </Modal>
  );
}
