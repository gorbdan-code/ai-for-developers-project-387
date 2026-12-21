import { describe, expect, it } from "vitest";
import { formatDurationWords } from "./formatDuration";

describe("formatDurationWords", () => {
  it.each([
    [15, "15 минут"],
    [30, "30 минут"],
    [45, "45 минут"],
    [60, "1 час"],
    [75, "1 час 15 минут"],
    [90, "1 час 30 минут"],
    [120, "2 часа"],
    [180, "3 часа"],
    [300, "5 часов"],
  ])("formats %i minutes as %s", (minutes, expected) => {
    expect(formatDurationWords(minutes)).toBe(expected);
  });
});
