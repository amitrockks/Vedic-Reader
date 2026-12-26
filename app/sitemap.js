import { siteUrl } from "../lib/site.js";

// Public pages only. Private pages (sign-in, saved readings, admin) are left out.
export default function sitemap() {
  const base = siteUrl();
  const lastModified = new Date();
  return [
    { url: `${base}/`, lastModified, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/match`, lastModified, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/chart-3d`, lastModified, changeFrequency: "monthly", priority: 0.6 },
    { url: `${base}/store`, lastModified, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/privacy`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/terms`, lastModified, changeFrequency: "yearly", priority: 0.2 },
    { url: `${base}/refunds`, lastModified, changeFrequency: "yearly", priority: 0.2 },
  ];
}
