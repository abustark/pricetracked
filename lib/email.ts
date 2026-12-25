import { createUnsubscribeToken } from "@/lib/email-tokens";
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
  /** Product image from the store page; shown only when it is a safe http(s) URL. */
  imageUrl?: string;
  observedPrice: number;
  currency: string;
  /** Manual target for `target`, or the computed low-price threshold for `auto_low`. */
  target: number;
  /** Normal tracked price, used by the automatic low-price explanation. */
  baseline?: number;
  /** Actual percentage below the baseline at the crossing. */
  dropPercent?: number;
  /** Retailer-stated MRP from the genuine scan; shown as reference only. */
  mrp?: number;
  /** Highest genuine observed price for this product, including this scan. */
  highestPrice?: number;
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
  const baseUrl = getAppBaseUrl();
  const productLink = `${baseUrl}/products/${encodeURIComponent(input.productId)}`;
  const storeLink = safeHttpUrl(input.productUrl);
  const imageUrl = safeHttpUrl(input.imageUrl);
  const settingsLink = `${baseUrl}/settings`;
  const storeLabel = input.storeLabel || truncate(hostLabel(storeLink) || "Store", 40);
  const baseline =
    input.baseline != null ? formatMoney(input.baseline, input.currency) : undefined;
  const threshold = formatMoney(input.target, input.currency);
  const dropPercent =
    input.dropPercent ??
    (input.baseline && input.baseline > 0
      ? Math.round(((input.baseline - input.observedPrice) / input.baseline) * 100)
      : undefined);
  const highestPriceValue =
    input.highestPrice ??
    (input.baseline != null ? Math.max(input.baseline, input.observedPrice) : undefined);
  const highestPrice =
    highestPriceValue != null ? formatMoney(highestPriceValue, input.currency) : undefined;
  const mrpValue =
    input.mrp != null && Number.isFinite(input.mrp) && input.mrp > input.observedPrice
      ? input.mrp
      : undefined;
  const mrp = mrpValue != null ? formatMoney(mrpValue, input.currency) : undefined;
  const observedWhen = `${formatDate(input.observedAt)} IST`;
  const unsubscribeToken = createUnsubscribeToken(input.userId);
  const unsubscribeUrl = unsubscribeToken
    ? `${baseUrl}/api/email/unsubscribe?uid=${encodeURIComponent(input.userId)}&token=${encodeURIComponent(unsubscribeToken)}`
    : undefined;

  let subject: string;
  let reason: string;
  let ruleLine: string;
  let kicker: string;
  let priceLabel: string;

  if (input.kind === "auto_low") {
    subject = `${title}: ${price} is ${dropPercent ?? 0}% below its normal price`;
    reason = `${price} is ${dropPercent ?? 0}% below the normal tracked price${
      baseline ? ` of ${baseline}` : ""
    }. The automatic low-price threshold is ${threshold}.`;
    ruleLine =
      "The automatic rule fires when a genuine scan lands at or below the Low-price threshold shown above — by default 20% below the normal tracked price, using 5+ genuine observations across 7+ days (or the highest observed genuine price before that). One email is sent per low-price episode, then the alert re-arms after the price recovers.";
    kicker = "Low-price alert";
    priceLabel = "Alerted low price";
  } else {
    subject = `${title} hit your target price at ${price}`;
    reason = `${price} is at or below your target of ${threshold}.`;
    ruleLine =
      "Target alerts fire only on a genuine observed crossing from above your target to at or below it. One email is sent per crossing, then the alert re-arms after the price rises back above the target.";
    kicker = "Target price reached";
    priceLabel = "Alerted price";
  }

  const details = [
    `Product: ${title}`,
    `Store: ${storeLabel}${storeLink ? ` — ${storeLink}` : ""}`,
    `Observed price: ${price}`,
    highestPrice ? `Highest tracked price: ${highestPrice}` : undefined,
    mrp ? `Retailer-stated MRP: ${mrp} (reference only, not a real-drop claim)` : undefined,
    input.kind === "auto_low" && baseline ? `Normal tracked price: ${baseline}` : undefined,
    input.kind === "auto_low" ? `Low-price threshold: ${threshold}` : `Your target: ${threshold}`,
    `Observed: ${observedWhen}`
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
    `Store page: ${storeLink ?? input.productUrl}`,
    "",
    ruleLine,
    "",
    "Manage email alerts in PriceTracked → Settings.",
    unsubscribeUrl
      ? `Unsubscribe from email alerts: ${unsubscribeUrl}`
      : undefined
  ]
    .filter(Boolean)
    .join("\n");

  const imageCell = imageUrl
    ? `<td width="112" valign="top" style="width:112px;padding:0 18px 0 0;">
          <img src="${escapeHtml(imageUrl)}" width="112" height="112" alt="${escapeHtml(title)}" style="display:block;width:112px;height:112px;object-fit:contain;border:1px solid #e6dfcf;border-radius:12px;background:#ffffff;" />
        </td>`
    : "";

  const currentPriceCell = `<td width="50%" valign="top" style="width:50%;padding:14px 16px;">
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#07544a;margin:0 0 6px;">${escapeHtml(priceLabel)}</div>
        <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:26px;line-height:1.15;font-weight:800;color:#07544a;font-variant-numeric:tabular-nums;">${escapeHtml(price)}</div>
      </td>`;

  const comparisonCells = highestPrice
    ? `<td width="50%" valign="top" style="width:50%;padding:14px 16px;border-right:1px solid #e6dfcf;">
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#5d574a;margin:0 0 6px;">Highest price</div>
            <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:22px;line-height:1.2;font-weight:800;color:#16130d;font-variant-numeric:tabular-nums;text-decoration:line-through;text-decoration-color:#cfc5ae;">${escapeHtml(highestPrice)}</div>
          </td>${currentPriceCell}`
    : `<td colspan="2" valign="top" style="padding:14px 16px;">${currentPriceCell.replace(/^<td[^>]*>|<\/td>$/g, "")}</td>`;

  const detailRows = [
    storeLink
      ? `<tr>
          <td style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;color:#5d574a;">Store</td>
          <td align="right" style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;font-weight:700;color:#16130d;"><a href="${escapeHtml(storeLink)}" style="color:#0b6b5f;text-decoration:underline;">${escapeHtml(storeLabel)}</a></td>
        </tr>`
      : `<tr>
          <td style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;color:#5d574a;">Store</td>
          <td align="right" style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;font-weight:700;color:#16130d;">${escapeHtml(storeLabel)}</td>
        </tr>`,
    input.kind === "auto_low" && baseline
      ? `<tr>
          <td style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;color:#5d574a;">Normal tracked price</td>
          <td align="right" style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;font-weight:700;color:#16130d;">${escapeHtml(baseline)}</td>
        </tr>`
      : "",
    mrp
      ? `<tr>
          <td style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;color:#5d574a;">Retailer-stated MRP</td>
          <td align="right" style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;font-weight:700;color:#16130d;">${escapeHtml(mrp)} <span style="font-weight:600;color:#5d574a;">(reference)</span></td>
        </tr>`
      : "",
    `<tr>
      <td style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;color:#5d574a;">${
        input.kind === "auto_low" ? "Low-price threshold" : "Your target"
      }</td>
      <td align="right" style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;font-weight:700;color:#16130d;">${escapeHtml(threshold)}</td>
    </tr>`,
    `<tr>
      <td style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;color:#5d574a;">Observed</td>
      <td align="right" style="padding:11px 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;font-weight:700;color:#16130d;">${escapeHtml(observedWhen)}</td>
    </tr>`
  ].join("");

  const storeButton = storeLink
    ? `<td style="padding:0 0 0 10px;">
        <a href="${escapeHtml(storeLink)}" style="display:inline-block;padding:12px 18px;border:1px solid #cfc5ae;border-radius:10px;background:#fffdf7;color:#16130d;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;font-weight:700;text-decoration:none;">Open on ${escapeHtml(storeLabel)}</a>
      </td>`
    : "";

  const html = `
    <div style="margin:0;padding:24px 12px;background:#f4f0e4;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:600px;margin:0 auto;border-collapse:separate;border-spacing:0;background:#fffdf7;border:1px solid #e6dfcf;border-radius:20px;">
        <tr>
          <td style="padding:24px 28px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
              <tr>
                <td align="left" style="font-family:Georgia,'Times New Roman',serif;font-size:20px;font-weight:700;color:#07544a;letter-spacing:-0.01em;">PriceTracked</td>
                <td align="right">
                  <span style="display:inline-block;padding:5px 11px;border:1px solid #dcf0ea;border-radius:999px;background:#ecf6f2;color:#07544a;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;">${escapeHtml(kicker)}</span>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 28px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
              <tr>
                ${imageCell}
                <td valign="top" style="vertical-align:top;">
                  <a href="${escapeHtml(productLink)}" style="color:#16130d;text-decoration:none;font-family:Georgia,'Times New Roman',serif;font-size:21px;line-height:1.25;font-weight:700;">${escapeHtml(title)}</a>
                  <div style="margin:9px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;line-height:1.4;color:#5d574a;">${
                    storeLink
                      ? `<a href="${escapeHtml(storeLink)}" style="color:#0b6b5f;font-weight:700;text-decoration:underline;">${escapeHtml(storeLabel)}</a>`
                      : escapeHtml(storeLabel)
                  }</div>
                </td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 28px 0;">
            <div style="padding:20px 22px;border:1px solid #dcf0ea;border-radius:16px;background:#ecf6f2;">
              <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.09em;text-transform:uppercase;color:#07544a;margin:0 0 6px;">${escapeHtml(priceLabel)}</div>
              <div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:38px;line-height:1.05;font-weight:800;color:#07544a;letter-spacing:-0.02em;font-variant-numeric:tabular-nums;">${escapeHtml(price)}</div>
              <div style="margin:10px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:14px;line-height:1.55;color:#16130d;">${escapeHtml(reason)}</div>
            </div>
          </td>
        </tr>
        <tr>
          <td style="padding:16px 28px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:separate;border-spacing:0;background:#f7f4ec;border:1px solid #e6dfcf;border-radius:14px;">
              <tr>
                ${comparisonCells}
              </tr>
              <tr>
                <td colspan="2" style="padding:10px 16px;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:12px;color:#5d574a;">Noticed on <strong style="color:#16130d;">${escapeHtml(observedWhen)}</strong></td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:14px 28px 0;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;border-collapse:collapse;">
              ${detailRows}
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:22px 28px 0;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">
              <tr>
                <td>
                  <a href="${escapeHtml(productLink)}" style="display:inline-block;padding:12px 20px;border-radius:10px;background:#0b6b5f;color:#ffffff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:13px;font-weight:700;text-decoration:none;">View price history</a>
                </td>
                ${storeButton}
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td style="padding:20px 28px 24px;">
            <div style="padding:14px 0 0;border-top:1px solid #e6dfcf;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:11px;line-height:1.6;color:#5d574a;">${escapeHtml(ruleLine)}</div>
            <div style="margin:10px 0 0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;font-size:11px;line-height:1.6;color:#5d574a;">Manage email alerts in <a href="${escapeHtml(settingsLink)}" style="color:#07544a;font-weight:700;text-decoration:underline;">Settings</a>. Alerts use genuine observed scans only.${
              unsubscribeUrl
                ? ` <a href="${escapeHtml(unsubscribeUrl)}" style="color:#07544a;font-weight:700;text-decoration:underline;">Unsubscribe from email alerts</a>.`
                : ""
            }</div>
          </td>
        </tr>
      </table>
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

/** Accept only absolute http(s) URLs; protocol-relative values are upgraded. */
function safeHttpUrl(value: string | undefined): string | undefined {
  const raw = (value || "").trim();
  if (!raw) return undefined;
  const normalized = raw.startsWith("//") ? `https:${raw}` : raw;
  try {
    const parsed = new URL(normalized);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function hostLabel(url: string | undefined): string | undefined {
  if (!url) return undefined;
  try {
    return new URL(url).hostname.replace(/^www\./i, "") || undefined;
  } catch {
    return undefined;
  }
}
