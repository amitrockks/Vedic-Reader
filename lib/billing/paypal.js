// PayPal payments (Orders v2). The server creates the order, the user approves it in the PayPal window,
// then the server captures it and checks the status, currency and amount PayPal reports.
// Credits are only added after that check, never because the browser said it paid.

const BASES = { live: "https://api-m.paypal.com", sandbox: "https://api-m.sandbox.paypal.com" };
const cents = (value) => Math.round(Number.parseFloat(value) * 100);

export function createPayPalProvider({ clientId, clientSecret, env = "sandbox", fetchFn = fetch }) {
  if (!clientId || !clientSecret) throw new Error("PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are required");
  const base = BASES[env] ?? BASES.sandbox;
  let token = { value: "", expires: 0 };

  async function accessToken() {
    if (token.value && Date.now() < token.expires) return token.value;
    const res = await fetchFn(`${base}/v1/oauth2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}` },
      body: "grant_type=client_credentials",
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !body.access_token) throw new Error("Could not reach PayPal. Please try again.");
    token = { value: body.access_token, expires: Date.now() + Math.max(60, (body.expires_in ?? 300) - 60) * 1000 };
    return token.value;
  }

  const call = async (path, { method = "GET", body, requestId } = {}) => {
    const res = await fetchFn(`${base}${path}`, {
      method,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${await accessToken()}`, ...(requestId ? { "PayPal-Request-Id": requestId } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { ok: res.ok, status: res.status, body: await res.json().catch(() => ({})) };
  };

  /** What PayPal says was paid, or why it was not. Only a COMPLETED capture counts. */
  const paid = (order) => {
    const capture = order?.purchase_units?.[0]?.payments?.captures?.[0];
    if (order?.status !== "COMPLETED" || capture?.status !== "COMPLETED") return { ok: false, error: capture?.status === "PENDING" ? "pending" : "not_completed" };
    return { ok: true, currency: capture.amount?.currency_code, amountMinor: cents(capture.amount?.value), captureId: capture.id };
  };

  return {
    name: "paypal",
    clientId,
    sandbox: env !== "live",

    /** Create the order. `amountPaise` is the amount in the smallest unit of `currency` (US cents for USD). */
    async createOrder({ amountPaise, currency, receipt }) {
      const r = await call("/v2/checkout/orders", {
        method: "POST",
        requestId: `create-${receipt}`,
        body: {
          intent: "CAPTURE",
          purchase_units: [{ reference_id: receipt, description: "Vedic Reader credits", amount: { currency_code: currency, value: (amountPaise / 100).toFixed(2) } }],
        },
      });
      if (!r.ok || !r.body.id) throw new Error("Could not start the payment. Please try again.");
      return { providerRef: r.body.id };
    },

    /** Capture an approved order. If it was already captured (a repeat call), read the order instead. */
    async captureOrder(orderId) {
      const id = encodeURIComponent(orderId);
      let r = await call(`/v2/checkout/orders/${id}/capture`, { method: "POST", requestId: `capture-${orderId}` });
      if (!r.ok) r = await call(`/v2/checkout/orders/${id}`);
      if (!r.ok) return { ok: false, error: "capture_failed" };
      return paid(r.body);
    },
  };
}
