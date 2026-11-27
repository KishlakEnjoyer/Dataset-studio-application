import { useLocale } from "../lib/i18n";
import { Maximize2, Minimize2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Config, Data, Layout } from "plotly.js";
import type { Models } from "../services/api";
import { Empty, ErrorState, IconButton, Loading, custom } from "./ui";
import { usePreferences } from "../app/store";

export interface Bar {
  label: string;
  value: number;
  tooltip?: string;
}

export function chartBars(
  data: Models["Distribution"],
  metric: (value: number) => string,
): Bar[] {
  const bins = data.bins ?? [];
  const categories = data.categories ?? [];
  if (data.kind === "categories") {
    return categories.map(({ value, count }) => ({
      label: String(value),
      value: count,
    }));
  }
  return bins.map(({ start, end, count }, index) => ({
    label: metric(start),
    value: count,
    tooltip:
      start === end
        ? metric(start)
        : "[" +
          metric(start) +
          " – " +
          metric(end) +
          (index === bins.length - 1 ? "]" : ")"),
  }));
}

export function HorizontalBars({
  bars,
  total,
  format,
  tone = "accent",
}: {
  bars: Bar[];
  total?: number;
  format?: (value: number) => string;
  tone?: string;
}) {
  const { t, count } = useLocale();
  const max = total ?? Math.max(1, ...bars.map((bar) => bar.value));
  if (!bars.length) return <Empty>{t("No values to display.")}</Empty>;
  return (
    <div className="horizontal-bars">
      {bars.map(({ label, value }, index) => (
        <div className="bar-row" key={index}>
          <span title={label} className="bar-name">
            {label}
          </span>
          <span className="bar-track" aria-hidden="true">
            <i
              className={"bar-fill " + tone}
              style={custom({ "--bar": (value / max) * 100 + "%" })}
            />
          </span>
          <span className="bar-value">{(format ?? count)(value)}</span>
        </div>
      ))}
    </div>
  );
}

export function MiniDistribution({ bars }: { bars: Bar[] }) {
  const { t, count } = useLocale();
  if (!bars.length) return <Empty>{t("No values to display.")}</Empty>;
  const height = Math.max(1, ...bars.map((bar) => bar.value));
  return (
    <div
      className="mini-distribution"
      role="img"
      aria-label={t("Distribution of observation counts")}
    >
      <div className="mini-axis">
        <span>{count(height)}</span>
        <span>{count(Math.floor(height / 2))}</span>
        <span>0</span>
      </div>
      <div className="mini-chart">
        <div className="mini-grid">
          <span />
          <span />
          <span />
        </div>
        <div className="mini-columns">
          {bars.map((bar, index) => (
            <div key={index}>
              <i
                style={custom({ "--bar": (bar.value / height) * 100 + "%" })}
                title={
                  (bar.tooltip ?? bar.label) +
                  " · " +
                  t("{count} observations", { count: count(bar.value) })
                }
              />
            </div>
          ))}
        </div>
        <div className="mini-labels">
          {[bars[0], bars[Math.floor((bars.length - 1) / 2)], bars.at(-1)]
            .filter((bar, index, items) => bar && items.indexOf(bar) === index)
            .map((bar, index) => (
              <span key={index}>{bar?.label}</span>
            ))}
        </div>
      </div>
    </div>
  );
}

const plotLocales: Config["locales"] = {
  ru: {
    dictionary: {
      "Download plot as a png": "Скачать график в PNG",
      Zoom: "Масштабирование",
      Pan: "Перемещение",
      "Zoom in": "Увеличить",
      "Zoom out": "Уменьшить",
      Autoscale: "Автомасштаб",
      "Reset axes": "Сбросить оси",
      "Produced with Plotly.js": "График Plotly.js",
    },
    format: { decimal: ",", thousands: " ", grouping: [3] },
  },
};

export function InteractiveChart({
  bars,
  title,
  histogram,
}: {
  bars: Bar[];
  title: string;
  histogram: boolean;
}) {
  const { t, count, language } = useLocale();
  const node = useRef<HTMLDivElement>(null);
  const [failure, setFailure] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(true);
  const theme = usePreferences((state) => state.preferences.theme);
  const accent = usePreferences((state) => state.preferences.accent);
  useEffect(() => {
    const element = node.current;
    if (!element || !bars.length) return;
    let disposed = false;
    let purge: (() => void) | undefined;
    let observer: ResizeObserver | undefined;
    const render = async () => {
      const Plotly = (await import("plotly.js-basic-dist-min")).default;
      if (disposed) return;
      const style = getComputedStyle(element);
      const text = style.getPropertyValue("--muted").trim();
      const line = style.getPropertyValue("--border").trim();
      const trace: Data = {
        type: "bar",
        x: bars.map((_, index) => index),
        y: bars.map(({ value }) => value),
        text: bars.map(({ label, tooltip }) => escapePlot(tooltip ?? label)),
        customdata: bars.map((bar) =>
          t("{count} observations", { count: count(bar.value) }),
        ),
        hovertemplate: "%{text}<br>%{customdata}<extra></extra>",
        marker: { color: style.getPropertyValue("--accent").trim() },
      };
      const step = Math.max(1, Math.ceil(bars.length / (histogram ? 7 : 12)));
      const displayed = bars
        .map((bar, index) => ({ bar, index }))
        .filter(({ index }) => index % step === 0 || index === bars.length - 1);
      const layout: Partial<Layout> = {
        autosize: true,
        dragmode: "zoom",
        bargap: histogram ? 0.04 : 0.28,
        margin: { t: 28, r: 22, b: histogram ? 55 : 100, l: 60 },
        paper_bgcolor: "transparent",
        plot_bgcolor: "transparent",
        font: { family: "Inter Variable, system-ui", color: text, size: 11 },
        xaxis: {
          tickmode: "array",
          tickvals: displayed.map(({ index }) => index),
          ticktext: displayed.map(({ bar }) =>
            escapePlot(bar.label.slice(0, 24)),
          ),
          tickangle: histogram ? 0 : -30,
          gridcolor: line,
          title: { text: escapePlot(title) },
        },
        yaxis: {
          rangemode: "tozero",
          gridcolor: line,
          title: { text: t("Observations") },
        },
      };
      const config: Partial<Config> = {
        locale: language,
        locales: plotLocales,
        displaylogo: false,
        responsive: true,
        displayModeBar: true,
        modeBarButtonsToRemove: ["select2d", "lasso2d"],
        toImageButtonOptions: { format: "png", filename: "distribution" },
      };
      purge = () => Plotly.purge(element);
      await Plotly.react(element, [trace], layout, config);
      if (disposed) {
        purge();
        return;
      }
      observer = new ResizeObserver(() => {
        void Plotly.Plots.resize(element);
      });
      observer.observe(element);
      setLoading(false);
    };
    const frame = requestAnimationFrame(() => {
      void render().catch(() => {
        if (!disposed) {
          setLoading(false);
          setFailure(true);
        }
      });
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      purge?.();
    };
  }, [bars, title, histogram, theme, accent, language, t, count]);
  useEffect(() => {
    if (!expanded) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [expanded]);
  if (!bars.length)
    return <Empty>{t("No values to plot for this column.")}</Empty>;
  return (
    <div className={expanded ? "chart-shell expanded" : "chart-shell"}>
      <IconButton
        label={expanded ? t("Exit expanded chart") : t("Expand chart")}
        onClick={() => setExpanded(!expanded)}
      >
        {expanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </IconButton>
      {loading && <Loading label={t("Loading chart")} />}
      {failure && (
        <ErrorState message={t("The interactive chart could not render.")} />
      )}
      <div
        ref={node}
        className="plot"
        aria-label={t("{column} distribution", { column: title })}
      />
      <details className="chart-data">
        <summary>{t("View chart data")}</summary>
        <HorizontalBars
          bars={bars.map((bar) => ({
            ...bar,
            label: bar.tooltip ?? bar.label,
          }))}
        />
      </details>
    </div>
  );
}

function escapePlot(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
