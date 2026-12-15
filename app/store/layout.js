// Unlike the old /buy page, the store is public: anyone can see the prices before signing in.
export const metadata = {
  title: "Store: credits for full readings and follow-up questions",
  description: "Prices for Vedic Reader credits: a full Lagna (D1) and Navamsa (D9) reading, and packs of follow-up questions. One-time payments in rupees, secure checkout by Razorpay.",
  alternates: { canonical: "/store" },
};

export default function Layout({ children }) {
  return children;
}
