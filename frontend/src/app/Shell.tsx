import { useLocale } from "../lib/i18n";
import {
  Command,
  FileSpreadsheet,
  FolderOpen,
  GitBranch,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import { Brand, Button, IconButton, Resizer, custom } from "../components/ui";
import { primaryModifier } from "../lib/format";
import type { BackendStatus, Dataset } from "../services/api";
import { navigation } from "./navigation";
import { usePreferences, useWorkspace } from "./store";

export function Shell({
  dataset,
  status,
  busy,
  open,
  palette,
  close,
  github,
  children,
  inspector,
}: {
  dataset: Dataset | null;
  status: BackendStatus;
  busy: boolean;
  open: () => void;
  palette: () => void;
  close: () => void;
  github: () => void;
  children: ReactNode;
  inspector: ReactNode;
}) {
  const { t, bytes, count, errorMessage } = useLocale();
  const prefs = usePreferences((state) => state.preferences);
  const update = usePreferences((state) => state.update);
  const page = useWorkspace((state) => state.page);
  const go = useWorkspace((state) => state.go);
  const theme =
    prefs.theme === "system"
      ? window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : prefs.theme;
  const connection = {
    ready: t("Backend online"),
    starting: t("Starting backend"),
    failed: t("Backend offline"),
  }[status.status];
  function navButton(item: (typeof navigation)[number]) {
    return (
      <button
        key={item.id}
        aria-label={t(item.label)}
        title={prefs.collapsed ? t(item.label) : undefined}
        className={
          "nav-item " +
          (page === item.id && (dataset || item.id === "settings")
            ? "active"
            : "")
        }
        aria-current={
          page === item.id && (dataset || item.id === "settings")
            ? "page"
            : undefined
        }
        disabled={!dataset && item.id !== "settings"}
        onClick={() => go(item.id)}
      >
        <item.icon size={17} />
        <span>{t(item.label)}</span>
      </button>
    );
  }
  return (
    <div
      className="shell"
      style={custom({
        "--sidebar-width": prefs.collapsed ? "58px" : prefs.sidebarWidth + "px",
      })}
    >
      <header className="titlebar">
        <div className="brand">
          <Brand />
          <span>{t("Dataset Studio")}</span>
        </div>
        {dataset && (
          <div className="title-file">
            <FileSpreadsheet size={15} />
            <span title={dataset.name}>{dataset.name}</span>
            <IconButton
              label={t("Close dataset")}
              onClick={close}
              disabled={busy}
            >
              <X size={14} />
            </IconButton>
          </div>
        )}
        <div className="title-actions">
          <Button
            className="command-trigger"
            aria-label={t("Commands")}
            onClick={palette}
          >
            <Command size={15} />
            <span>{t("Commands")}</span>
            <kbd>{primaryModifier()} K</kbd>
          </Button>
          <IconButton
            label={
              theme === "dark"
                ? t("Switch to light theme")
                : t("Switch to dark theme")
            }
            onClick={() =>
              update({ theme: theme === "dark" ? "light" : "dark" })
            }
          >
            {theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}
          </IconButton>
          <Button
            onClick={open}
            variant="primary"
            disabled={status.status !== "ready" || busy}
          >
            <FolderOpen size={16} />
            {t("Open Dataset")}
          </Button>
        </div>
      </header>
      <div className="workspace-frame">
        <aside className={"sidebar " + (prefs.collapsed ? "collapsed" : "")}>
          <nav aria-label={t("Workspace sections")}>
            <div className="nav-label">{t("Workspace")}</div>
            {navigation.slice(0, -1).map(navButton)}
            <div className="nav-tools">
              {navigation.slice(-1).map(navButton)}
            </div>
          </nav>
          <div className="sidebar-footer">
            <button className="nav-item" onClick={github} title="GitHub">
              <GitBranch size={16} />
              <span>GitHub</span>
            </button>
            <IconButton
              label={
                prefs.collapsed ? t("Expand sidebar") : t("Collapse sidebar")
              }
              onClick={() => update({ collapsed: !prefs.collapsed })}
            >
              {prefs.collapsed ? (
                <PanelLeftOpen size={17} />
              ) : (
                <PanelLeftClose size={17} />
              )}
            </IconButton>
          </div>
          {!prefs.collapsed && (
            <Resizer
              width={prefs.sidebarWidth}
              onResize={(sidebarWidth) => update({ sidebarWidth })}
              min={172}
              max={310}
            />
          )}
        </aside>
        <main id="workspace" className="main-workspace">
          {children}
        </main>
        {inspector}
      </div>
      <footer className="statusbar">
        <span
          className="connection"
          title={
            status.status === "failed"
              ? errorMessage(status.message)
              : undefined
          }
        >
          <i className={"dot " + status.status} />
          {connection}
        </span>
        {dataset && (
          <>
            <span className="status-file">{dataset.name}</span>
            <span>
              {t("{rows} rows × {columns} columns", {
                rows: count(dataset.row_count),
                columns: count(dataset.column_count),
              })}
            </span>
            <span>
              {t("{size} in memory", { size: bytes(dataset.memory_bytes) })}
            </span>
          </>
        )}
        {busy && (
          <span className="operation">
            <span className="spinner" />
            {t("Importing")}
          </span>
        )}
        <span className="version">v0.1.0</span>
      </footer>
    </div>
  );
}
