import { createBilling } from "./service.js";
import { createFakeProvider } from "./providers.js";
import { createRazorpayProvider } from "./razorpay.js";
import { createPayPalProvider } from "./paypal.js";
import { getStore } from "../store/file-store.js";

let shared;
/** The billing service used by the app. Razorpay when its keys are set (else the fake provider), plus PayPal when its keys are set. */
export const getBilling = () => (shared ??= createBilling({ store: getStore(), provider: pickProvider(), providers: pickExtraProviders() }));

/** Razorpay when its keys are set (rzp_test_ keys = test mode), otherwise the fake one. */
export function pickProvider(env = process.env) {
  if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
    return createRazorpayProvider({ keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET });
  }
  return createFakeProvider();
}

/** PayPal, only when PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are set. Sandbox unless PAYPAL_ENV=live. */
export function pickExtraProviders(env = process.env) {
  const extra = {};
  if (env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET) {
    extra.paypal = createPayPalProvider({ clientId: env.PAYPAL_CLIENT_ID, clientSecret: env.PAYPAL_CLIENT_SECRET, env: env.PAYPAL_ENV === "live" ? "live" : "sandbox" });
  }
  return extra;
}
