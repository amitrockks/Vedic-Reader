// What users can buy. Amounts are in paise (INR) and are PLACEHOLDERS: set your own prices.
// One-time payments only, because WhatsApp (Razorpay) does not support subscriptions.
export const PRODUCTS = {
  reading: { id: "reading", title: "Full reading", amountPaise: 9900, grants: [{ unit: "reading", amount: 1 }] },
  questions_5: { id: "questions_5", title: "5 follow-up questions", amountPaise: 4900, grants: [{ unit: "question", amount: 5 }] },
  questions_20: { id: "questions_20", title: "20 follow-up questions", amountPaise: 14900, grants: [{ unit: "question", amount: 20 }] },
};

export const getProduct = (id) => PRODUCTS[id] ?? null;
