import {
  Activity,
  BarChart3,
  LayoutDashboard,
  Settings2,
  Sheet,
  Table2,
} from "lucide-react";
import type { Message } from "../lib/messages";
import type { Page } from "./store";

export const navigation = [
  {
    id: "overview",
    label: "Overview",
    command: "Open Overview",
    icon: LayoutDashboard,
  },
  {
    id: "explorer",
    label: "Data Explorer",
    command: "Open Data Explorer",
    icon: Table2,
  },
  {
    id: "statistics",
    label: "Column Statistics",
    command: "Open Column Statistics",
    icon: Sheet,
  },
  {
    id: "distributions",
    label: "Distributions",
    command: "Open Distributions",
    icon: BarChart3,
  },
  {
    id: "quality",
    label: "Data Quality",
    command: "Show quality warnings",
    icon: Activity,
  },
  {
    id: "settings",
    label: "Settings",
    command: "Open Settings",
    icon: Settings2,
  },
] satisfies {
  id: Page;
  label: Message;
  command: Message;
  icon: typeof LayoutDashboard;
}[];
