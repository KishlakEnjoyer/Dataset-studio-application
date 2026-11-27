import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createInterface } from "node:readline";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const backend = resolve(root, "backend");
const python = resolve(
  backend,
  ".venv",
  process.platform === "win32" ? "Scripts/python.exe" : "bin/python",
);
const token = randomBytes(32).toString("hex");
const child = spawn(
  python,
  ["-m", "dataset_studio.server", "--managed", "--web-dev"],
  {
    cwd: backend,
    stdio: ["pipe", "pipe", "inherit"],
    env: { ...process.env, DATASET_STUDIO_TOKEN: token },
  },
);
let vite;
let closing = false;
function stop(code = 0) {
  if (closing) return;
  closing = true;
  process.exitCode = code;
  vite?.kill();
  child.stdin.end();
  const timeout = setTimeout(() => child.kill(), 4000);
  timeout.unref();
}
child.on("error", (error) => {
  console.error(error.message);
  stop(1);
});
child.on("exit", () => {
  if (!closing) {
    console.error("The Python backend exited.");
    stop(1);
  }
});
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
const announcements = createInterface({ input: child.stdout });
announcements.once("line", async (line) => {
  try {
    const { port } = JSON.parse(line);
    const origin = "http://127.0.0.1:" + port;
    const response = await fetch(origin + "/api/v1/health", {
      headers: { Authorization: "Bearer " + token },
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error("Backend health check failed.");
    vite = spawn(
      process.execPath,
      [resolve(root, "node_modules/vite/bin/vite.js")],
      {
        cwd: resolve(root, "frontend"),
        stdio: "inherit",
        env: {
          ...process.env,
          DATASET_STUDIO_API_ORIGIN: origin,
          DATASET_STUDIO_PROXY_TOKEN: token,
        },
      },
    );
    vite.on("exit", (code) => stop(code ?? 0));
    vite.on("error", (error) => {
      console.error(error.message);
      stop(1);
    });
  } catch (error) {
    console.error(error.message);
    stop(1);
  }
});
