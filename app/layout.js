import "@fontsource/tiro-devanagari-hindi/400.css";
import "@fontsource/tiro-devanagari-hindi/400-italic.css";
import "@fontsource/mukta/400.css";
import "@fontsource/mukta/500.css";
import "@fontsource/mukta/600.css";
import "./globals.css";
import SiteFooter from "../components/SiteFooter.js";
import Track from "../components/Track.js";
import { SITE, siteUrl } from "../lib/site.js";

const DESCRIPTION = "Get a written Vedic astrology reading from your birth details: your Lagna (D1) and Navamsa (D9) charts, planets, dasha timing, and free Kundali matching. Ask follow-up questions.";

export const metadata = {
  metadataBase: new URL(siteUrl()),
  title: { default: "Vedic Reader: your birth chart, read in depth", template: "%s | Vedic Reader" },
  description: DESCRIPTION,
  applicationName: SITE.name,
  alternates: { canonical: "/" },
  openGraph: { type: "website", siteName: SITE.name, title: "Vedic Reader: your birth chart, read in depth", description: DESCRIPTION, url: "/", locale: "en_IN" },
  twitter: { card: "summary_large_image", title: "Vedic Reader: your birth chart, read in depth", description: DESCRIPTION },
};

const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: SITE.name,
  url: siteUrl(),
  description: DESCRIPTION,
  inLanguage: "en-IN",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  colorScheme: "light dark",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
        {children}
        <SiteFooter />
        <Track />
      </body>
    </html>
  );
}
