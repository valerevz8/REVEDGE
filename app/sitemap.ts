import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const site = process.env.URL || "https://halver.netlify.app";
  return ["/", "/calendar", "/guide", "/pro"].map((path) => ({ url: `${site}${path}` }));
}
