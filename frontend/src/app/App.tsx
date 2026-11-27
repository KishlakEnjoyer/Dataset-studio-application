import { useLocale } from "../lib/i18n";
import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, UploadCloud, X } from "lucide-react";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { ErrorState, IconButton, Loading } from "../components/ui";
import { ImportDialog } from "../features/ImportDialog";
import { Overview } from "../features/Overview";
import { Inspector } from "../features/Inspector";
import { Settings } from "../features/Settings";
import { Welcome } from "../features/Welcome";
import { api } from "../services/api";
import type { DataSource, Dataset, ImportOptions } from "../services/api";
import {
  choosePath,
  openRepository,
  pathName,
  setNativeLanguage,
} from "../services/desktop";
import { navigation } from "./navigation";
import { Palette } from "./Palette";
import type { StudioCommand } from "./Palette";
import { Shell } from "./Shell";
import { usePreferences, useWorkspace } from "./store";

const Explorer = lazy(() =>
  import("../features/Explorer").then((module) => ({
    default: module.Explorer,
  })),
);
const Statistics = lazy(() =>
  import("../features/Statistics").then((module) => ({
    default: module.Statistics,
  })),
);
const Distributions = lazy(() =>
  import("../features/Distributions").then((module) => ({
    default: module.Distributions,
  })),
);
const Quality = lazy(() =>
  import("../features/Quality").then((module) => ({ default: module.Quality })),
);
const activeKey = ["active-dataset"];

export function App() {
  const { t, language, errorMessage } = useLocale();
  const client = useQueryClient();
  const preferences = usePreferences((state) => state.preferences);
  const update = usePreferences((state) => state.update);
  const remember = usePreferences((state) => state.remember);
  const { page, inspector, go, inspect, reset } = useWorkspace();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [source, setSource] = useState<{
    data: DataSource;
    options?: ImportOptions;
    key: number;
  }>();
  const sourceKey = useRef(0);
  const [importing, setImporting] = useState(false);
  const [drag, setDrag] = useState(false);
  const [systemDark, setSystemDark] = useState(
    () => !window.matchMedia("(prefers-color-scheme: light)").matches,
  );
  const [toast, setToast] = useState<{ message: string; error?: boolean }>();
  const fileInput = useRef<HTMLInputElement>(null);
  const chooseBusy = useRef(false);
  const browserDrag = useRef(0);
  const mainTheme =
    preferences.theme === "system"
      ? systemDark
        ? "dark"
        : "light"
      : preferences.theme;

  const statusQuery = useQuery({
    queryKey: ["backend"],
    queryFn: api.status,
    retry: false,
    refetchInterval: (query) =>
      query.state.data?.status === "starting" ? 350 : 3000,
  });
  const status = statusQuery.data ?? { status: "starting" as const };
  const ready = status.status === "ready";
  const active = useQuery({
    queryKey: activeKey,
    queryFn: api.current,
    enabled: ready,
    staleTime: Infinity,
  });
  const dataset = active.data ?? null;
  const notify = useCallback(
    (message: string, error?: boolean) => setToast({ message, error }),
    [],
  );

  const complete = (item: Dataset, settings?: ImportOptions) => {
    const previous = client.getQueryData<Dataset | null>(activeKey);
    if (previous) client.removeQueries({ queryKey: [previous.id] });
    if (item.source_path && settings)
      remember({ path: item.source_path, name: item.name, options: settings });
    reset();
    client.setQueryData(activeKey, item);
    setSource(undefined);
    notify(t("Opened {name}", { name: item.name }));
  };

  const example = useMutation({
    mutationFn: api.example,
    onSuccess: (item) => complete(item),
    onError: (error) => notify(errorMessage(error), true),
  });
  const closeDataset = useMutation({
    mutationFn: api.close,
    onSuccess: (_, id) => {
      client.removeQueries({ queryKey: [id] });
      client.setQueryData(activeKey, null);
      reset();
      notify(t("Dataset closed"));
    },
    onError: (error) => notify(errorMessage(error), true),
  });

  const closeActive = closeDataset.mutate;
  const busy = importing || example.isPending || closeDataset.isPending;
  const setImportSource = useCallback(
    (data: DataSource, options?: ImportOptions) => {
      sourceKey.current += 1;
      setSource({ data, options, key: sourceKey.current });
    },
    [],
  );
  const open = useCallback(async () => {
    if (!ready || busy || source || chooseBusy.current) return;
    try {
      if (!isTauri()) {
        fileInput.current?.click();
        return;
      }
      chooseBusy.current = true;
      const file = await choosePath(t("Open Dataset"), t("Delimited text"));
      if (file) setImportSource(file);
    } catch (error) {
      notify(errorMessage(error), true);
    } finally {
      chooseBusy.current = false;
    }
  }, [ready, busy, source, setImportSource, notify, t, errorMessage]);
  const close = useCallback(() => {
    if (dataset && !busy && !source) closeActive(dataset.id);
  }, [dataset, busy, source, closeActive]);
  const github = () => {
    void openRepository().catch((error) => notify(errorMessage(error), true));
  };
  const dropped = useCallback(
    (paths: string[]) => {
      if (!ready || busy || source) return;
      const path = paths[0];
      if (!path) return;
      if (paths.length > 1) {
        notify(t("Open one dataset at a time."), true);
        return;
      }
      setImportSource({ name: pathName(path), path });
    },
    [ready, busy, source, notify, setImportSource, t],
  );

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const change = () => setSystemDark(!media.matches);
    media.addEventListener("change", change);
    return () => media.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = mainTheme;
    root.dataset.accent = preferences.accent;
    root.dataset.density = preferences.density;
    root.style.setProperty("--font-size", preferences.fontSize + "px");
  }, [
    mainTheme,
    preferences.accent,
    preferences.density,
    preferences.fontSize,
  ]);
  useEffect(() => {
    const title = t("Dataset Studio");
    document.documentElement.lang = language;
    document.title = title;
    if (isTauri()) {
      void setNativeLanguage(language, title).catch(() =>
        notify(t("Could not update the native interface language."), true),
      );
    }
  }, [language, notify, t]);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(undefined), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey)) return;
      const key = event.key.toLowerCase();
      if ((event.code === "KeyK" || key === "k") && !source) {
        event.preventDefault();
        setPaletteOpen((shown) => !shown);
      }
      if ((event.code === "KeyO" || key === "o") && !isTauri()) {
        event.preventDefault();
        void open();
      }
    };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  }, [open, source]);
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    const subscriptions = [
      listen("studio-open", () => {
        void open();
      }),
      listen("studio-close", close),
      getCurrentWebview().onDragDropEvent(({ payload }) => {
        if (disposed) return;
        if (payload.type === "enter") setDrag(true);
        if (payload.type === "leave") setDrag(false);
        if (payload.type === "drop") {
          setDrag(false);
          dropped(payload.paths);
        }
      }),
    ];
    for (const subscription of subscriptions) {
      void subscription.catch((error) => {
        if (!disposed) notify(errorMessage(error), true);
      });
    }
    return () => {
      disposed = true;
      for (const subscription of subscriptions)
        void subscription.then(
          (unlisten) => unlisten(),
          () => undefined,
        );
    };
  }, [open, close, dropped, notify, errorMessage]);

  const commands: StudioCommand[] = [
    ...(ready && !busy
      ? [
          {
            id: "open",
            label: t("Open dataset"),
            run: () => {
              void open();
            },
          },
          {
            id: "example",
            label: t("Open example dataset"),
            run: () => example.mutate(),
          },
        ]
      : []),
    ...navigation
      .filter((item) => dataset || item.id === "settings")
      .map((item) => ({
        id: item.id,
        label: t(item.command),
        hint: t("Navigation"),
        run: () => go(item.id),
      })),
    {
      id: "theme",
      label: t(
        mainTheme === "dark" ? "Switch to light theme" : "Switch to dark theme",
      ),
      run: () => update({ theme: mainTheme === "dark" ? "light" : "dark" }),
    },
    ...(dataset
      ? [{ id: "close", label: t("Close dataset"), run: close }]
      : []),
    ...(dataset?.columns.map(({ name }, index) => ({
      id: "column:" + index,
      label: name,
      hint: t("Inspect column"),
      run: () => {
        if (page === "settings") go("statistics");
        inspect(index);
      },
    })) ?? []),
  ];

  let content;
  if (page === "settings") content = <Settings github={github} />;
  else if (active.isPending && ready)
    content = (
      <div className="page">
        <Loading label={t("Opening workspace")} />
      </div>
    );
  else if (active.isError && !dataset)
    content = (
      <div className="page">
        <ErrorState
          message={errorMessage(active.error)}
          retry={() => void active.refetch()}
        />
      </div>
    );
  else if (!dataset)
    content = (
      <Welcome
        open={() => void open()}
        example={() => example.mutate()}
        recent={(item) => setImportSource(item, item.options)}
        ready={ready && !busy}
      />
    );
  else {
    switch (page) {
      case "overview":
        content = <Overview dataset={dataset} key={dataset.id} />;
        break;
      case "explorer":
        content = (
          <Explorer dataset={dataset} notify={notify} key={dataset.id} />
        );
        break;
      case "statistics":
        content = <Statistics dataset={dataset} key={dataset.id} />;
        break;
      case "distributions":
        content = <Distributions dataset={dataset} key={dataset.id} />;
        break;
      case "quality":
        content = <Quality dataset={dataset} key={dataset.id} />;
        break;
    }
  }

  return (
    <div
      className="app-root"
      onDragEnter={(event) => {
        if (isTauri() || !event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        browserDrag.current += 1;
        setDrag(true);
      }}
      onDragOver={(event) => {
        if (!isTauri() && event.dataTransfer.types.includes("Files"))
          event.preventDefault();
      }}
      onDragLeave={() => {
        if (isTauri() || !browserDrag.current) return;
        browserDrag.current -= 1;
        if (!browserDrag.current) setDrag(false);
      }}
      onDrop={(event) => {
        if (isTauri()) return;
        event.preventDefault();
        browserDrag.current = 0;
        setDrag(false);
        if (!ready || busy || source) return;
        if (event.dataTransfer.files.length > 1) {
          notify(t("Open one dataset at a time."), true);
          return;
        }
        const file = event.dataTransfer.files[0];
        if (file) setImportSource({ name: file.name, file });
      }}
    >
      <input
        ref={fileInput}
        type="file"
        accept=".csv,.tsv,text/csv,text/tab-separated-values"
        className="hidden"
        aria-label={t("Select CSV file")}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) setImportSource({ name: file.name, file });
          event.currentTarget.value = "";
        }}
      />
      <Shell
        dataset={dataset}
        status={status}
        busy={busy}
        open={() => void open()}
        palette={() => setPaletteOpen(true)}
        close={close}
        github={github}
        inspector={
          dataset && inspector !== null && page !== "settings" ? (
            <Inspector
              key={dataset.id + ":" + inspector}
              dataset={dataset}
              index={inspector}
            />
          ) : null
        }
      >
        {status.status === "failed" && (
          <div className="backend-notice">
            <ErrorState
              message={errorMessage(status.message)}
              retry={() => void statusQuery.refetch()}
            />
          </div>
        )}
        <Suspense
          fallback={
            <div className="page">
              <Loading label={t("Opening section")} />
            </div>
          }
        >
          {content}
        </Suspense>
      </Shell>
      {paletteOpen && (
        <Palette commands={commands} close={() => setPaletteOpen(false)} />
      )}
      {source && (
        <ImportDialog
          source={source.data}
          options={source.options}
          key={source.key}
          close={() => setSource(undefined)}
          complete={complete}
          setBusy={setImporting}
        />
      )}
      {drag && !source && !busy && (
        <div className="drop-overlay">
          <UploadCloud size={35} />
          <strong>{t("Drop a CSV or TSV to preview")}</strong>
        </div>
      )}
      {toast && (
        <div
          className={"toast " + (toast.error ? "error" : "")}
          role={toast.error ? "alert" : "status"}
        >
          {!toast.error && <CheckCircle2 size={17} />}
          <span>{toast.message}</span>
          <IconButton
            label={t("Dismiss notification")}
            onClick={() => setToast(undefined)}
          >
            <X size={14} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
