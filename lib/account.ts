import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import type {
  AlertEventDocument,
  CompareLinkDocument,
  PriceEventDocument,
  PriceSampleDocument,
  ProductDocument
} from "@/lib/types";
import { getUserEmailPreferences } from "@/lib/preferences";

export type AccountExport = {
  exportedAt: string;
  account: { signedIn: true };
  preferences: Awaited<ReturnType<typeof getUserEmailPreferences>>;
  products: Array<Record<string, unknown>>;
  samples: Array<Record<string, unknown>>;
  alerts: Array<Record<string, unknown>>;
  compareLinks: Array<Record<string, unknown>>;
};

/** Complete machine-readable export of a signed-in account's stored data. */
export async function exportAccountData(userId: string): Promise<AccountExport> {
  const db = await getDb();
  const products = await db.collection<ProductDocument>("products").find({ userId }).toArray();
  const productIds = products.map((product) => product._id).filter((id): id is ObjectId => Boolean(id));

  const [samples, alerts, compareLinks, preferences] = await Promise.all([
    productIds.length > 0
      ? db
          .collection<PriceSampleDocument>("price_samples")
          .find({ productId: { $in: productIds } })
          .sort({ capturedAt: 1 })
          .toArray()
      : Promise.resolve([]),
    db.collection<AlertEventDocument>("alert_events").find({ userId }).sort({ observedAt: -1 }).toArray(),
    db.collection<CompareLinkDocument>("compare_links").find({ userId }).toArray(),
    getUserEmailPreferences(userId)
  ]);

  return {
    exportedAt: new Date().toISOString(),
    account: { signedIn: true },
    preferences,
    products: products.map(serializeDocument),
    samples: samples.map(serializeDocument),
    alerts: alerts.map(serializeDocument),
    compareLinks: compareLinks.map(serializeDocument)
  };
}

/**
 * Permanently removes all account-owned data: products, observed samples,
 * price events, alerts, compare links, push subscriptions and preferences.
 * The JWT session itself is stateless; the caller signs the user out too.
 */
export async function deleteAccountData(userId: string): Promise<void> {
  const db = await getDb();
  const products = await db
    .collection<ProductDocument>("products")
    .find({ userId })
    .project({ _id: 1 })
    .toArray();
  const productIds = products.map((product) => product._id).filter((id): id is ObjectId => Boolean(id));

  if (productIds.length > 0) {
    await Promise.all([
      db.collection<PriceSampleDocument>("price_samples").deleteMany({ productId: { $in: productIds } }),
      db.collection<PriceEventDocument>("price_events").deleteMany({ productId: { $in: productIds } })
    ]);
  }

  await Promise.all([
    db.collection<AlertEventDocument>("alert_events").deleteMany({ userId }),
    db.collection<CompareLinkDocument>("compare_links").deleteMany({ userId }),
    db.collection("push_subscriptions").deleteMany({ userId }),
    db.collection("user_preferences").deleteMany({ userId }),
    db.collection<ProductDocument>("products").deleteMany({ userId })
  ]);
}

function serializeDocument(document: Record<string, unknown>): Record<string, unknown> {
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(document)) {
    if (value instanceof ObjectId) output[key] = value.toString();
    else if (value instanceof Date) output[key] = value.toISOString();
    else if (Array.isArray(value)) output[key] = value.map((item) => (item instanceof ObjectId ? item.toString() : item));
    else output[key] = value;
  }
  return output;
}
