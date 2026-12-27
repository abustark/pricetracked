import type { MetadataRoute } from "next";

const BASE = "https://pricetracked.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/how-it-works", "/privacy", "/terms"],
        disallow: ["/api/", "/products", "/alerts", "/settings", "/share", "/auth", "/offline"]
      }
    ],
    sitemap: `${BASE}/sitemap.xml`
  };
}
