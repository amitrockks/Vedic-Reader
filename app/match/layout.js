import { SITE, siteUrl } from "../../lib/site.js";

export const metadata = {
  title: "Free Kundali matching (Guna Milan)",
  alternates: { canonical: "/match" },
  openGraph: { title: "Free Kundali matching (Guna Milan) | Vedic Reader", url: "/match", type: "website", siteName: SITE.name },
  description: "Free Kundali matching: the traditional 36-point Ashtakoota score, with Nadi, Bhakoot and Mangal dosha checks, calculated from both birth charts.",
};
const JSON_LD = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "Kundali matching (Guna Milan)",
  url: `${siteUrl()}/match`,
  applicationCategory: "LifestyleApplication",
  operatingSystem: "Any",
  description: "Free 36-point Ashtakoota Guna Milan score with Nadi, Bhakoot and Mangal dosha checks, calculated from two birth charts.",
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
