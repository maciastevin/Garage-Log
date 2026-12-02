/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error Node built-in; the app's tsconfig has no Node types (it targets the browser).
import { execSync } from "node:child_process";

declare const process: { env: Record<string, string | undefined> };

// D1: the build carries its commit and time, shown in Settings and used for "What's new".
function commit(): string {
  try {
    return String(execSync("git rev-parse --short HEAD", { stdio: ["ignore", "pipe", "ignore"] })).trim();
  } catch {
    return "dev";
  }
}

export default defineConfig({
  plugins: [react()],
  define: {
    __APP_VERSION__: JSON.stringify(process.env.APP_VERSION ?? commit()),
    __BUILD_TIME__: JSON.stringify(new Date().toISOString()),
  },
  // Relative asset paths so the same build runs on localhost and hosted inside Claude.
  base: "./",
  server: { host: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "garmin-connector/**/*.test.ts"],
  },
});
