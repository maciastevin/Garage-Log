/// <reference types="vitest" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // Relative asset paths so the same build runs on localhost and hosted inside Claude.
  base: "./",
  server: { host: true },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "garmin-connector/**/*.test.ts"],
  },
});
