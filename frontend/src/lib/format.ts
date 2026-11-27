import type { Cell, ColumnKind } from "../services/api";
import type { Language, Message } from "./messages";

export function createFormats(language: Language) {
  const integerFormat = new Intl.NumberFormat(language);
  const fractionFormat = new Intl.NumberFormat(language, {
    maximumFractionDigits: 3,
  });
  const sizeFormat = new Intl.NumberFormat(language, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });
  const day = new Intl.DateTimeFormat(language);
  const dateTime = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "medium",
    timeZone: "UTC",
  });
  const count = (value: number) => integerFormat.format(value);
  const metric = (value: number | null | undefined) => {
    if (value === null || value === undefined) return "—";
    if (value !== 0 && (Math.abs(value) < 0.001 || Math.abs(value) >= 1e9))
      return value.toExponential(2);
    return fractionFormat.format(value);
  };
  const pct = (value: number | null | undefined) =>
    value == null ? "—" : metric(value) + "%";
  const units = language === "ru" ? ["Б", "КБ", "МБ"] : ["B", "KB", "MB"];
  const bytes = (value: number) => {
    if (value < 1024) return count(value) + " " + units[0];
    if (value < 1024 ** 2)
      return sizeFormat.format(value / 1024) + " " + units[1];
    return sizeFormat.format(value / 1024 ** 2) + " " + units[2];
  };
  return {
    count,
    metric,
    pct,
    bytes,
    date: (value: string) => day.format(new Date(value)),
    utcDateTime: (value: string) => dateTime.format(new Date(value)),
  };
}

export const asText = (cell: Cell) => (cell === null ? "" : String(cell));
export const kinds: Record<ColumnKind, Message> = {
  integer: "Integer",
  number: "Decimal",
  category: "Category",
  boolean: "Boolean",
  datetime: "Datetime",
  empty: "Empty",
};
export const primaryModifier = () =>
  /Mac|iPhone|iPad/i.test(navigator.platform) ? "⌘" : "Ctrl";
