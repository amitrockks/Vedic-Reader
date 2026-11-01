import { randomUUID } from "node:crypto";
// A payment provider creates an order the user pays, and later tells us the result (webhook).
// Interface: { name, createOrder({ amountPaise, currency, receipt }) -> { providerRef, payUrl } }
// The real Razorpay provider is the next step; this fake one lets everything be built and tested without money.

/** In-memory provider for development and tests. */
export function createFakeProvider() {
  return {
    name: "fake",
    async createOrder({ amountPaise, currency, receipt }) {
      const providerRef = `fake_order_${randomUUID()}`;
      return { providerRef, payUrl: `https://pay.invalid/${providerRef}?amount=${amountPaise}&currency=${currency}&receipt=${receipt}` };
    },
  };
}
