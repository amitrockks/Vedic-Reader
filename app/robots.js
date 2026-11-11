import { siteUrl } from "../lib/site.js";

// Search engines may crawl the public pages. The API is off limits. Private pages are kept out of results with a noindex tag
// (not blocked here, because a blocked page cannot be read and so its noindex would never be seen).
export default function robots() {
  const base = siteUrl();
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/api/"] }], sitemap: `${base}/sitemap.xml`, host: base };
}
