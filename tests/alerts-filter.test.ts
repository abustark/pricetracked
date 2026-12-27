import { beforeEach, describe, expect, it, vi } from "vitest";

const { getDbMock } = vi.hoisted(() => ({ getDbMock: vi.fn() }));

vi.mock("@/lib/db", () => ({ getDb: getDbMock }));

import { queryAlertEvents } from "@/lib/alerts";

type Captured = {
  findFilters: Record<string, unknown>[];
  countFilters: Record<string, unknown>[];
  skipValues: number[];
  limitValues: number[];
};

function setupDb(): Captured {
  const captured: Captured = { findFilters: [], countFilters: [], skipValues: [], limitValues: [] };
  const collection = {
    find: vi.fn((filter: Record<string, unknown>) => {
      captured.findFilters.push(filter);
      return {
        sort: () => ({
          skip: (value: number) => {
            captured.skipValues.push(value);
            return {
              limit: (limit: number) => {
                captured.limitValues.push(limit);
                return { toArray: async () => [] };
              }
            };
          }
        })
      };
    }),
    countDocuments: vi.fn(async (filter: Record<string, unknown>) => {
      captured.countFilters.push(filter);
      return 0;
    })
  };
  getDbMock.mockResolvedValue({ collection: () => collection });
  return captured;
}

beforeEach(() => {
  getDbMock.mockReset();
});

describe("queryAlertEvents filters", () => {
  it("queries all alerts for the user with no extra filter", async () => {
    const captured = setupDb();
    const page = await queryAlertEvents("user-1", { filter: "all" });
    expect(captured.findFilters[0]).toEqual({ userId: "user-1" });
    expect(page.page).toBe(1);
    expect(page.limit).toBe(20);
  });

  it("filters unread with readAt missing", async () => {
    const captured = setupDb();
    await queryAlertEvents("user-1", { filter: "unread" });
    expect(captured.findFilters[0]).toEqual({ userId: "user-1", readAt: { $exists: false } });
  });

  it("filters target alerts including legacy events without kind", async () => {
    const captured = setupDb();
    await queryAlertEvents("user-1", { filter: "target" });
    expect(captured.findFilters[0]).toEqual({
      userId: "user-1",
      $or: [{ kind: { $exists: false } }, { kind: "target" }]
    });
  });

  it("filters auto-low alerts by kind", async () => {
    const captured = setupDb();
    await queryAlertEvents("user-1", { filter: "auto" });
    expect(captured.findFilters[0]).toEqual({ userId: "user-1", kind: "auto_low" });
  });

  it("clamps pagination and computes skip from the page", async () => {
    const captured = setupDb();
    const page = await queryAlertEvents("user-1", { filter: "all", page: 3, limit: 500 });
    expect(page.limit).toBe(100);
    expect(captured.skipValues[0]).toBe(200);
    expect(captured.limitValues[0]).toBe(100);
  });
});
