// Who runs the site. Used by the policy pages and the footer, so these details live in one place.
// The public address of the site. Set APP_URL (your domain) in production; Render's own address is the fallback.
export const siteUrl = (env = process.env) =>
  (env.APP_URL || env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, "");

export const SITE = {
  name: "Vedic Reader",
  owner: "Amit Kumar Yadav",
  email: "amity7161@gmail.com",
  tagline: "Free Kundali reading and matching",
  updated: "4 November 2026",
};
