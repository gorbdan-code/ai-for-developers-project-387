import { describe, expect, it } from "vitest";
import { formatDayButton, SLOT_TIMES } from "./format";

describe("booking format helpers", () => {
  it("formats a day button label with weekday and date", () => {
    expect(formatDayButton("2026-12-21")).toBe("Пн, 21 декабря");
    expect(formatDayButton("2026-12-15")).toBe("Вт, 15 декабря");
  });

  it("builds the 36-cell slot grid from 09:00 to 17:45", () => {
    expect(SLOT_TIMES).toHaveLength(36);
    expect(SLOT_TIMES[0]).toBe("09:00");
    expect(SLOT_TIMES[35]).toBe("17:45");
    expect(SLOT_TIMES).toContain("17:30");
  });
});
