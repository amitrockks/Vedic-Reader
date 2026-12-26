import { SITE, siteUrl } from "../../lib/site.js";

export const metadata = {
  title: "3D birth chart (Kundali) viewer",
  alternates: { canonical: "/chart-3d" },
  openGraph: { title: "3D birth chart (Kundali) viewer | Vedic Reader", url: "/chart-3d", type: "website", siteName: SITE.name },
  description: "Explore a Vedic birth chart in 3D. Drag to orbit, click any planet to see its sign, house, nakshatra, dignity and the houses it aspects. Free, no sign-in.",
};
const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "3D Kundali viewer",
  url: `${siteUrl()}/chart-3d`,
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Any",
  description: "Interactive 3D view of a Vedic birth chart: the twelve houses as a ring and the nine grahas at their sidereal positions.",
  offers: { "@type": "Offer", price: "0", priceCurrency: "INR" },
};

export default function Layout({ children }) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }} />
      {children}
    </>
  );
}
