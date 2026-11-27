import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { delimiter, join } from "node:path";
import { fileURLToPath } from "node:url";
import { logError, run } from "@tauri-apps/cli";

function hasRust(env) {
  return ["cargo", "rustc"].every(
    (command) =>
      spawnSync(command, ["--version"], { env, stdio: "ignore" }).status === 0,
  );
}

function useWorkspaceRust() {
  const cargoHome = fileURLToPath(new URL("../.tools/cargo", import.meta.url));
  const rustupHome = fileURLToPath(
    new URL("../.tools/rustup", import.meta.url),
  );
  const bin = join(cargoHome, "bin");
  const cargo = process.platform === "win32" ? "cargo.exe" : "cargo";
  if (!existsSync(join(bin, cargo)) || !existsSync(rustupHome)) return false;

  const path = [bin, process.env.PATH].filter(Boolean).join(delimiter);
  const env = {
    ...process.env,
    PATH: path,
    CARGO_HOME: cargoHome,
    RUSTUP_HOME: rustupHome,
  };
  if (!hasRust(env)) return false;

  process.env.PATH = path;
  process.env.CARGO_HOME = cargoHome;
  process.env.RUSTUP_HOME = rustupHome;
  return true;
}

if (!hasRust(process.env) && !useWorkspaceRust()) {
  console.error(
    "Cargo and rustc are required. Install Rust with rustup (https://rustup.rs), make sure Cargo is on PATH, and retry.",
  );
  process.exitCode = 1;
} else {
  const script = process.env.npm_lifecycle_event;
  try {
    await run(process.argv.slice(2), script ? "npm run " + script : "tauri");
  } catch (error) {
    logError(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
