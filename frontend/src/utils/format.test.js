import { describe, expect, it } from "vitest";
import { addDays, formatTime, greeting, parseISO, plural, scheduleLabel, toISO } from "./format";

describe("format utils", () => {
  it("round-trips ISO dates without timezone drift", () => {
    expect(toISO(parseISO("2026-03-05"))).toBe("2026-03-05");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
  it("labels schedules", () => {
    expect(scheduleLabel({ weekdays: [0, 1, 2, 3, 4, 5, 6] })).toBe("Every day");
    expect(scheduleLabel({ weekdays: [0, 2, 4] })).toBe("Mon, Wed, Fri");
  });
  it("pluralises and greets", () => {
    expect(plural(1, "day")).toBe("1 day");
    expect(plural(3, "day")).toBe("3 days");
    expect(greeting(9)).toBe("Good morning");
    expect(greeting(20)).toBe("Good evening");
  });
  it("formats times and handles empty", () => {
    expect(formatTime("")).toBe("");
    expect(formatTime("07:30:00")).toMatch(/7:30/);
  });
});
