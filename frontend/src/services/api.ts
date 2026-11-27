import { invoke, isTauri } from "@tauri-apps/api/core";
import type { components } from "./generated";

type Models = components["schemas"];
export type { Models };
export type Dataset = Models["Dataset"];
export type Cell = Models["Row"]["cells"][number];
export type Column = Models["Column"];
export type ColumnKind = Column["kind"];
export type ImportOptions = Omit<Models["FileImport"], "path">;
export type DataSource =
  { name: string; path: string } | { name: string; file: File };

export type BackendStatus =
  { status: "starting" | "ready" } | { status: "failed"; message: string };

type NativeRequest =
  | { operation: "health" | "current" | "example" }
  | { operation: "preview" | "import"; body: Models["FileImport"] }
  | { operation: "close" | "overview"; id: string }
  | { operation: "rows"; id: string; body: Models["RowQuery"] }
  | { operation: "column"; id: string; column: number }
  | {
      operation: "distribution";
      id: string;
      column: number;
      bins: number;
      top: number;
    }
  | { operation: "cell"; id: string; row: number; column: number }
  | { operation: "export_rows"; id: string; body: Models["ExportRows"] };

interface BridgeResponse {
  status: number;
  body: unknown;
}

export class APIError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

function unwrap<T>(response: BridgeResponse): T {
  if (response.status < 200 || response.status >= 300) {
    const error = response.body as {
      error?: {
        message?: string;
        code?: string;
        details?: Record<string, unknown>;
      };
    } | null;
    throw new APIError(
      error?.error?.message ??
        "The local backend could not complete this request.",
      error?.error?.code,
      error?.error?.details,
    );
  }
  return response.body as T;
}

async function web<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch("/api/v1/" + path, {
    ...init,
    cache: "no-store",
  });
  if (response.status === 204) return undefined as T;
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new APIError("The local backend is unavailable.");
  }
  return unwrap<T>({ status: response.status, body: await response.json() });
}

async function request<T>(
  native: NativeRequest,
  path: string,
  method = "GET",
): Promise<T> {
  if (isTauri()) {
    return unwrap<T>(
      await invoke<BridgeResponse>("backend_request", { request: native }),
    );
  }
  return web<T>(
    path,
    "body" in native
      ? {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(native.body),
        }
      : { method },
  );
}

function importSource<T>(
  source: DataSource,
  options: ImportOptions,
  operation: "preview" | "import",
) {
  if ("path" in source) {
    return request<T>(
      { operation, body: { ...options, path: source.path } },
      "datasets/" + operation,
      "POST",
    );
  }
  if (source.file.size > 32 * 1024 * 1024) {
    return Promise.reject(
      new APIError("Imports are limited to 32 MiB.", "FILE_TOO_LARGE"),
    );
  }
  const query = new URLSearchParams({
    name: source.name,
    options: JSON.stringify(options),
  });
  return web<T>("datasets/upload/" + operation + "?" + query, {
    method: "POST",
    body: source.file,
  });
}

const base = (id: string) => "datasets/" + id;

export const api = {
  async status(): Promise<BackendStatus> {
    if (isTauri()) return invoke("backend_status");
    try {
      await request<Models["Health"]>({ operation: "health" }, "health");
      return { status: "ready" };
    } catch {
      return {
        status: "failed",
        message: "Start the local backend with npm run dev:web.",
      };
    }
  },
  current: () => request<Dataset | null>({ operation: "current" }, "datasets"),
  example: () =>
    request<Dataset>({ operation: "example" }, "datasets/example", "POST"),
  preview: (source: DataSource, options: ImportOptions) =>
    importSource<Models["Preview"]>(source, options, "preview"),
  import: (source: DataSource, options: ImportOptions) =>
    importSource<Dataset>(source, options, "import"),
  close: (id: string) =>
    request<null>({ operation: "close", id }, base(id), "DELETE"),
  overview: (id: string) =>
    request<Models["Overview"]>(
      { operation: "overview", id },
      base(id) + "/overview",
    ),
  rows: (id: string, body: Models["RowQuery"]) =>
    request<Models["Rows"]>(
      { operation: "rows", id, body },
      base(id) + "/rows",
      "POST",
    ),
  column: (id: string, column: number) =>
    request<Models["ColumnDetail"]>(
      { operation: "column", id, column },
      base(id) + "/columns/" + column,
    ),
  distribution: (id: string, column: number, bins: number, top: number) =>
    request<Models["Distribution"]>(
      { operation: "distribution", id, column, bins, top },
      base(id) +
        "/columns/" +
        column +
        "/distribution?bins=" +
        bins +
        "&top=" +
        top,
    ),
  cell: (id: string, row: number, column: number) =>
    request<Cell>(
      { operation: "cell", id, row, column },
      base(id) + "/rows/" + row + "/cells/" + column,
    ),
  exportRows: (id: string, body: Models["ExportRows"]) =>
    request<Models["CsvExport"]>(
      { operation: "export_rows", id, body },
      base(id) + "/export/rows",
      "POST",
    ),
};

export function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : typeof error === "string"
      ? error
      : "Something went wrong.";
}
