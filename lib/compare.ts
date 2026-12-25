import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { sanitizeErrorMessage } from "@/lib/errors";
import { fetchProductSnapshot } from "@/lib/scanner";
import {
  assertAllowedProductUrl,
  canonicalizeStoreUrl,
  getStoreLabel,
  resolveSupportedProductUrl
} from "@/lib/stores";
import type { CompareLinkDocument, CompareLinkView, ProductDocument } from "@/lib/types";

export const MAX_COMPARE_LINKS_PER_PRODUCT = 6;
const CRON_COMPARE_REFRESH_LIMIT = 4;

/**
 * Manual cross-store compare links.
 *
 * The owner pastes another store's link for the same product onto a tracked
 * product; it is stored separately from the tracked product and scanned with
 * the same genuine-observation scanner (direct/proxy). No automatic identity
 * matching is attempted — each link is an explicit manual choice.
 */

function toView(link: CompareLinkDocument): CompareLinkView {
  return {
    id: link._id?.toString() ?? "",
    url: link.url,
    store: link.store,
    storeLabel: getStoreLabel(link.store, link.url, link.storeLabel),
    title: link.title,
    imageUrl: link.imageUrl,
    price: link.price,
    currency: link.currency,
    mrp: link.mrp,
    lastCheckedAt: link.lastCheckedAt?.toISOString(),
    lastError: link.lastError
  };
}

export async function loadCompareLinks(productId: ObjectId, userId: string): Promise<CompareLinkView[]> {
  try {
    const db = await getDb();
    const links = await db
      .collection<CompareLinkDocument>("compare_links")
      .find({ productId, userId })
      .sort({ createdAt: 1 })
      .toArray();
    return links.map(toView);
  } catch {
    return [];
  }
}

export async function addCompareLink(input: {
  productId: ObjectId;
  userId: string;
  inputUrl: string;
}): Promise<CompareLinkView> {
  const resolvedUrl = await resolveSupportedProductUrl(input.inputUrl);
  const { store, normalizedUrl } = assertAllowedProductUrl(resolvedUrl);
  const canonicalUrl = canonicalizeStoreUrl(normalizedUrl, store);

  const db = await getDb();
  const product = await db
    .collection<ProductDocument>("products")
    .findOne({ _id: input.productId, userId: input.userId });
  if (!product) {
    throw new Error("Product not found.");
  }
  if (product.normalizedUrl === canonicalUrl) {
    throw new Error("That is the same link as the tracked product.");
  }

  const collection = db.collection<CompareLinkDocument>("compare_links");
  const existing = await collection.findOne({
    productId: input.productId,
    userId: input.userId,
    normalizedUrl: canonicalUrl
  });
  if (existing) {
    return toView(existing);
  }

  const count = await collection.countDocuments({
    productId: input.productId,
    userId: input.userId
  });
  if (count >= MAX_COMPARE_LINKS_PER_PRODUCT) {
    throw new Error(`You can compare up to ${MAX_COMPARE_LINKS_PER_PRODUCT} links per product.`);
  }

  const now = new Date();
  let title: string | undefined;
  let imageUrl: string | undefined;
  let price: number | undefined;
  let currency: string | undefined = product.currency || "INR";
  let mrp: number | undefined;
  let available: boolean | undefined;
  let lastError: string | undefined;

  try {
    const snapshot = await fetchProductSnapshot(canonicalUrl);
    title = snapshot.title;
    imageUrl = snapshot.imageUrl;
    price = snapshot.price;
    currency = snapshot.currency;
    mrp = snapshot.mrp;
    available = snapshot.inStock;
  } catch (error) {
    lastError = sanitizeErrorMessage(error, "Could not read this store page yet.");
  }

  const document: CompareLinkDocument = {
    productId: input.productId,
    userId: input.userId,
    url: canonicalUrl,
    normalizedUrl: canonicalUrl,
    store,
    storeLabel: getStoreLabel(store, canonicalUrl),
    title,
    imageUrl,
    price,
    currency,
    mrp,
    available,
    lastCheckedAt: now,
    lastError,
    createdAt: now,
    updatedAt: now
  };
  const result = await collection.insertOne(document);
  return toView({ ...document, _id: result.insertedId });
}

export async function removeCompareLink(input: {
  productId: ObjectId;
  userId: string;
  compareId: string;
}): Promise<boolean> {
  if (!ObjectId.isValid(input.compareId)) return false;
  const db = await getDb();
  const result = await db.collection<CompareLinkDocument>("compare_links").deleteOne({
    _id: new ObjectId(input.compareId),
    productId: input.productId,
    userId: input.userId
  });
  return result.deletedCount > 0;
}

export async function removeCompareLinksForProduct(productId: ObjectId): Promise<void> {
  try {
    const db = await getDb();
    await db.collection("compare_links").deleteMany({ productId });
  } catch {
    // Best-effort cleanup when a tracked product is deleted.
  }
}

async function refreshOne(link: CompareLinkDocument): Promise<CompareLinkDocument | null> {
  if (!link._id) return null;
  const db = await getDb();
  const now = new Date();
  const set: Partial<CompareLinkDocument> = { lastCheckedAt: now, updatedAt: now };
  const unset: Record<string, ""> = {};

  try {
    const snapshot = await fetchProductSnapshot(link.normalizedUrl);
    set.title = snapshot.title;
    set.imageUrl = snapshot.imageUrl;
    set.price = snapshot.price;
    set.currency = snapshot.currency;
    set.mrp = snapshot.mrp;
    set.available = snapshot.inStock;
    unset.lastError = "";
  } catch (error) {
    set.lastError = sanitizeErrorMessage(error, "Could not read this store page yet.");
  }

  const update: { $set: Partial<CompareLinkDocument>; $unset?: Record<string, ""> } = { $set: set };
  if (Object.keys(unset).length > 0) update.$unset = unset;
  await db.collection<CompareLinkDocument>("compare_links").updateOne({ _id: link._id }, update);
  return { ...link, ...set, lastError: unset.lastError ? undefined : set.lastError };
}

/** Refresh every stored compare link for one tracked product (capped). */
export async function refreshCompareLinksForProduct(
  productId: ObjectId,
  userId: string
): Promise<CompareLinkView[]> {
  const db = await getDb();
  const links = await db
    .collection<CompareLinkDocument>("compare_links")
    .find({ productId, userId })
    .sort({ lastCheckedAt: 1 })
    .limit(MAX_COMPARE_LINKS_PER_PRODUCT)
    .toArray();

  const refreshed: CompareLinkDocument[] = [];
  for (const link of links) {
    try {
      const updated = await refreshOne(link);
      refreshed.push(updated ?? link);
    } catch {
      refreshed.push(link);
    }
  }
  return refreshed.map(toView);
}

/** Cron helper: refresh the least-recently-checked compare links within a small cap. */
export async function refreshDueCompareLinks(): Promise<{ checked: number; ok: number; failed: number }> {
  let checked = 0;
  let ok = 0;
  let failed = 0;
  try {
    const db = await getDb();
    const links = await db
      .collection<CompareLinkDocument>("compare_links")
      .find({})
      .sort({ lastCheckedAt: 1 })
      .limit(CRON_COMPARE_REFRESH_LIMIT)
      .toArray();

    for (const link of links) {
      checked += 1;
      try {
        const updated = await refreshOne(link);
        if (updated?.lastError) failed += 1;
        else ok += 1;
      } catch {
        failed += 1;
      }
    }
  } catch {
    // Compare-link refresh is supplementary and must never fail the cron scan.
  }
  return { checked, ok, failed };
}
