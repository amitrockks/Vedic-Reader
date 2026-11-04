import SiteHeader from "./SiteHeader.js";
import { SITE } from "../lib/site.js";

export default function LegalPage({ title, children }) {
  return (
    <>
      <SiteHeader />
      <main className="narrow legal">
        <h1>{title}</h1>
        <p className="legal-updated">Last updated {SITE.updated}</p>
        {children}
      </main>
    </>
  );
}
