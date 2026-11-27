import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Language } from "../lib/messages";
import type { ImportOptions } from "../services/api";

export type Page =
  | "overview"
  | "explorer"
  | "statistics"
  | "distributions"
  | "quality"
  | "settings";
export type Theme = "dark" | "light" | "system";

interface Recent {
  path: string;
  name: string;
  options: ImportOptions;
}

interface Preferences {
  language: Language;
  theme: Theme;
  density: "compact" | "comfortable";
  accent: "iris" | "blue" | "teal";
  fontSize: number;
  bins: number;
  categories: number;
  collapsed: boolean;
  sidebarWidth: number;
  inspectorWidth: number;
  recent: Recent[];
}
export const defaults: Preferences = {
  language: "en",
  theme: "dark",
  density: "compact",
  accent: "iris",
  fontSize: 13,
  bins: 20,
  categories: 10,
  collapsed: false,
  sidebarWidth: 220,
  inspectorWidth: 310,
  recent: [],
};

export const usePreferences = create<{
  preferences: Preferences;
  update: (value: Partial<Preferences>) => void;
  remember: (item: Recent) => void;
}>()(
  persist(
    (set) => ({
      preferences: defaults,
      update: (value) =>
        set(({ preferences }) => ({
          preferences: { ...preferences, ...value },
        })),
      remember: (item) =>
        set(({ preferences }) => ({
          preferences: {
            ...preferences,
            recent: [
              item,
              ...preferences.recent.filter((entry) => entry.path !== item.path),
            ].slice(0, 8),
          },
        })),
    }),
    {
      name: "dataset-studio-preferences",
      partialize: ({ preferences }) => ({ preferences }),
      merge: (persisted, current) => ({
        ...current,
        preferences: {
          ...defaults,
          ...(persisted as { preferences?: Preferences } | undefined)
            ?.preferences,
        },
      }),
    },
  ),
);

export const useWorkspace = create<{
  page: Page;
  inspector: number | null;
  chartColumn: number | null;
  go: (page: Page) => void;
  inspect: (column: number | null) => void;
  chart: (column: number) => void;
  reset: () => void;
}>((set) => ({
  page: "overview",
  inspector: null,
  chartColumn: null,
  go: (page) => set({ page }),
  inspect: (inspector) => set({ inspector }),
  chart: (chartColumn) => set({ chartColumn, page: "distributions" }),
  reset: () => set({ page: "overview", inspector: null, chartColumn: null }),
}));
