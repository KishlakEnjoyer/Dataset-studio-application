import { invoke, isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import type { Language } from "../lib/messages";

export const repository =
  "https://github.com/KishlakEnjoyer/Dataset-studio-application";
export async function choosePath(title: string, filterName: string) {
  const path = await open({
    title,
    multiple: false,
    directory: false,
    filters: [{ name: filterName, extensions: ["csv", "tsv"] }],
  });
  return typeof path === "string" ? { path, name: pathName(path) } : null;
}

export function setNativeLanguage(language: Language, title: string) {
  return invoke<void>("set_native_language", { language, title });
}

export function pathName(path: string) {
  return path.split(/[/\\]/).at(-1) || path;
}

export async function openRepository() {
  if (isTauri()) await openUrl(repository);
  else window.open(repository, "_blank", "noopener,noreferrer");
}

export async function copyText(text: string) {
  if (isTauri()) await writeText(text);
  else await navigator.clipboard.writeText(text);
}

export async function saveCsv(name: string, text: string, language: Language) {
  if (isTauri())
    return invoke<boolean>("save_csv", { name, content: text, language });
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
