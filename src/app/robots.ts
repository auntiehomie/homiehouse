import type { MetadataRoute } from "next";

const BASE_URL = process.env.NEXT_PUBLIC_BASE_URL || "https://homiehouse.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/feed",
          "/learn",
          "/community",
          "/trending",
          "/ask-homie",
          "/notes",
          "/tokens",
          "/profile",
          "/cast/",
        ],
        disallow: [
          "/api/",
          "/settings/",
          "/compose",
          "/notifications",
          "/scheduled",
        ],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
