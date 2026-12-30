import type { MetadataRoute } from "next";

/** Test versions answer every page with "noindex" (next.config.mjs), which a search engine only sees if it may read them. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${process.env.URL || "https://halver.netlify.app"}/sitemap.xml` };
}
