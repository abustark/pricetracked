const moneyFormatters = new Map<string, Intl.NumberFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function safeCurrency(currency?: string): string {
  const value = (currency || "INR").toUpperCase();
  try {
    new Intl.NumberFormat("en-IN", { style: "currency", currency: value });
    return value;
  } catch {
    return "INR";
  }
}

export function formatMoney(value: number | undefined | null, currency = "INR"): string {
  if (value == null || Number.isNaN(value)) return "—";
  const code = safeCurrency(currency);
  let formatter = moneyFormatters.get(code);
  if (!formatter) {
    formatter = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0
    });
    moneyFormatters.set(code, formatter);
  }
  return formatter.format(value);
}

function getDateFormatter(key: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  let formatter = dateFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-IN", options);
    dateFormatters.set(key, formatter);
  }
  return formatter;
}

export function formatDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return getDateFormatter("datetime", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export function formatDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return getDateFormatter("date", {
    day: "2-digit",
    month: "short",
    year: "numeric"
  }).format(date);
}

export function formatShortDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return getDateFormatter("short", { day: "2-digit", month: "short" }).format(date);
}
