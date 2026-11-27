import { useLocale } from "../lib/i18n";
import { ArrowRight, FileSpreadsheet, FolderOpen, Table2 } from "lucide-react";
import { Button } from "../components/ui";
import { usePreferences } from "../app/store";
import { primaryModifier } from "../lib/format";
import type { ImportOptions } from "../services/api";

export function Welcome({
  open,
  example,
  recent,
  ready,
}: {
  open: () => void;
  example: () => void;
  recent: (item: {
    path: string;
    name: string;
    options: ImportOptions;
  }) => void;
  ready: boolean;
}) {
  const { t } = useLocale();
  const files = usePreferences((state) => state.preferences.recent);
  return (
    <div className="welcome">
      <h1>{t("Open a dataset")}</h1>
      <div className="welcome-drop">
        <div>
          <p>{t("Drop a CSV or TSV file here")}</p>
          <span className="welcome-shortcut">
            <kbd>{primaryModifier()} O</kbd> {t("to browse")}
          </span>
        </div>
        <Button disabled={!ready} onClick={open}>
          <FolderOpen size={16} />
          {t("Browse Files")}
        </Button>
      </div>
      <button className="welcome-example" onClick={example} disabled={!ready}>
        <Table2 size={16} />
        <span>{t("Open example dataset")}</span>
        <small>{t("Retail orders")}</small>
        <ArrowRight size={15} />
      </button>
      <section className="recent">
        <h2>{t("Recent datasets")}</h2>
        {files.length ? (
          <ul>
            {files.map((item) => (
              <li key={item.path}>
                <button
                  onClick={() => recent(item)}
                  disabled={!ready}
                  title={item.path}
                >
                  <FileSpreadsheet size={15} />
                  <span>
                    <strong>{item.name}</strong>
                    <small>{item.path}</small>
                  </span>
                  <ArrowRight size={15} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p>{t("No recent files.")}</p>
        )}
      </section>
    </div>
  );
}
