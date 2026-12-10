import { defineConfig } from "@playwright/test";

/* Smoke test against the production build served by the API (python web/dev.py --serve) on a spare port.
   Set HCT_PYTHON to the project's Python if `python` is not it (e.g. $HOME\.venvs\nlp\Scripts\python.exe).
   Set PW_CHROMIUM to use an already installed Chromium instead of `npx playwright install chromium`. */
const PORT = Number(process.env.HCT_TEST_PORT ?? 8123);
const PY = process.env.HCT_PYTHON ?? (process.platform === "win32" ? "python" : "python3");

export default defineConfig({
  testDir: "tests",
  timeout: 60_000,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
    launchOptions: process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {},
  },
  webServer: {
    command: `"${PY}" ../dev.py --serve --no-browser --api-port ${PORT}`,
    url: `http://127.0.0.1:${PORT}/api/health`,
    timeout: 180_000,
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "pipe",
    gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
  },
});
