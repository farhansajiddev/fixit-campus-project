// vitest.config.js: client unit tests (npm test) run in a simulated browser (jsdom).
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: { environment: "jsdom", setupFiles: ["./src/__tests__/setup.js"] }
});
