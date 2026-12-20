import { describe, expect, it } from "vitest";
import { toDropItem, type DropCandidate } from "@/lib/recent-drops";
import type { ScanResult } from "@/lib/types";

const candidate: DropCandidate = {
  name: "Nike Pegasus Plus",
  store: "myntra",
  url: "https://www.myntra.com/sports-shoes/nike/-nike-pegasus-plus-road-running-shoes/30061975/buy"
};

function snapshot(overrides: Partial<ScanResult> = {}): ScanResult {
  return {
    title: "Nike Pegasus Plus",
    price: 3547,
    currency: "INR",
    source: "proxy",
    ...overrides
  };
}

describe("toDropItem", () => {
  it("uses a real live MRP above the current price and computes the discount", () => {
    const item = toDropItem(candidate, snapshot({ price: 3547, mrp: 7095, discountPercent: 50 }));

    expect(item).toEqual({
      ...candidate,
      price: 3547,
      mrp: 7095,
      discountPercent: 50,
      drop: "50% off MRP"
    });
  });

  it("computes the percentage from live price and MRP instead of a stale discount field", () => {
    const item = toDropItem(candidate, snapshot({ price: 8000, mrp: 10000, discountPercent: 5 }));

    expect(item?.price).toBe(8000);
    expect(item?.mrp).toBe(10000);
    expect(item?.discountPercent).toBe(20);
    expect(item?.drop).toBe("20% off MRP");
  });

  it("skips products without a real MRP above the live price", () => {
    expect(toDropItem(candidate, snapshot({ mrp: undefined }))).toBeNull();
    expect(toDropItem(candidate, snapshot({ price: 3547, mrp: 3547 }))).toBeNull();
    expect(toDropItem(candidate, snapshot({ price: 3547, mrp: 3000 }))).toBeNull();
  });

  it("skips products whose rounded MRP is not above the rounded price", () => {
    expect(toDropItem(candidate, snapshot({ price: 1999.6, mrp: 1999.9 }))).toBeNull();
  });
});
