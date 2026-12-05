import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  LAUNCH,
  buildSubscriptionParams,
  launchAvailability,
  launchSchedule,
  resolveLaunchRequest,
  verifySubscriptionSignature,
} from "../../../api/lib/launchTrial.mjs";
import catalog from "../../../api/lib/catalog.json";

describe("launch offer config", () => {
  it("uses the same regular and launch prices as the pricing catalog", () => {
    for (const p of catalog.plans as { planId: string; prices: { monthly: { regular: number; launch: number } } }[]) {
      const l = LAUNCH.plans[p.planId];
      expect(l, p.planId).toBeTruthy();
      expect(l.regularINR).toBe(p.prices.monthly.regular);
      expect(l.launchINR).toBe(p.prices.monthly.launch);
    }
  });
  it("charges ₹1 up front for a 3-day trial", () => {
    expect(LAUNCH.upfront.amountPaise).toBe(100);
    expect(LAUNCH.trialDays).toBe(3);
  });
});

describe("resolveLaunchRequest", () => {
  it("accepts a configured tier and method", () => {
    const r = resolveLaunchRequest({ tier: "starter", method: "card", keyId: "rzp_test_x" });
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.offerId).toMatch(/^offer_/);
  });
  it("rejects unknown tiers and methods", () => {
    expect(resolveLaunchRequest({ tier: "gold", method: "card" })).toMatchObject({ ok: false, status: 400 });
    expect(resolveLaunchRequest({ tier: "starter", method: "netbanking" })).toMatchObject({ ok: false, status: 400 });
  });
  it("refuses a live key while the config is Test-mode", () => {
    expect(resolveLaunchRequest({ tier: "starter", method: "card", keyId: "rzp_live_x" })).toMatchObject({ ok: false, status: 503 });
  });
  it("says so when an offer for that method is not set up", () => {
    const cfg = { ...LAUNCH, offers: { ...LAUNCH.offers, trader: { card: null, upi: null } } };
    expect(resolveLaunchRequest({ tier: "trader", method: "upi", cfg })).toMatchObject({ ok: false, status: 409 });
    expect(launchAvailability(cfg).trader.upi).toBe(false);
  });
});

describe("buildSubscriptionParams", () => {
  it("starts the plan after the trial, with ₹1 up front and the launch offer", () => {
    const now = Date.UTC(2026, 11, 5, 7, 0, 0);
    const r = resolveLaunchRequest({ tier: "starter", method: "card" });
    if (!r.ok) throw new Error("starter/card should be configured");
    const p = buildSubscriptionParams({ tier: "starter", method: "card", uid: "u1", plan: r.plan, offerId: r.offerId, now });
    expect(p.plan_id).toBe(LAUNCH.plans.starter.planId);
    expect(p.offer_id).toBe(r.offerId);
    expect(p.start_at).toBe(now / 1000 + 3 * 24 * 3600);
    expect(p.addons).toEqual([{ item: { name: LAUNCH.upfront.name, amount: 100, currency: "INR" } }]);
    expect(p.notes).toMatchObject({ uid: "u1", tier: "starter", method: "card" });
  });
});

describe("verifySubscriptionSignature", () => {
  const secret = "test_secret";
  const sig = crypto.createHmac("sha256", secret).update("pay_1|sub_1").digest("hex");
  it("accepts Razorpay's payment_id|subscription_id signature", () => {
    expect(verifySubscriptionSignature({ subscriptionId: "sub_1", paymentId: "pay_1", signature: sig, secret })).toBe(true);
  });
  it("rejects a tampered or missing signature", () => {
    expect(verifySubscriptionSignature({ subscriptionId: "sub_2", paymentId: "pay_1", signature: sig, secret })).toBe(false);
    expect(verifySubscriptionSignature({ subscriptionId: "sub_1", paymentId: "pay_1", signature: "", secret })).toBe(false);
  });
});

describe("launchSchedule", () => {
  it("states the full schedule in plain words", () => {
    expect(launchSchedule(LAUNCH.plans.pro).text).toBe("₹1 today for 3 days, then ₹1,599 for your first month, then ₹15,999/month. Cancel anytime.");
  });
});
