import type { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { logEvent } from "@/lib/log";

/**
 * Per-account email-alert preferences. Guests never get a record: they have no
 * account email and no cross-device alert surface.
 */
export type UserPreferencesDocument = {
  _id?: ObjectId;
  userId: string;
  email?: string;
  /** Defaults to true for a newly created record; users can turn it off. */
  emailAlertsEnabled: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type EmailAlertPreferences = {
  email?: string;
  emailAlertsEnabled: boolean;
};

/** Read preferences, defaulting to email alerts enabled when no record exists. */
export async function getUserEmailPreferences(userId: string): Promise<EmailAlertPreferences> {
  const db = await getDb();
  const stored = await db
    .collection<UserPreferencesDocument>("user_preferences")
    .findOne({ userId });

  return {
    email: stored?.email,
    emailAlertsEnabled: stored?.emailAlertsEnabled !== false
  };
}

/**
 * Upsert the account email and/or the email-alert toggle. Email is only
 * written when supplied, so toggling alerts never clears the stored address.
 */
export async function saveUserEmailPreferences(
  userId: string,
  input: { email?: string; emailAlertsEnabled?: boolean }
): Promise<EmailAlertPreferences> {
  const db = await getDb();
  const now = new Date();
  const email = (input.email || "").trim();

  const set: Record<string, unknown> = { updatedAt: now };
  if (email) set.email = email;

  const setOnInsert: Record<string, unknown> = { userId, createdAt: now };
  if (typeof input.emailAlertsEnabled === "boolean") {
    set.emailAlertsEnabled = input.emailAlertsEnabled;
  } else {
    setOnInsert.emailAlertsEnabled = true;
  }

  const stored = await db.collection<UserPreferencesDocument>("user_preferences").findOneAndUpdate(
    { userId },
    { $set: set, $setOnInsert: setOnInsert },
    { upsert: true, returnDocument: "after" }
  );

  return {
    email: stored?.email || email || undefined,
    emailAlertsEnabled: stored?.emailAlertsEnabled !== false
  };
}

/**
 * Best-effort email capture for a signed-in account. Failures are logged as a
 * short code and never fail the request that triggered the sync.
 */
export async function ensureUserEmail(userId: string, email?: string | null): Promise<void> {
  const trimmed = (email || "").trim();
  if (!trimmed) return;

  try {
    await saveUserEmailPreferences(userId, { email: trimmed });
  } catch (error) {
    logEvent(
      "user_email_sync_failed",
      { reason: (error as { code?: number })?.code ?? "unknown" },
      "warn"
    );
  }
}
