// Pure helpers used across the UI.
import { describe, expect, test } from "vitest";
import { addDays, dueNote, formatBytes, plural } from "../lib/format.js";
import { toQuery } from "../lib/api.js";

describe("format helpers", () => {
  test("dueNote describes the target date", () => {
    expect(dueNote(3)).toBe("3 days left");
    expect(dueNote(1)).toBe("1 day left");
    expect(dueNote(0)).toBe("due today");
    expect(dueNote(-2)).toBe("overdue by 2 days");
    expect(dueNote(null)).toBe("done");
  });

  test("addDays crosses month ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
  });

  test("plural and formatBytes", () => {
    expect(plural(1, "photo")).toBe("1 photo");
    expect(plural(2, "photo")).toBe("2 photos");
    expect(formatBytes(2 * 1024 * 1024)).toBe("2.0 MB");
  });
});

describe("toQuery", () => {
  test("leaves out empty filters and 'all'", () => {
    expect(toQuery({ q: "", status: "all", overdue: false, mine: true, page: 2 })).toBe("?mine=true&page=2");
    expect(toQuery({ status: "all" })).toBe("");
  });
});
