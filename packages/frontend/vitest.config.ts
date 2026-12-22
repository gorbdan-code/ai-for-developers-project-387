import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    // The checks must fail in any environment when an interval is computed in the
    // local time of the device, so the run never inherits the time zone of the
    // machine it starts on.
    env: { TZ: "UTC" },
  },
});
