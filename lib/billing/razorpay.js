// Razorpay payments: create an order on the server, let the user pay in Razorpay Checkout, then confirm.
// Money is only credited after a verified signature, never because the browser said it paid.
import { createHmac, timingSafeEqual } from "node:crypto";

const API = "https://api.razorpay.com/v1";

const hmac = (secret, text) => createHmac("sha256", secret).update(text).digest("hex");
const same = (a, b) => {
  const x = Buffer.from(String(a ?? ""));
  const y = Buffer.from(String(b ?? ""));
  return x.length === y.length && timingSafeEqual(x, y);
};

export function createRazorpayProvider({ keyId, keySecret, webhookSecret, fetchFn = fetch }) {
  if (!keyId || !keySecret) throw new Error("RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are required");
  return {
    name: "razorpay",
    keyId,

    async createOrder({ amountPaise, currency, receipt }) {
      const res = await fetchFn(`${API}/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}` },
        body: JSON.stringify({ amount: amountPaise, currency, receipt }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.id) throw new Error("Could not start the payment. Please try again.");
      return { providerRef: body.id };
    },

    /** Check the payment details Razorpay Checkout hands the browser after payment. */
    verifyCheckout({ orderId, paymentId, signature }) {
      return Boolean(orderId && paymentId && signature) && same(hmac(keySecret, `${orderId}|${paymentId}`), signature);
    },

    /**
     * Check a webhook call and return what it says, or null. The signature covers the exact raw body.
     * Only "payment.captured" counts as paid.
     */
    parseWebhook(rawBody, signature) {
      if (!webhookSecret || !same(hmac(webhookSecret, rawBody), signature)) return null;
      let event;
      try { event = JSON.parse(rawBody); } catch { return null; }
      const pay = event?.payload?.payment?.entity;
      if (event?.event !== "payment.captured" || !pay?.order_id) return { ignored: true };
      return { providerRef: pay.order_id, providerPaymentId: pay.id, amountPaise: pay.amount, status: "paid" };
    },
  };
}
