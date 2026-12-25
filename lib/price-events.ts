import { ObjectId, type Db } from "mongodb";
import { getDb } from "@/lib/db";
import type { PriceEventDocument, PriceEventView } from "@/lib/types";

export type PriceEventInput = {
  productId: ObjectId;
  userId?: string;
  fromPrice: number;
  toPrice: number;
  currency: string;
  observedAt: Date;
};

/**
 * Record a genuine observed price change (drop or rise) for timelines and
 * notifications. Best-effort: a failure never fails the scan that produced it.
 */
export async function recordPriceEvent(db: Db, input: PriceEventInput): Promise<void> {
  if (
    !Number.isFinite(input.fromPrice) ||
    !Number.isFinite(input.toPrice) ||
    input.fromPrice <= 0 ||
    input.toPrice <= 0 ||
    input.fromPrice === input.toPrice
  ) {
    return;
  }

  const changeAmount = input.toPrice - input.fromPrice;
  const event: PriceEventDocument = {
    productId: input.productId,
    userId: input.userId,
    kind: changeAmount < 0 ? "drop" : "rise",
    fromPrice: input.fromPrice,
    toPrice: input.toPrice,
    changeAmount,
    changePercent: Math.round((changeAmount / input.fromPrice) * 100),
    currency: input.currency,
    observedAt: input.observedAt,
    createdAt: new Date()
  };

  try {
    const collection = db.collection<PriceEventDocument>("price_events");
    if (typeof collection?.insertOne === "function") {
      await collection.insertOne(event);
    }
  } catch {
    // Price events are supplementary history; never break the scan.
  }
}

/** Latest observed price-change events for a product, newest first. */
export async function loadPriceEvents(
  productId: ObjectId,
  limit = 20
): Promise<PriceEventView[]> {
  try {
    const db = await getDb();
    const events = await db
      .collection<PriceEventDocument>("price_events")
      .find({ productId })
      .sort({ observedAt: -1 })
      .limit(limit)
      .toArray();

    return events.map((event) => ({
      id: event._id?.toString() ?? "",
      kind: event.kind,
      fromPrice: event.fromPrice,
      toPrice: event.toPrice,
      changeAmount: event.changeAmount,
      changePercent: event.changePercent,
      currency: event.currency,
      observedAt: event.observedAt.toISOString()
    }));
  } catch {
    return [];
  }
}
