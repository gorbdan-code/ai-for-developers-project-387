import { defineConfig } from "@playwright/test";

const baseURL = process.env.E2E_BASE_URL;
if (!baseURL) {
  throw new Error("E2E_BASE_URL is required to run the browser scenario");
}

export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  reporter: [["list"]],
  outputDir: process.env.E2E_OUTPUT_DIR ?? ".scratch/e2e-guest-flow/playwright",
  use: {
    baseURL,
    headless: true,
    // Часовой пояс браузера закреплён: сценарий обязан падать в любом окружении,
    // если интервал на итоговом экране посчитан в локальном времени устройства.
    timezoneId: "UTC",
    // В CI успешный прогон тоже сохраняет trace: человек открывает его перед
    // мержем. Локальная проверка пишет trace только при падении.
    trace: process.env.E2E_TRACE === "on" ? "on" : "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: { browserName: "chromium" },
    },
  ],
});
