import { useLocale } from "../lib/i18n";
import { usePreferences, defaults } from "../app/store";
import { Button, PageHeading, Panel } from "../components/ui";
import type { Language } from "../lib/messages";
import type { Theme } from "../app/store";

export function Settings({ github }: { github: () => void }) {
  const { t, language } = useLocale();
  const preferences = usePreferences((state) => state.preferences);
  const update = usePreferences((state) => state.update);
  return (
    <div className="page settings-page">
      <PageHeading title={t("Settings")} />
      <Panel title={t("Appearance")}>
        <div className="settings-body">
          <label>
            {t("Language")}
            <select
              value={language}
              onChange={(event) =>
                update({ language: event.currentTarget.value as Language })
              }
            >
              <option value="en" lang="en">
                English
              </option>
              <option value="ru" lang="ru">
                Русский
              </option>
            </select>
          </label>
          <label>
            {t("Theme")}
            <select
              value={preferences.theme}
              onChange={(event) =>
                update({ theme: event.target.value as Theme })
              }
            >
              <option value="dark">{t("Dark")}</option>
              <option value="light">{t("Light")}</option>
              <option value="system">{t("System")}</option>
            </select>
          </label>
          <label>
            {t("Accent")}
            <select
              value={preferences.accent}
              onChange={(event) =>
                update({
                  accent: event.target.value as typeof preferences.accent,
                })
              }
            >
              <option value="iris">{t("Iris")}</option>
              <option value="blue">{t("Blue")}</option>
              <option value="teal">{t("Teal")}</option>
            </select>
          </label>
          <label>
            {t("Interface density")}
            <select
              value={preferences.density}
              onChange={(event) =>
                update({
                  density: event.target.value as typeof preferences.density,
                })
              }
            >
              <option value="compact">{t("Compact")}</option>
              <option value="comfortable">{t("Comfortable")}</option>
            </select>
          </label>
          <label>
            {t("Font size")}
            <select
              value={preferences.fontSize}
              onChange={(event) =>
                update({ fontSize: Number(event.target.value) })
              }
            >
              {[12, 13, 14, 15, 16].map((size) => (
                <option value={size} key={size}>
                  {size} px
                </option>
              ))}
            </select>
          </label>
        </div>
      </Panel>
      <Panel title={t("Data analysis")}>
        <div className="settings-body">
          <label>
            {t("Default histogram bins")}
            <select
              value={preferences.bins}
              onChange={(event) => update({ bins: Number(event.target.value) })}
            >
              {[5, 10, 15, 20, 30, 40, 60, 80].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
          <label>
            {t("Default top categories")}
            <select
              value={preferences.categories}
              onChange={(event) =>
                update({ categories: Number(event.target.value) })
              }
            >
              {[3, 5, 10, 15, 20, 30].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </label>
        </div>
        <p className="panel-caption">
          {t(
            "The quality check flags columns with at least 30% missing values.",
          )}
        </p>
      </Panel>
      <Panel title={t("Local storage")}>
        <div className="settings-body">
          <label>
            {t("Recent datasets")}{" "}
            <Button
              onClick={() => update({ recent: [] })}
              disabled={!preferences.recent.length}
            >
              {t("Clear recent datasets")}
            </Button>
          </label>
          <p>
            {t(
              "Recent paths and preferences are stored in this app profile. Closing the dataset releases the active frame and its analysis cache.",
            )}
          </p>
        </div>
      </Panel>
      <Panel
        title={t("Application")}
        action={
          <Button variant="ghost" onClick={github}>
            {t("GitHub repository")}
          </Button>
        }
      >
        <div className="settings-body">
          <dl className="profile-summary">
            <div>
              <dt>{t("Version")}</dt>
              <dd>0.1.0</dd>
            </div>
            <div>
              <dt>{t("License")}</dt>
              <dd>MIT</dd>
            </div>
          </dl>
          <Button
            onClick={() =>
              update({ ...defaults, language, recent: preferences.recent })
            }
          >
            {t("Restore default preferences")}
          </Button>
        </div>
      </Panel>
    </div>
  );
}
