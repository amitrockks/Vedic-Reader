// What users can buy. amountPaise is in paise (INR, for Razorpay); amountUsdCents is in US cents (for PayPal).
// Both are PLACEHOLDERS: set your own prices. One-time payments only.
export const PRODUCTS = {
  reading: { id: "reading", title: "Full reading", amountPaise: 9900, amountUsdCents: 299, grants: [{ unit: "reading", amount: 1 }] },
  questions_5: { id: "questions_5", title: "5 follow-up questions", amountPaise: 4900, amountUsdCents: 149, grants: [{ unit: "question", amount: 5 }] },
  questions_20: { id: "questions_20", title: "20 follow-up questions", amountPaise: 14900, amountUsdCents: 399, grants: [{ unit: "question", amount: 20 }] },
};

export const getProduct = (id) => PRODUCTS[id] ?? null;
