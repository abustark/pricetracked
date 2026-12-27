import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import { OBSERVED_SOURCES } from "@/lib/analytics";
import { getDb } from "@/lib/db";
import { HISTORY_WINDOW_LIMIT } from "@/lib/history";
import type { PriceSampleDocument, ProductDocument } from "@/lib/types";

/**
 * Opt-in public read-only share links.
 *
 * A product has no share token unless its owner explicitly creates one. The
 * token is a random URL-safe value stored on the product document; the public
 * page resolves only by token and never exposes the owner, alerts, targets or
 * edit controls. Revoking simply removes the token so old links 404.
 */

const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

export function generateShareToken(): string {
  return randomBytes(18).toString("base64url");
}

export async function createShareToken(
  productId: ObjectId,
  userId: string,
  options: { rotate?: boolean } = {}
): Promise<string | null> {
  const db = await getDb();
  const products = db.collection<ProductDocument>("products");
  const product = await products.findOne({ _id: productId, userId });
  if (!product) return null;
  if (!options.rotate && product.shareToken && SHARE_TOKEN_PATTERN.test(product.shareToken)) {
    return product.shareToken;
  }

  const token = generateShareToken();
  const result = await products.updateOne(
    { _id: productId, userId },
    { $set: { shareToken: token, updatedAt: new Date() } }
  );
  return result.matchedCount > 0 ? token : null;
}

export async function revokeShareToken(productId: ObjectId, userId: string): Promise<boolean> {
  const db = await getDb();
  const products = db.collection<ProductDocument>("products");
  const result = await products.updateOne(
    { _id: productId, userId },
    { $unset: { shareToken: "" }, $set: { updatedAt: new Date() } }
  );
  return result.matchedCount > 0;
}

/** Public read-only lookup by share token. Never returns owner fields to callers. */
export async function loadSharedProduct(token: string): Promise<ProductDocument | null> {
  if (!SHARE_TOKEN_PATTERN.test(token)) return null;
  const db = await getDb();
  return db.collection<ProductDocument>("products").findOne({ shareToken: token });
}

/**
 * Shared history uses the exact same display window as the owner product page
 * so public stats/chart numbers always match the owner view.
 */
export async function loadSharedSamples(
  productId: ObjectId,
  limit = HISTORY_WINDOW_LIMIT
): Promise<PriceSampleDocument[]> {
  const db = await getDb();
  const samples = await db
    .collection<PriceSampleDocument>("price_samples")
    .find({ productId, source: { $in: [...OBSERVED_SOURCES] } })
    .sort({ capturedAt: -1 })
    .limit(limit)
    .toArray();
  return samples.reverse();
}
