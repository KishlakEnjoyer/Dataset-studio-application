import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const origin = process.env.DATASET_STUDIO_API_ORIGIN;
const token = process.env.DATASET_STUDIO_PROXY_TOKEN;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    proxy:
      origin && token
        ? {
            "/api/v1": {
              target: origin,
              changeOrigin: true,
              headers: { Authorization: "Bearer " + token },
            },
          }
        : undefined,
  },
  build: { target: "es2022" },
});
