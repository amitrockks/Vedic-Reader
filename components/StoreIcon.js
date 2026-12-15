// A small storefront icon. Decorative: the word "Store" next to it carries the meaning.
export default function StoreIcon({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M3 9.5 4.6 4h14.8L21 9.5" />
      <path d="M3 9.5a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0" />
      <path d="M4.5 12.5V20h15v-7.5" />
      <path d="M10 20v-4.5h4V20" />
    </svg>
  );
}
