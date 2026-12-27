import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { isGuestId } from "@/lib/guest";
import type {
  AlertEmailStatus,
  AlertEventDocument,
  AlertEventKind,
  AlertEventView,
  ProductDocument
} from "@/lib/types";

export type AlertEventInput = {
  productId: ObjectId;
  userId?: string;
  kind?: AlertEventKind;
  target: number;
  baseline?: number;
  dropPercent?: number;
  observedPrice: number;
  currency: string;
  observedAt: Date;
};

/**
 * Create an alert event for a genuine observation. Callers must only invoke
 * this on a real successful observation (`direct`/`proxy` scan) on a genuine
 * crossing / newly-low price — the transition state on the product is the
 * dedupe mechanism, so repeated in-zone scans never create new events.
 * Guests are skipped: they have no cross-device alert surface and no email.
 *
 * Returns `{ recorded: true }` when the event was inserted, was already
 * recorded (duplicate), or is not applicable (guest / no owner). Returns
 * `{ recorded: false }` only when the insert genuinely failed, so the caller
 * can hold the transition state back and retry on the next scan instead of
 * losing the alert permanently.
 */
export async function recordAlertEvent(
  input: AlertEventInput
): Promise<{ recorded: boolean; eventId?: ObjectId }> {
  // Guests have no alert surface (and their products are migrated on sign-in
  // without alert events) — never store events for a guest id.
  if (!input.userId || isGuestId(input.userId)) return { recorded: true };

  const db = await getDb();
  const eventId = new ObjectId();
  const event: AlertEventDocument = {
    _id: eventId,
    productId: input.productId,
    userId: input.userId,
    kind: input.kind || "target",
    target: input.target,
    baseline: input.baseline,
    dropPercent: input.dropPercent,
    observedPrice: input.observedPrice,
    currency: input.currency,
    observedAt: input.observedAt,
    createdAt: new Date()
  };

  try {
    await db.collection<AlertEventDocument>("alert_events").insertOne(event);
    return { recorded: true, eventId };
  } catch (error) {
    // Unique index {productId, target, observedAt} — a duplicate insert for the
    // same scan (e.g. an unlikely concurrent double-fire) is a no-op. Any other
    // failure is logged as a short code only: an alert write must never fail the
    // scan that produced it, and user data is never logged. The caller uses the
    // false return to retry the crossing instead of advancing the reached state.
    const code = (error as { code?: number })?.code;
    if (code === 11000) return { recorded: true };
    console.warn("[alerts] alert event insert failed", code ?? "unknown");
    return { recorded: false };
  }
}

/** Boolean wrapper kept for existing callers/tests. */
export async function createAlertEvent(input: AlertEventInput): Promise<boolean> {
  return (await recordAlertEvent(input)).recorded;
}

/**
 * Best-effort record of the email delivery outcome on an alert event. Never
 * throws into the scan that produced the alert.
 */
export async function updateAlertEmailStatus(
  eventId: ObjectId | undefined,
  status: AlertEmailStatus
): Promise<void> {
  if (!eventId) return;
  try {
    const db = await getDb();
    const set: Record<string, unknown> = { emailStatus: status };
    // `emailedAt` means a delivery was actually attempted, not merely skipped.
    if (status === "sent" || status === "failed") set.emailedAt = new Date();
    await db
      .collection<AlertEventDocument>("alert_events")
      .updateOne({ _id: eventId }, { $set: set });
  } catch (error) {
    console.warn(
      "[alerts] alert email status update failed",
      (error as { code?: number })?.code ?? "unknown"
    );
  }
}

export type AlertFilter = "all" | "unread" | "target" | "auto";

export type AlertPage = {
  alerts: AlertEventView[];
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
};

async function enrichAlertEvents(
  events: AlertEventDocument[],
  db: Awaited<ReturnType<typeof getDb>>
): Promise<AlertEventView[]> {
  if (events.length === 0) return [];

  const productIds = [...new Set(events.map((event) => event.productId))];
  const products = await db
    .collection<ProductDocument>("products")
    .find({ _id: { $in: productIds } })
    .project({ title: 1, storeLabel: 1 })
    .toArray();
  const productMeta = new Map(
    products.map((product) => [product._id?.toString(), { title: product.title, storeLabel: product.storeLabel }])
  );

  return events.map((event) => ({
    id: event._id?.toString() || "",
    productId: event.productId.toString(),
    productTitle: productMeta.get(event.productId.toString())?.title || "Tracked product",
    productStoreLabel: productMeta.get(event.productId.toString())?.storeLabel,
    kind: event.kind || "target",
    target: event.target,
    baseline: event.baseline,
    dropPercent: event.dropPercent,
    observedPrice: event.observedPrice,
    currency: event.currency,
    observedAt: event.observedAt.toISOString(),
    emailStatus: event.emailStatus,
    read: event.readAt != null
  }));
}

/** Latest alert events for a user, newest-first capped to recent history. */
export async function loadAlertEvents(userId: string, limit = 20): Promise<AlertEventView[]> {
  const db = await getDb();
  const events = await db
    .collection<AlertEventDocument>("alert_events")
    .find({ userId })
    .sort({ observedAt: -1 })
    .limit(limit)
    .toArray();

  return enrichAlertEvents(events, db);
}

/**
 * Filtered, paginated alert inbox query. Supports `all | unread | target | auto`
 * so the /alerts inbox can paginate without loading the entire history.
 */
export async function queryAlertEvents(
  userId: string,
  options: { filter?: AlertFilter; page?: number; limit?: number } = {}
): Promise<AlertPage> {
  const db = await getDb();
  const filter: Record<string, unknown> = { userId };
  if (options.filter === "unread") filter.readAt = { $exists: false };
  if (options.filter === "target") {
    filter.$or = [{ kind: { $exists: false } }, { kind: "target" }];
  }
  if (options.filter === "auto") filter.kind = "auto_low";

  const page = Math.max(1, Math.floor(options.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(options.limit ?? 20)));
  const collection = db.collection<AlertEventDocument>("alert_events");
  const [events, total, unreadCount] = await Promise.all([
    collection
      .find(filter)
      .sort({ observedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray(),
    collection.countDocuments(filter),
    countUnreadAlerts(userId)
  ]);

  const alerts = await enrichAlertEvents(events, db);
  return { alerts, total, unreadCount, page, limit };
}

/** Lightweight unread count for nav badges (guests never call this). */
export async function countUnreadAlerts(userId: string): Promise<number> {
  try {
    const db = await getDb();
    return await db
      .collection<AlertEventDocument>("alert_events")
      .countDocuments({ userId, readAt: { $exists: false } });
  } catch {
    return 0;
  }
}

/** Mark one alert read or unread. Returns true when the owned event exists. */
export async function setAlertReadState(
  userId: string,
  id: string,
  read: boolean
): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const db = await getDb();
  const result = read
    ? await db
        .collection<AlertEventDocument>("alert_events")
        .updateOne({ _id: new ObjectId(id), userId }, { $set: { readAt: new Date() } })
    : await db
        .collection<AlertEventDocument>("alert_events")
        .updateOne({ _id: new ObjectId(id), userId }, { $unset: { readAt: "" } });
  return (result.matchedCount ?? 0) > 0;
}

/** Mark one event (or all) as read. Returns the number of events updated. */
export async function markAlertsRead(
  userId: string,
  options: { id?: string; all?: boolean }
): Promise<number> {
  const db = await getDb();
  const filter: Record<string, unknown> = { userId, readAt: { $exists: false } };
  if (!options.all) {
    if (!options.id || !ObjectId.isValid(options.id)) return 0;
    filter._id = new ObjectId(options.id);
  }
  const result = await db
    .collection<AlertEventDocument>("alert_events")
    .updateMany(filter, { $set: { readAt: new Date() } });
  return result.modifiedCount;
}

/** Dismiss (delete) one alert event owned by the user. */
export async function dismissAlert(userId: string, id: string): Promise<boolean> {
  if (!ObjectId.isValid(id)) return false;
  const db = await getDb();
  const result = await db
    .collection<AlertEventDocument>("alert_events")
    .deleteOne({ _id: new ObjectId(id), userId });
  return result.deletedCount > 0;
}

/** Remove every alert event for a product (used when the product is deleted). */
export async function deleteAlertEventsForProduct(productId: ObjectId): Promise<void> {
  const db = await getDb();
  await db.collection<AlertEventDocument>("alert_events").deleteMany({ productId });
}

/**
 * Pure crossing decision used by the scanner. An event is created only when:
 * - the product already existed (a first-time add is not a crossing),
 * - a target exists,
 * - alerts are not explicitly paused (`false`; legacy `undefined` is enabled),
 * - the last genuine observation was above the target (`previouslyReached` false),
 * - this genuine observation is at or below it (`nowReached` true).
 *
 * This transition state is the primary idempotency guard: subsequent scans that
 * stay below the target pass `previouslyReached: true` and never fire again.
 */
export function shouldCreateAlertEvent(input: {
  hasExistingProduct: boolean;
  targetPrice?: number;
  targetAlertEnabled?: boolean;
  previouslyReached?: boolean;
  nowReached?: boolean;
}): boolean {
  return (
    input.hasExistingProduct &&
    input.targetPrice != null &&
    input.targetPrice > 0 &&
    input.targetAlertEnabled !== false &&
    input.nowReached === true &&
    input.previouslyReached !== true
  );
}
