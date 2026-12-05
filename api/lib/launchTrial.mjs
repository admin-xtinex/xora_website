// XORA launch offer on Razorpay Subscriptions:
//   ₹1 now (3-day trial, collected as the subscription's upfront add-on)
//   → first month at the launch price (a one-cycle Razorpay subscription offer, per tier and payment method)
//   → the tier's regular monthly price (the Razorpay plan), until cancelled.
// Config: launch-config.json (Razorpay Test-mode plan and offer IDs). Pure helpers here; HTTP in src/launch.mjs.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LAUNCH = JSON.parse(fs.readFileSync(path.join(__dirname, "launch-config.json"), "utf8"));

export const TIERS = ["starter", "trader", "pro"];
export const METHODS = ["card", "upi"];

/** Which tier × method combinations can be sold right now (no secrets). */
export function launchAvailability(cfg = LAUNCH) {
  const out = {};
  for (const t of TIERS) {
    out[t] = {};
    for (const m of METHODS) out[t][m] = Boolean(cfg.enabled && cfg.plans?.[t]?.planId && cfg.offers?.[t]?.[m]);
  }
  return out;
}

/** Validate a request and pick plan + offer. Returns { ok, status, message } or { ok: true, plan, offerId }. */
export function resolveLaunchRequest({ tier, method, keyId = "", cfg = LAUNCH }) {
  if (!cfg.enabled) return { ok: false, status: 409, message: "The launch offer is not available right now." };
  if (!TIERS.includes(tier)) return { ok: false, status: 400, message: "Unknown plan." };
  if (!METHODS.includes(method)) return { ok: false, status: 400, message: "Choose UPI or Card." };
  const live = String(keyId).startsWith("rzp_live_");
  if (cfg.mode === "test" && live) {
    return { ok: false, status: 503, message: "Launch offer is configured for Razorpay Test mode only." };
  }
  const plan = cfg.plans[tier];
  const offerId = cfg.offers?.[tier]?.[method] || null;
  if (!plan?.planId) return { ok: false, status: 503, message: "This plan is not set up for subscriptions yet." };
  if (!offerId) {
    return { ok: false, status: 409, message: `The launch offer for ${plan.name} with ${method === "upi" ? "UPI" : "Card"} is not available yet.` };
  }
  return { ok: true, plan, offerId };
}

/** Body for POST /v1/subscriptions. startAt = now + trialDays (unix seconds). */
export function buildSubscriptionParams({ tier, method, uid, plan, offerId, cfg = LAUNCH, now = Date.now() }) {
  const startAt = Math.floor(now / 1000) + Math.round(cfg.trialDays * 24 * 3600);
  return {
    plan_id: plan.planId,
    total_count: cfg.totalCount,
    quantity: 1,
    customer_notify: 1,
    start_at: startAt,
    offer_id: offerId,
    addons: [{ item: { name: cfg.upfront.name, amount: cfg.upfront.amountPaise, currency: "INR" } }],
    notes: { uid, tier, method, offer: "launch-1rs-3d", launchINR: String(plan.launchINR), regularINR: String(plan.regularINR) },
  };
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
  return {
    today: cfg.upfront.amountPaise / 100,
    trialDays: cfg.trialDays,
    firstMonth: plan.launchINR,
    thenMonthly: plan.regularINR,
    text: `₹${cfg.upfront.amountPaise / 100} today for ${cfg.trialDays} days, then ₹${plan.launchINR.toLocaleString("en-IN")} for your first month, then ₹${plan.regularINR.toLocaleString("en-IN")}/month. Cancel anytime.`,
  };
}
