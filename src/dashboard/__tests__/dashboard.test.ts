// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { featureLadder } from "../DashboardPage";
import { nextPath } from "@/auth/AuthPage";
import { LAUNCH, buildLaunchEntitlementDoc, launchWebhookChange } from "../../../api/lib/launchTrial.mjs";

const EMPTY = { app: null, course: null, launchUsed: { app: false, course: false }, paidLaunchUsed: { app: false, course: false }, version: 0 };
const DAY = 86400000;

describe("sign-in destination", () => {
  it("goes to the dashboard by default, not Futures Edge", () => {
    history.replaceState(null, "", "/signin");
    expect(nextPath()).toBe("/dashboard");
  });
  it("still honours a safe ?next=", () => {
    history.replaceState(null, "", "/signin?next=%2Flearn%2Ffutures-edge%2Ft05");
    expect(nextPath()).toBe("/learn/futures-edge/t05");
    history.replaceState(null, "", "/signin?next=%2F%2Fevil.example");
    expect(nextPath()).toBe("/dashboard");
  });
});

describe("featureLadder (Upgrade to use additional features)", () => {
  it("offers Plus / Ultimate upgrades to an Essential account", () => {
    const l = featureLadder("starter");
    const binance = l.find((f) => f.id === "binance")!;
    expect(binance.mine).toBe("None (trade manually on Binance with XORA signals)");
    expect(binance.upgradeTo).toBe("trader");
    expect(l.find((f) => f.id === "demo")!.upgradeTo).toBeNull();
  });
  it("offers nothing above Pro", () => {
    expect(featureLadder("pro").every((f) => f.upgradeTo === null)).toBe(true);
  });
  it("marks everything not on a plan when there is none", () => {
    const l = featureLadder(null);
    expect(l.every((f) => f.mine === false)).toBe(true);
    expect(l.find((f) => f.id === "binance")!.upgradeTo).toBe("starter");
  });
});

describe("launch subscription → the user's plan", () => {
  const now = Date.UTC(2026, 11, 5, 9, 0, 0);
  const startS = now / 1000 + 7 * 86400;
  const record = { subscriptionId: "sub_1", uid: "u1", tier: "trader", kind: "launch" as const, startAt: startS * 1000 };

  it("grants Plus through the trial and the launch month, and marks the launch offer used", () => {
    const doc = buildLaunchEntitlementDoc({ record, sub: { id: "sub_1", start_at: startS }, paymentId: "pay_1", plan: LAUNCH.plans.trader, beforeState: EMPTY, now });
    expect(doc.app).toMatchObject({ planId: "trader", status: "active", isRealPurchase: true, displayedOfferPriceINR: 999, regularPriceINR: 2999, subscriptionId: "sub_1" });
    expect(doc.app.launch.trialEndsAt).toBe(startS * 1000);
    expect(doc.app.expiresAt).toBeGreaterThan(startS * 1000 + 27 * DAY);
    expect(doc.launchUsed.app).toBe(true);
    expect(doc.version).toBe(1);
  });

  it("extends on subscription.charged, flags cancel, ends on halted", () => {
    const app = { subscriptionId: "sub_1", expiresAt: now + 10 * DAY, status: "active" };
    expect(launchWebhookChange({ event: "subscription.charged", sub: { id: "sub_1", current_end: (now + 40 * DAY) / 1000 }, app, now })).toMatchObject({ expiresAt: now + 40 * DAY });
    expect(launchWebhookChange({ event: "subscription.cancelled", sub: { id: "sub_1" }, app, now })).toMatchObject({ cancelAtPeriodEnd: true });
    expect(launchWebhookChange({ event: "subscription.halted", sub: { id: "sub_1" }, app, now })).toMatchObject({ status: "expired", expiresAt: now });
    expect(launchWebhookChange({ event: "subscription.charged", sub: { id: "sub_other" }, app, now })).toBeNull();
  });
});

describe("Ultimate (no trial) → the user's plan", () => {
  it("is recorded as ₹4,999 monthly with no trial dates", () => {
    const now = Date.UTC(2026, 11, 5, 9, 0, 0);
    const record = { subscriptionId: "sub_pro", uid: "u1", tier: "pro", kind: "launch" as const, startAt: now };
    const doc = buildLaunchEntitlementDoc({ record, sub: { id: "sub_pro", start_at: now / 1000, current_end: (now + 31 * DAY) / 1000 }, paymentId: "pay_1", plan: LAUNCH.plans.pro, beforeState: EMPTY, now });
    expect(doc.app).toMatchObject({ planId: "pro", displayedOfferPriceINR: 4999, regularPriceINR: 14999, campaignId: "launch-monthly", amountCollected: 4999 });
    expect(doc.app.launch).toEqual({ kind: "monthly", trialEndsAt: null, firstMonthEndsAt: null, regularFrom: null });
    expect(doc.app.expiresAt).toBe(now + 31 * DAY);
  });
});
