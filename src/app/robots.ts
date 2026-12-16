import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  return {
    // /api/* are the Premium payment endpoints (Pages Functions): nothing to index there.
    // /<locale>/premium/ stays crawlable so search engines can read its noindex tag.
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
