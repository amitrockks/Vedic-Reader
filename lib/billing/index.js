import { createBilling } from "./service.js";
import { createFakeProvider } from "./providers.js";
import { createRazorpayProvider } from "./razorpay.js";
import { getStore } from "../store/file-store.js";

let shared;
/** The billing service used by the app. Uses Razorpay when its keys are set, otherwise the fake provider. */
export const getBilling = () => (shared ??= createBilling({ store: getStore(), provider: pickProvider() }));

/** Razorpay when its keys are set (rzp_test_ keys = test mode), otherwise the fake one. */
export function pickProvider(env = process.env) {
  if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
    return createRazorpayProvider({ keyId: env.RAZORPAY_KEY_ID, keySecret: env.RAZORPAY_KEY_SECRET, webhookSecret: env.RAZORPAY_WEBHOOK_SECRET });
  }
  return createFakeProvider();
}
