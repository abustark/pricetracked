import { logEvent } from "@/lib/log";
import { getUserEmailPreferences, type EmailAlertPreferences } from "@/lib/preferences";

export type AlertEmailKind = "target" | "auto_low";

export type AlertEmailInput = {
  userId: string;
  kind: AlertEmailKind;
  productId: string;
  productTitle: string;
  productUrl: string;
  storeLabel?: string;
  observedPrice: number;
  currency: string;
  /** Manual target for `target`, or the computed low-price threshold for `auto_low`. */
  target: number;
  /** Normal tracked price, used by the automatic low-price explanation. */
  baseline?: number;
  /** Actual percentage below the baseline at the crossing. */
  dropPercent?: number;
  observedAt: Date;
};

export type EmailDeliveryResult =
  | "sent"
  | "failed"
  | "disabled"
  | "unconfigured"
  | "no_recipient";

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const DEFAULT_FROM = "PriceTracked <onboarding@resend.dev>";

/** True when a Resend API key is configured for this deployment. */
export function isEmailConfigured(): boolean {
  return Boolean((process.env.RESEND_API_KEY || "").trim());
}

/** Production base URL used in email links. */
export function getAppBaseUrl(): string {
  const configured = (process.env.APP_BASE_URL || "").trim();
  if (configured) return configured.replace(/\/+$/, "");

  const vercelProduction = (process.env.VERCEL_PROJECT_PRODUCTION_URL || "").trim();
  if (vercelProduction) return `https://${vercelProduction.replace(/^https?:\/\//, "").replace(/\/+$/, "")}`;

  return "https://pricetracked.vercel.app";
}

/**
 * Build the plain-text and HTML email body. Pure and exported for tests.
 */
export function buildAlertEmail(input: AlertEmailInput): {
  subject: string;
  text: string;
  html: string;
} {
  const title = truncate(input.productTitle || "Tracked product", 90);
  const price = formatMoney(input.observedPrice, input.currency);
  const productLink = `${getAppBaseUrl()}/products/${encodeURIComponent(input.productId)}`;
  const baseline =
    input.baseline != null ? formatMoney(input.baseline, input.currency) : undefined;
  const threshold = formatMoney(input.target, input.currency);
  const dropPercent =
    input.dropPercent ??
    (input.baseline && input.baseline > 0
      ? Math.round(((input.baseline - input.observedPrice) / input.baseline) * 100)
      : undefined);

  let subject: string;
  let reason: string;
  let ruleLine: string;

  if (input.kind === "auto_low") {
    subject = `${title}: ${price} is ${dropPercent ?? 0}% below its normal price`;
    reason = `${price} is ${dropPercent ?? 0}% below the normal tracked price${
      baseline ? ` of ${baseline}` : ""
    }. The automatic low-price threshold is ${threshold}.`;
    ruleLine =
      "The automatic rule fires when a genuine scan lands at or below the Low-price threshold shown above — by default 20% below the normal tracked price, using 5+ genuine observations across 7+ days (or the highest observed genuine price before that). One email is sent per low-price episode, then the alert re-arms after the price recovers.";
  } else {
    subject = `${title} hit your target price at ${price}`;
    reason = `${price} is at or below your target of ${threshold}.`;
    ruleLine =
      "Target alerts fire only on a genuine observed crossing from above your target to at or below it. One email is sent per crossing, then the alert re-arms after the price rises back above the target.";
  }

  const details = [
    `Product: ${title}`,
    input.storeLabel ? `Store: ${input.storeLabel}` : undefined,
    `Observed price: ${price}`,
    input.kind === "auto_low" && baseline ? `Normal tracked price: ${baseline}` : undefined,
    input.kind === "auto_low" ? `Low-price threshold: ${threshold}` : `Your target: ${threshold}`,
    `Observed: ${formatDate(input.observedAt)}`
  ]
    .filter(Boolean)
    .join("\n");

  const text = [
    "PriceTracked price alert",
    "",
    reason,
    "",
    details,
    "",
    `View price history: ${productLink}`,
    `Store page: ${input.productUrl}`,
    "",
    ruleLine,
    "",
    "Manage email alerts in PriceTracked → Settings."
  ].join("\n");

  const html = `
    <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;max-width:560px;margin:0 auto;padding:26px;background:#f7f4ec;color:#16130d;border-radius:18px;">
      <p style="margin:0 0 18px;color:#0b6b5f;font-size:13px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">PriceTracked</p>
      <h1 style="margin:0 0 12px;font-size:24px;line-height:1.25;">${escapeHtml(title)}</h1>
      <p style="margin:0 0 18px;font-size:15px;line-height:1.6;">${escapeHtml(reason)}</p>
      <table role="presentation" style="width:100%;border-collapse:collapse;margin:0 0 20px;font-size:14px;line-height:1.6;">
        <tr><td style="padding:4px 0;color:#5d574a;">Observed price</td><td style="padding:4px 0;text-align:right;font-weight:700;">${escapeHtml(price)}</td></tr>
        ${
          input.kind === "auto_low" && baseline
            ? `<tr><td style="padding:4px 0;color:#5d574a;">Normal tracked price</td><td style="padding:4px 0;text-align:right;font-weight:700;">${escapeHtml(baseline)}</td></tr>`
            : ""
        }
        <tr><td style="padding:4px 0;color:#5d574a;">${input.kind === "auto_low" ? "Low-price threshold" : "Your target"}</td><td style="padding:4px 0;text-align:right;font-weight:700;">${escapeHtml(threshold)}</td></tr>
        ${input.storeLabel ? `<tr><td style="padding:4px 0;color:#5d574a;">Store</td><td style="padding:4px 0;text-align:right;">${escapeHtml(input.storeLabel)}</td></tr>` : ""}
        <tr><td style="padding:4px 0;color:#5d574a;">Observed</td><td style="padding:4px 0;text-align:right;">${escapeHtml(formatDate(input.observedAt))}</td></tr>
      </table>
      <p style="margin:0 0 18px;">
        <a href="${escapeHtml(productLink)}" style="display:inline-block;padding:11px 18px;border-radius:10px;background:#0b6b5f;color:#ffffff;text-decoration:none;font-weight:700;">View price history</a>
      </p>
      <p style="margin:0;color:#5d574a;font-size:12px;line-height:1.55;">${escapeHtml(ruleLine)}</p>
      <p style="margin:14px 0 0;color:#5d574a;font-size:12px;line-height:1.55;">Manage email alerts in <a href="${escapeHtml(getAppBaseUrl())}/settings" style="color:#07544a;">Settings</a>.</p>
    </div>
  `.trim();

  return { subject, text, html };
}

/**
 * Best-effort email delivery. A failure is logged as a short status code only
 * (never an address) and never throws into the scan that produced the alert.
 */
export async function sendAlertEmail(input: AlertEmailInput): Promise<EmailDeliveryResult> {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  if (!apiKey) return "unconfigured";

  let preferences: EmailAlertPreferences | undefined;
  try {
    preferences = await getUserEmailPreferences(input.userId);
  } catch {
    // A preference read failure must not block an explicitly configured owner
    // address; without one, delivery is skipped below.
    preferences = undefined;
  }

  if (preferences?.emailAlertsEnabled === false) return "disabled";

  const recipient = (process.env.ALERT_EMAIL_TO || "").trim() || preferences?.email?.trim();
  if (!recipient) return "no_recipient";

  const from = (process.env.ALERT_EMAIL_FROM || "").trim() || DEFAULT_FROM;
  const { subject, text, html } = buildAlertEmail(input);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10_000);

  try {
    const response = await fetch(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ from, to: [recipient], subject, text, html }),
      signal: controller.signal
    });

    if (!response.ok) {
      logEvent("alert_email", { kind: input.kind, result: "failed", status: response.status }, "warn");
      return "failed";
    }

    logEvent("alert_email", { kind: input.kind, result: "sent" });
    return "sent";
  } catch {
    logEvent("alert_email", { kind: input.kind, result: "failed" }, "warn");
    return "failed";
  } finally {
    clearTimeout(timeout);
  }
}

function truncate(value: string, length: number): string {
  const clean = value.replace(/\s+/g, " ").trim();
  return clean.length <= length ? clean : `${clean.slice(0, length - 1).trimEnd()}…`;
}

function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 0
    }).format(value);
  } catch {
    return `${currency || "INR"} ${Math.round(value)}`;
  }
}

function formatDate(value: Date): string {
  try {
    return new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata"
    }).format(value);
  } catch {
    return value.toISOString();
  }
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
