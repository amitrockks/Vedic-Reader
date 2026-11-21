import { test } from "node:test";
import assert from "node:assert/strict";
import { teaserOn, teaserLimits } from "../lib/billing/rules.js";

test("the free first part is on only when sign-in is required, and can be switched off", () => {
  assert.equal(teaserOn({}), false);
  assert.equal(teaserOn({ REQUIRE_LOGIN: "on" }), true);
  assert.equal(teaserOn({ PAYWALL: "on" }), true);
  assert.equal(teaserOn({ PAYWALL: "on", TEASER: "off" }), false);
});

test("teaser limits have safe defaults and can be tuned", () => {
  assert.deepEqual(teaserLimits({}), { perIp: 3, daily: 300 });
  assert.deepEqual(teaserLimits({ TEASER_PER_IP: "5", TEASER_DAILY: "50" }), { perIp: 5, daily: 50 });
});
