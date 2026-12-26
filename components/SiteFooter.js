import { SITE } from "../lib/site.js";

export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <nav aria-label="Legal">
        <a href="/chart-3d">3D chart</a>
        <a href="/store">Store</a>
        <a href="/privacy">Privacy policy</a>
        <a href="/terms">Terms of use</a>
        <a href="/refunds">Refund policy</a>
        <a href={`mailto:${SITE.email}`}>Contact</a>
      </nav>
      <p>© {new Date().getFullYear()} {SITE.name}. Readings are for guidance and reflection, not a substitute for professional advice.</p>
    </footer>
  );
}
