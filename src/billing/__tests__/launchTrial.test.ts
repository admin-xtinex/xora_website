import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  LAUNCH,
  buildRenewalParams,
  buildSubscriptionParams,
  launchAvailability,
  launchEndsAtFrom,
  hasTrial,
  launchSchedule,
  trialDaysOf,
  resolveLaunchRequest,
  verifySubscriptionSignature,
} from "../../../api/lib/launchTrial.mjs";
import catalog from "../../../api/lib/catalog.json";

const DAY = 24 * 3600;

describe("launch offer config", () => {
  it("uses the same regular and launch prices as the pricing catalog", () => {
    for (const p of catalog.plans as { planId: string; prices: { monthly: { regular: number; launch: number } } }[]) {
      const l = LAUNCH.plans[p.planId];
      expect(l, p.planId).toBeTruthy();
      expect(l.regularINR).toBe(p.prices.monthly.regular);
      expect(l.launchINR).toBe(p.prices.monthly.launch);
      expect(l.launchPlanId).toMatch(/^plan_/);
      expect(l.regularPlanId).toMatch(/^plan_/);
      // Trial plans have a separate launch-month plan; Pro bills one monthly plan at the launch price.
      if ((l.trialDays ?? 0) > 0) expect(l.launchPlanId).not.toBe(l.regularPlanId);
    }
  });
  it("₹1 for 7 days on Starter and Trader; no trial on Pro; the launch month is billed once", () => {
    expect(LAUNCH.upfront.amountPaise).toBe(100);
    expect([LAUNCH.plans.starter, LAUNCH.plans.trader, LAUNCH.plans.pro].map((p) => trialDaysOf(p))).toEqual([7, 7, 0]);
    expect(hasTrial(LAUNCH.plans.pro)).toBe(false);
    expect(LAUNCH.totalCount).toBe(1);
    expect(launchAvailability()).toEqual({ starter: true, trader: true, pro: true });
  });
});

describe("resolveLaunchRequest", () => {
  it("accepts each tier", () => {
    for (const t of ["starter", "trader", "pro"]) expect(resolveLaunchRequest({ tier: t, keyId: "rzp_test_x" }).ok).toBe(true);
  });
  it("rejects an unknown tier", () => {
    expect(resolveLaunchRequest({ tier: "gold" })).toMatchObject({ ok: false, status: 400 });
  });
  it("refuses a live key while the config is Test-mode", () => {
    expect(resolveLaunchRequest({ tier: "starter", keyId: "rzp_live_x" })).toMatchObject({ ok: false, status: 503 });
  });
  it("is off when disabled", () => {
    expect(resolveLaunchRequest({ tier: "starter", cfg: { ...LAUNCH, enabled: false } })).toMatchObject({ ok: false, status: 409 });
  });
});

describe("buildSubscriptionParams (launch)", () => {
  it("charges ₹1 now and one launch-month cycle when the trial ends — no offer", () => {
    const now = Date.UTC(2026, 11, 5, 7, 0, 0);
    const p = buildSubscriptionParams({ tier: "trader", uid: "u1", plan: LAUNCH.plans.trader, now });
    expect(p.plan_id).toBe(LAUNCH.plans.trader.launchPlanId);
    expect(p.total_count).toBe(1);
    expect(p.start_at).toBe(now / 1000 + 7 * DAY);
    expect(p.addons).toEqual([{ item: { name: LAUNCH.upfront.name, amount: 100, currency: "INR" } }]);
    expect(p).not.toHaveProperty("offer_id");
    expect(p.notes).toMatchObject({ uid: "u1", tier: "trader", kind: "launch" });
  });
  it("Pro: ₹8,999 every month from today — no trial, no upfront ₹1", () => {
    const pro = buildSubscriptionParams({ tier: "pro", uid: "u1", plan: LAUNCH.plans.pro, now: Date.UTC(2026, 11, 5) });
    expect(pro.plan_id).toBe(LAUNCH.plans.pro.launchPlanId);
    expect(pro.start_at).toBeUndefined();
    expect(pro.addons).toBeUndefined();
    expect(pro.total_count).toBe(LAUNCH.renewTotalCount);
    expect(pro.notes).toMatchObject({ tier: "pro", offer: "launch-monthly" });
    expect(LAUNCH.plans.pro.launchINR).toBe(8999);
  });
});

describe("buildRenewalParams", () => {
  const now = Date.UTC(2026, 11, 30, 7, 0, 0);
  it("starts the regular plan when the launch month ends, with no upfront charge", () => {
    const ends = now / 1000 + 10 * DAY;
    const p = buildRenewalParams({ tier: "trader", uid: "u1", plan: LAUNCH.plans.trader, launchEndsAt: ends, now });
    expect(p.plan_id).toBe(LAUNCH.plans.trader.regularPlanId);
    expect(p.start_at).toBe(ends);
    expect(p.total_count).toBe(LAUNCH.renewTotalCount);
    expect(p.addons).toBeUndefined();
    expect(p.notes).toMatchObject({ kind: "renewal", tier: "trader" });
  });
  it("never starts in the past", () => {
    const p = buildRenewalParams({ tier: "trader", uid: "u1", plan: LAUNCH.plans.trader, launchEndsAt: now / 1000 - DAY, now });
    expect(p.start_at).toBe(now / 1000 + 3600);
  });
  it("reads the launch end from Razorpay's subscription", () => {
    expect(launchEndsAtFrom({ current_end: 200 })).toBe(200);
    expect(launchEndsAtFrom({ start_at: 100 })).toBe(100 + 30 * DAY);
    expect(launchEndsAtFrom({})).toBeNull();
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
  it("states the full schedule, including the one-tap renewal", () => {
    expect(launchSchedule(LAUNCH.plans.pro).text).toBe("₹8,999 / month. Cancel anytime.");
    expect(launchSchedule(LAUNCH.plans.pro)).toMatchObject({ trialDays: 0, thenMonthly: 8999, wasMonthly: 19999 });
    expect(launchSchedule(LAUNCH.plans.starter).text).toBe(
      "₹1 today for 7 days, then ₹999 for your first month. To continue after that, approve ₹2,999/month in one tap. Cancel anytime.",
    );
  });
});
