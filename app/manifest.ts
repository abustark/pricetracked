import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "PriceTracked - buy at the right time",
    short_name: "PriceTracked",
    description:
      "Track genuine observed price history across stores, set target alerts and get notified when prices really drop.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait-primary",
    lang: "en-IN",
    categories: ["shopping", "finance", "utilities"],
    background_color: "#f7f4ec",
    theme_color: "#0b6b5f",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ],
    shortcuts: [
      {
        name: "Add product",
        short_name: "Add",
        description: "Paste a product link to start tracking its observed price",
        url: "/?add=1",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }]
      },
      {
        name: "Alerts",
        short_name: "Alerts",
        description: "Open your price alert inbox",
        url: "/alerts",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }]
      },
      {
        name: "Settings",
        short_name: "Settings",
        description: "Appearance, notifications and data",
        url: "/settings",
        icons: [{ src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }]
      }
    ]
  };
}
