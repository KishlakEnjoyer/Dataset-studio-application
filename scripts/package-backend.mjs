import { spawnSync } from "node:child_process";
import { mkdir, copyFile, chmod } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const backend = resolve(root, "backend");
const work = resolve(root, "build", "sidecar");
const dist = resolve(work, "dist");
const binaries = resolve(root, "src-tauri", "binaries");
const python = resolve(
  backend,
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const host = spawnSync("rustc", ["--print", "host-tuple"], {
  encoding: "utf8",
});
if (host.error || host.status !== 0)
  throw new Error(host.error?.message || host.stderr);
const target = host.stdout.trim();
if (
  process.env.DATASET_STUDIO_TARGET &&
  process.env.DATASET_STUDIO_TARGET !== target
) {
  throw new Error(
    "Build the Python sidecar on a runner native to " +
      process.env.DATASET_STUDIO_TARGET,
  );
}
const suffix = process.platform === "win32" ? ".exe" : "";
await mkdir(work, { recursive: true });
await mkdir(binaries, { recursive: true });
const bootstrap = spawnSync(
  python,
  [
    "-m",
    "PyInstaller",
    "--noconfirm",
    "--clean",
    "--onefile",
    "--name",
    "dataset-studio-backend",
    "--paths",
    backend,
    "--specpath",
    work,
    "--workpath",
    resolve(work, "work"),
    "--distpath",
    dist,
    "--hidden-import",
    "uvicorn.loops.asyncio",
    "--hidden-import",
    "uvicorn.protocols.http.h11_impl",
    "--hidden-import",
    "uvicorn.lifespan.on",
    "--add-data",
    resolve(backend, "dataset_studio", "examples") + ":dataset_studio/examples",
    resolve(root, "scripts", "backend-entry.py"),
  ],
  {
    cwd: backend,
    stdio: "inherit",
    env: { ...process.env, PYINSTALLER_CONFIG_DIR: work },
  },
);
if (bootstrap.error || bootstrap.status !== 0) {
  throw new Error(
    bootstrap.error?.message ??
      "PyInstaller could not build the backend sidecar.",
  );
}
const dest = resolve(binaries, "dataset-studio-backend-" + target + suffix);
await copyFile(resolve(dist, "dataset-studio-backend" + suffix), dest);
if (process.platform !== "win32") await chmod(dest, 0o755);
console.log("Packaged " + target + " backend sidecar.");
