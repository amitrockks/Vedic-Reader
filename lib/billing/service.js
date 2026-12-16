// The rules of the paid service, built on the store. The web app calls only these.
import { getProduct } from "./products.js";
import { previewParts } from "./rules.js";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * @param {{ store, provider, limits?: { readingsPerDay?: number, questionsPerDay?: number } }} deps
 */
export function createBilling({ store, provider, providers = {}, limits = {} }) {
  const caps = { reading: limits.readingsPerDay ?? 5, question: limits.questionsPerDay ?? 60 };

  return {
    provider,
    /** Extra providers by name, such as { paypal }. The default `provider` stays Razorpay (or the fake one). */
    providers,

    balance: (userId) => store.balance(userId),

    /** Create an order for a product. The user then pays at `payUrl`; the provider's webhook confirms it. */
    async startCheckout(userId, productId, providerName) {
      const product = getProduct(productId);
      if (!product) return { ok: false, error: "unknown_product" };
      const p = providerName && providerName !== provider.name ? providers[providerName] : provider;
      if (!p) return { ok: false, error: "unknown_provider" };
      // PayPal charges in US dollars; Razorpay in rupees.
      const usd = p.name === "paypal";
      const amount = usd ? product.amountUsdCents : product.amountPaise;
      if (!amount) return { ok: false, error: "unknown_product" };
      const currency = usd ? "USD" : "INR";
      const receipt = `rcpt_${Date.now().toString(36)}`;
      const order = await p.createOrder({ amountPaise: amount, currency, receipt });
      const payment = await store.createPayment({
        userId, provider: p.name, providerRef: order.providerRef, product: product.id,
        amountPaise: amount, currency, grants: product.grants,
      });
      return { ok: true, payment, payUrl: order.payUrl };
    },

    /**
     * Call this when the provider reports a result (after verifying the webhook signature).
     * Safe to call repeatedly for the same event: credits are added once, and a wrong amount is rejected.
     */
    handlePaymentEvent: ({ providerRef, status, amountPaise, providerPaymentId }) =>
      store.settlePayment({ provider: provider.name, providerRef, status, amountPaise, providerPaymentId }),

    /** Credits every new account starts with (once per account, however often this is called). */
    // With a free preview, new accounts start with no reading credit (the preview is the free part) and one question.
    async grantSignupCredits(userId, { readings = Number(process.env.SIGNUP_READINGS ?? (previewParts() ? 0 : 1)), questions = Number(process.env.SIGNUP_QUESTIONS ?? (previewParts() ? 1 : 3)) } = {}) {
      if (readings > 0) await store.credit({ userId, unit: "reading", amount: readings, reason: "signup", ref: `${userId}:reading` });
      if (questions > 0) await store.credit({ userId, unit: "question", amount: questions, reason: "signup", ref: `${userId}:question` });
    },

    /** Has this account already paid for the reading of this chart? */
    hasReading: (userId, key) => store.hasRef("use", `reading:${userId}:${key}`),

    /**
     * Pay one reading credit for a chart. Asking again for the same chart is free, so retries and reopening
     * a saved reading never cost twice.
     */
    async unlockReading(userId, key) {
      if (await this.hasReading(userId, key)) return { ok: true, already: true, balance: await store.balance(userId) };
      const limit = await store.hit(`day:${userId}:reading`, caps.reading, DAY_MS);
      if (!limit.ok) return { ok: false, reason: "rate_limited", resetAt: limit.resetAt };
      const spent = await store.spend({ userId, unit: "reading", amount: 1, reason: "use", ref: `reading:${userId}:${key}` });
      if (spent.duplicate) return { ok: true, already: true, balance: await store.balance(userId) };
      if (!spent.ok) return { ok: false, reason: "insufficient", balance: spent.balance };
      return { ok: true, already: false, balance: spent.balance };
    },

    /** The browser reports a finished Razorpay payment. Credits are added only if the signature checks out. */
    async confirmCheckout(userId, { orderId, paymentId, signature }) {
      if (!provider.verifyCheckout?.({ orderId, paymentId, signature })) return { ok: false, error: "bad_signature" };
      const payment = await store.getPaymentByProviderRef(provider.name, orderId);
      if (!payment || payment.userId !== userId) return { ok: false, error: "unknown_payment" };
      return store.settlePayment({ provider: provider.name, providerRef: orderId, status: "paid", amountPaise: payment.amountPaise, providerPaymentId: paymentId });
    },

    /**
     * The browser says the user approved a PayPal order. We capture it on the server, check the status, currency and
     * amount PayPal reports, and only then add credits. Safe to repeat: credits are added once.
     */
    async confirmPayPal(userId, orderId) {
      const pp = providers.paypal;
      if (!pp) return { ok: false, error: "not_configured" };
      const payment = await store.getPaymentByProviderRef("paypal", orderId);
      if (!payment || payment.userId !== userId) return { ok: false, error: "unknown_payment" };
      const cap = await pp.captureOrder(orderId);
      if (!cap.ok) return { ok: false, error: cap.error };
      if (cap.currency !== payment.currency) return { ok: false, error: "currency_mismatch" };
      return store.settlePayment({ provider: "paypal", providerRef: orderId, status: "paid", amountPaise: cap.amountMinor, providerPaymentId: cap.captureId });
    },

    /** Razorpay's server-to-server notice (covers a user who closed the tab after paying). */
    async handleWebhook(rawBody, signature) {
      const event = provider.parseWebhook?.(rawBody, signature);
      if (!event) return { ok: false, error: "bad_signature" };
      if (event.ignored) return { ok: true, ignored: true };
      return this.handlePaymentEvent(event);
    },

    /** Provider "paid" event for a test payment confirmed by hand (fake provider only). */
    async confirmFakePayment(userId, providerRef) {
      if (provider.name !== "fake") return { ok: false, error: "not_fake" };
      const payment = await store.getPaymentByProviderRef(provider.name, providerRef);
      if (!payment || payment.userId !== userId) return { ok: false, error: "unknown_payment" };
      return store.settlePayment({ provider: provider.name, providerRef, status: "paid", amountPaise: payment.amountPaise });
    },

    /**
     * Charge one unit ("reading" or "question"), run `fn` (the AI call), and give the unit back if `fn` throws.
     * `ref` must be unique per request (for WhatsApp: the incoming message id), so a retried message is never
     * charged or answered twice.
     */
    async withCharge({ userId, unit, ref, fn }) {
      const limit = await store.hit(`day:${userId}:${unit}`, caps[unit], DAY_MS);
      if (!limit.ok) return { ok: false, reason: "rate_limited", resetAt: limit.resetAt };
      const spent = await store.spend({ userId, unit, amount: 1, reason: "use", ref });
      if (spent.duplicate) return { ok: false, reason: "duplicate" };
      if (!spent.ok) return { ok: false, reason: "insufficient", balance: spent.balance };
      let refunded = false;
      const refund = async () => {
        if (refunded) return;
        refunded = true;
        await store.credit({ userId, unit, amount: 1, reason: "refund", ref });
      };
      try {
        return { ok: true, result: await fn({ refund }), balance: spent.balance };
      } catch (err) {
        await refund();
        throw err;
      }
    },
  };
}
