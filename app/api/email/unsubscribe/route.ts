import { NextResponse } from "next/server";
import { verifyUnsubscribeToken } from "@/lib/email-tokens";
import { saveUserEmailPreferences } from "@/lib/preferences";

export const dynamic = "force-dynamic";

function page(message: string, status: number) {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>PriceTracked email alerts</title>
  <style>
    body { margin: 0; padding: 48px 18px; background: #f7f4ec; color: #1b1a17; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; }
    main { max-width: 480px; margin: 0 auto; padding: 28px; border: 1px solid #e6dfcf; border-radius: 18px; background: #fffdf7; }
    h1 { margin: 0 0 10px; font-size: 21px; color: #07544a; }
    p { margin: 0 0 16px; line-height: 1.6; color: #5d574a; font-size: 14px; }
    a { display: inline-block; padding: 11px 16px; border-radius: 10px; background: #0b6b5f; color: #fff; font-weight: 700; font-size: 13px; text-decoration: none; }
  </style>
</head>
<body>
  <main>
    <h1>PriceTracked email alerts</h1>
    <p>${message}</p>
    <a href="/settings">Open email settings</a>
  </main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }
  });
}

/** One-click signed unsubscribe link included in alert emails. */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("uid") || "";
  const token = url.searchParams.get("token") || "";
  if (!verifyUnsubscribeToken(userId, token)) {
    return page(
      "This unsubscribe link is invalid or has expired. You can manage email alerts from Settings after signing in.",
      400
    );
  }

  try {
    await saveUserEmailPreferences(userId, { emailAlertsEnabled: false });
    return page(
      "You are unsubscribed from PriceTracked email alerts. In-app alerts still work — you can turn email alerts back on any time in Settings.",
      200
    );
  } catch {
    return NextResponse.json(
      { error: "Could not save your unsubscribe preference right now. Please try again or change it in Settings." },
      { status: 503 }
    );
  }
}
