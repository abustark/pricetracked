import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Fraunces, Geist } from "next/font/google";
import "./globals.css";
import { AppearanceBoot } from "@/components/AppearanceBoot";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { ToastProvider } from "@/components/Toast";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist", display: "swap" });
const fraunces = Fraunces({ subsets: ["latin"], variable: "--font-fraunces", display: "swap" });

const SITE_DESCRIPTION =
  "Track genuine observed price history across Amazon, Flipkart, Myntra, AJIO and the wider web. Set target alerts and see when prices really drop.";

export const metadata: Metadata = {
  metadataBase: new URL("https://pricetracked.vercel.app"),
  title: {
    default: "PriceTracked — buy at the right time",
    template: "%s · PriceTracked"
  },
  description: SITE_DESCRIPTION,
  applicationName: "PriceTracked",
  openGraph: {
    title: "PriceTracked — buy at the right time",
    description:
      "Observed price history for online shopping. Paste a product link to see where its price has been before you buy.",
    siteName: "PriceTracked",
    type: "website",
    url: "https://pricetracked.vercel.app"
  },
  twitter: {
    card: "summary_large_image",
    title: "PriceTracked — buy at the right time",
    description:
      "Observed price history for online shopping. Paste a product link to see where its price has been before you buy."
  },
  appleWebApp: { capable: true, title: "PriceTracked", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" }
    ],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }]
  }
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f4ec" },
    { media: "(prefers-color-scheme: dark)", color: "#0b1312" }
  ],
  viewportFit: "cover"
};

const APPEARANCE_SCRIPT = `
(function(){
  try {
    var saved = localStorage.getItem("pricetracked-theme");
    var pref = saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
    var prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var theme = pref === "system" ? (prefersDark ? "dark" : "light") : pref;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themePref = pref;
    var glass = localStorage.getItem("pricetracked-glass");
    document.documentElement.dataset.glass = glass === "clear" || glass === "solid" ? glass : "standard";
  } catch (e) {
    document.documentElement.dataset.theme = "light";
    document.documentElement.dataset.glass = "standard";
  }
})();
`;

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geist.variable} ${fraunces.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_SCRIPT }} />
      </head>
      <body>
        <a className="skip-link" href="#main-content">Skip to content</a>
        <AppearanceBoot />
        <ToastProvider>
          <ServiceWorkerRegister />
          {children}
        </ToastProvider>
      </body>
    </html>
  );
}
