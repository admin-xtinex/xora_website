// XORA launch offer on Razorpay Subscriptions (option C — Razorpay cannot combine ₹1 upfront with a
// first-month offer, and UPI subscriptions cannot change plan, so the offer is two subscriptions):
//   1. Launch subscription: ₹1 now (upfront add-on, the trial: 7 days Starter / Trader, 3 days Pro), then ONE
//      cycle of the tier's launch-month plan (₹999 / ₹3,999 / ₹8,999) charged when the trial ends. total_count = 1.
//   2. Renewal: before the launch month ends the customer approves the regular plan
//      (₹2,999 / ₹7,999 / ₹19,999 a month) with one tap; it starts when the launch month ends.
// Works for UPI Autopay and cards alike. Config: launch-config.json (Razorpay Test-mode plan IDs).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LAUNCH = JSON.parse(fs.readFileSync(path.join(__dirname, "launch-config.json"), "utf8"));

export const TIERS = ["starter", "trader", "pro"];
const DAY = 24 * 3600;

/** Trial length for a plan (per plan, else the config default). */
export const trialDaysOf = (plan, cfg = LAUNCH) => Number(plan?.trialDays ?? cfg.trialDays);
/** Plans with a ₹1 trial (Starter, Trader). Pro has none: it is billed at its launch price every month. */
export const hasTrial = (plan, cfg = LAUNCH) => trialDaysOf(plan, cfg) > 0;

/** Which tiers can be sold right now (no secrets). */
export function launchAvailability(cfg = LAUNCH) {
  const out = {};
  for (const t of TIERS) out[t] = Boolean(cfg.enabled && cfg.plans?.[t]?.launchPlanId && cfg.plans?.[t]?.regularPlanId);
  return out;
}

/** Validate a request and pick the tier's plans. Returns { ok:false, status, message } or { ok:true, plan }. */
export function resolveLaunchRequest({ tier, keyId = "", cfg = LAUNCH }) {
  if (!cfg.enabled) return { ok: false, status: 409, message: "The launch offer is not available right now." };
  if (!TIERS.includes(tier)) return { ok: false, status: 400, message: "Unknown plan." };
  if (cfg.mode === "test" && String(keyId).startsWith("rzp_live_")) {
    return { ok: false, status: 503, message: "Launch offer is configured for Razorpay Test mode only." };
  }
  const plan = cfg.plans[tier];
  if (!plan?.launchPlanId || !plan?.regularPlanId) return { ok: false, status: 503, message: "This plan is not set up for subscriptions yet." };
  return { ok: true, plan };
}

/** Launch subscription: ₹1 upfront now, one launch-month cycle charged after the trial. */
export function buildSubscriptionParams({ tier, uid, plan, cfg = LAUNCH, now = Date.now() }) {
  if (!hasTrial(plan, cfg)) {
    // No trial (Pro): the launch price every month from today, on autopay.
    return {
      plan_id: plan.launchPlanId,
      total_count: cfg.renewTotalCount,
      quantity: 1,
      customer_notify: 1,
      notes: { uid, tier, kind: "launch", offer: "launch-monthly", launchINR: String(plan.launchINR), regularINR: String(plan.regularINR) },
    };
  }
  const startAt = Math.floor(now / 1000) + Math.round(trialDaysOf(plan, cfg) * DAY);
  return {
    plan_id: plan.launchPlanId,
    total_count: cfg.totalCount,
    quantity: 1,
    customer_notify: 1,
    start_at: startAt,
    addons: [{ item: { name: cfg.upfront.name, amount: cfg.upfront.amountPaise, currency: "INR" } }],
    notes: { uid, tier, kind: "launch", offer: `launch-1rs-${trialDaysOf(plan, cfg)}d`, launchINR: String(plan.launchINR), regularINR: String(plan.regularINR) },
  };
}

/**
 * Renewal at the regular price, starting when the launch month ends.
 * launchEndsAt: unix seconds (Razorpay current_end / end_at of the launch subscription), or derived from its start.
 */
export function buildRenewalParams({ tier, uid, plan, launchEndsAt, cfg = LAUNCH, now = Date.now() }) {
  const nowS = Math.floor(now / 1000);
  // Never start in the past; Razorpay needs start_at in the future.
  const startAt = Math.max(Number(launchEndsAt) || 0, nowS + 3600);
  return {
    plan_id: plan.regularPlanId,
    total_count: cfg.renewTotalCount,
    quantity: 1,
    customer_notify: 1,
    start_at: startAt,
    notes: { uid, tier, kind: "renewal", regularINR: String(plan.regularINR) },
  };
}

/** When the launch month ends, from a Razorpay subscription entity (seconds). */
export function launchEndsAtFrom(sub, cfg = LAUNCH) {
  if (sub?.current_end) return sub.current_end;
  if (sub?.end_at) return sub.end_at;
  const start = sub?.start_at || sub?.charge_at;
  return start ? start + 30 * DAY : null;
}

/** Checkout success signature for subscriptions: HMAC-SHA256(payment_id|subscription_id, key_secret). */
export function verifySubscriptionSignature({ subscriptionId, paymentId, signature, secret }) {
  if (!subscriptionId || !paymentId || !signature || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${paymentId}|${subscriptionId}`).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(signature), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Plain-language schedule shown to the customer before paying. */
export function launchSchedule(plan, cfg = LAUNCH) {
  const r = (n) => `₹${n.toLocaleString("en-IN")}`;
  if (!hasTrial(plan, cfg)) {
    return { today: plan.launchINR, trialDays: 0, firstMonth: plan.launchINR, thenMonthly: plan.launchINR, wasMonthly: plan.regularINR,
      text: `${r(plan.launchINR)} / month. Cancel anytime.` };
  }
  return {
    today: cfg.upfront.amountPaise / 100,
    trialDays: trialDaysOf(plan, cfg),
    firstMonth: plan.launchINR,
    thenMonthly: plan.regularINR,
    text: `${r(cfg.upfront.amountPaise / 100)} today for ${trialDaysOf(plan, cfg)} days, then ${r(plan.launchINR)} for your first month. To continue after that, approve ${r(plan.regularINR)}/month in one tap. Cancel anytime.`,
  };
}

const addMonth = (ms) => {
  const d = new Date(ms);
  d.setMonth(d.getMonth() + 1);
  return d.getTime();
};

/**
 * The site-wide entitlement for a paid launch (₹1) or renewal subscription, so My Subscription, Pricing and the
 * dashboard all see the plan. Launch: access through the trial and the launch month. Renewal: through its first cycle
 * (subscription.charged webhooks extend it).
 * beforeState: normalizeState(entitlements/{uid}). sub: Razorpay subscription entity. Returns the next entitlements doc.
 */
export function buildLaunchEntitlementDoc({ record, sub, paymentId, plan, beforeState, now = Date.now() }) {
  const renewal = record.kind === "renewal";
  const monthly = !renewal && !hasTrial(plan);
  const startMs = (sub?.start_at || sub?.charge_at || 0) * 1000 || record.startAt || now;
  const currentEnd = sub?.current_end ? sub.current_end * 1000 : 0;
  const expiresAt = Math.max(currentEnd, addMonth(startMs));
  const app = {
    activationSource: "payment",
    paymentStatus: "paid",
    amountCollected: renewal ? 0 : monthly ? plan.launchINR : LAUNCH.upfront.amountPaise / 100,
    isRealPurchase: true,
    provider: "razorpay",
    providerOrderId: record.subscriptionId,
    providerPaymentId: paymentId || null,
    subscriptionId: record.subscriptionId,
    planId: record.tier,
    billingPeriod: "monthly",
    status: "active",
    activatedAt: beforeState.app?.subscriptionId === record.subscriptionId ? beforeState.app.activatedAt : now,
    expiresAt,
    regularPriceINR: plan.regularINR,
    displayedOfferPriceINR: renewal ? plan.regularINR : plan.launchINR,
    campaignId: renewal ? null : monthly ? "launch-monthly" : "launch-1rs",
    viaBundle: false,
    scheduledChange: null,
    cancelAtPeriodEnd: false,
    launch: monthly
      ? { kind: "monthly", trialEndsAt: null, firstMonthEndsAt: null, regularFrom: null }
      : {
          kind: record.kind,
          trialEndsAt: renewal ? null : startMs,
          firstMonthEndsAt: renewal ? null : addMonth(startMs),
          regularFrom: renewal ? startMs : addMonth(startMs),
        },
  };
  return {
    uid: record.uid,
    app,
    course: beforeState.course,
    launchUsed: { ...beforeState.launchUsed, app: true },
    paidLaunchUsed: { ...beforeState.paidLaunchUsed, app: true },
    version: (beforeState.version || 0) + 1,
    updatedAt: now,
  };
}

/** How a Razorpay subscription webhook changes the entitlement (null = no change). */
export function launchWebhookChange({ event, sub, app, now = Date.now() }) {
  if (!app || app.subscriptionId !== sub?.id) return null;
  if (event === "subscription.charged") {
    const end = sub.current_end ? sub.current_end * 1000 : 0;
    return end > app.expiresAt ? { ...app, expiresAt: end, status: "active" } : null;
  }
  if (event === "subscription.cancelled") return { ...app, cancelAtPeriodEnd: true };
  if (event === "subscription.halted") return { ...app, status: "expired", expiresAt: Math.min(app.expiresAt, now) };
  return null;
}
