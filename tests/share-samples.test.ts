import { ObjectId } from "mongodb";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { getDbMock } = vi.hoisted(() => ({ getDbMock: vi.fn() }));

vi.mock("@/lib/db", () => ({ getDb: getDbMock }));

import { OBSERVED_SOURCES } from "@/lib/analytics";
import { HISTORY_WINDOW_LIMIT, getLatestSamples } from "@/lib/history";
import { loadSharedSamples } from "@/lib/share";

type Captured = {
  filters: Record<string, unknown>[];
  sorts: Record<string, number>[];
  limits: number[];
};

function setupDb(rows: { price: number }[]): Captured {
  const captured: Captured = { filters: [], sorts: [], limits: [] };
  const collection = {
    find: vi.fn((filter: Record<string, unknown>) => {
      captured.filters.push(filter);
      return {
        sort: vi.fn((sort: Record<string, number>) => {
          captured.sorts.push(sort);
          return {
            limit: vi.fn((limit: number) => {
              captured.limits.push(limit);
              return { toArray: async () => [...rows] };
            })
          };
        })
      };
    })
  };
  getDbMock.mockResolvedValue({ collection: () => collection });
  return captured;
}

beforeEach(() => {
  getDbMock.mockReset();
});

describe("shared history parity", () => {
  it("uses the same observed-source filter, sort and display window as the owner page", async () => {
    const productId = new ObjectId();
    const rows = [{ price: 100 }, { price: 90 }, { price: 95 }];
    const shared = setupDb(rows);
    const sharedResult = await loadSharedSamples(productId);
    const sharedSnapshot = {
      filter: shared.filters[0],
      sort: shared.sorts[0],
      limit: shared.limits[0]
    };

    const owner = setupDb(rows);
    const ownerResult = await getLatestSamples(productId);
    const ownerSnapshot = {
      filter: owner.filters[0],
      sort: owner.sorts[0],
      limit: owner.limits[0]
    };

    expect(sharedSnapshot).toEqual(ownerSnapshot);
    expect(sharedSnapshot.sort).toEqual({ capturedAt: -1 });
    expect(sharedSnapshot.limit).toBe(HISTORY_WINDOW_LIMIT);
    expect((sharedSnapshot.filter as { source: { $in: string[] } }).source.$in).toEqual([
      ...OBSERVED_SOURCES
    ]);
    expect(sharedResult.map((row) => row.price)).toEqual([95, 90, 100]);
    expect(ownerResult.map((row) => row.price)).toEqual([95, 90, 100]);
  });
});
