// HTTP endpoints for the XORA launch offer (option C):
//   POST /api/launch/create-subscription {tier}        ₹1 now, launch-month price on day 3 (one cycle)
//   POST /api/launch/verify {razorpay_*}               confirm a launch or renewal payment
//   POST /api/launch/renew {launchSubscriptionId}      regular plan, starts when the launch month ends
//   GET  /api/launch/config                            what is on offer (no secrets)
// Registered from src/index.mjs. Records live in Firestore "launchSubscriptions" until the shared Cosmos DB (Phase 2).
import { app } from "@azure/functions";
import Razorpay from "razorpay";
import { getDb, verifyRequestUser } from "../lib/firebase.mjs";
import {
  LAUNCH,
  TIERS,
  buildRenewalParams,
  buildSubscriptionParams,
  launchAvailability,
  launchEndsAtFrom,
  launchSchedule,
  resolveLaunchRequest,
  verifySubscriptionSignature,
} from "../lib/launchTrial.mjs";

const json = (status, body) => ({ status, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const keys = () => ({
  keyId: (process.env.RAZORPAY_KEY_ID || "").trim(),
  keySecret: (process.env.RAZORPAY_KEY_SECRET || "").trim(),
});
const client = () => {
  const { keyId, keySecret } = keys();
  return new Razorpay({ key_id: keyId, key_secret: keySecret });
};
const rzpError = (e, fallback) => e?.error?.description || e?.message || fallback;
// A launch subscription the customer has paid ₹1 for (or that is running / finished) counts as "offer used".
const USED = new Set(["authenticated", "active", "pending", "completed", "halted"]);
const COLL = "launchSubscriptions";

app.http("launch-config", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "launch/config",
  handler: async () => {
    const plans = {};
    for (const t of TIERS) plans[t] = { name: LAUNCH.plans[t].name, ...launchSchedule(LAUNCH.plans[t]) };
    return json(200, { enabled: LAUNCH.enabled, mode: LAUNCH.mode, available: launchAvailability(), plans });
  },
});

app.http("launch-create-subscription", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "launch/create-subscription",
  handler: async (request) => {
    try {
      const user = await verifyRequestUser(request);
      if (!user) return json(401, { message: "Sign in to continue." });
      const body = await request.json().catch(() => null);
      const { keyId, keySecret } = keys();
      if (!keyId || !keySecret) return json(503, { message: "Payments are not configured." });

      const pick = resolveLaunchRequest({ tier: body?.tier, keyId });
      if (!pick.ok) return json(pick.status, { message: pick.message });

      // One launch offer per account.
      const db = getDb();
      const mine = await db.collection(COLL).where("uid", "==", user.uid).get();
      if (mine.docs.some((d) => d.data().kind !== "renewal" && USED.has(d.data().status))) {
        return json(409, { message: "You have already used the launch offer on this account." });
      }

      const params = buildSubscriptionParams({ tier: body.tier, uid: user.uid, plan: pick.plan });
      let sub;
      try {
        sub = await client().subscriptions.create(params);
      } catch (e) {
        return json(502, { message: rzpError(e, "Razorpay could not create the subscription."), razorpay: true });
      }

      const now = Date.now();
      await db.collection(COLL).doc(sub.id).set({
        subscriptionId: sub.id,
        kind: "launch",
        uid: user.uid,
        email: user.email || null,
        tier: body.tier,
        planId: pick.plan.launchPlanId,
        status: sub.status || "created",
        startAt: params.start_at * 1000,
        createdAt: now,
        updatedAt: now,
      });

      return json(200, {
        subscription_id: sub.id,
        key_id: keyId,
        product_name: `${pick.plan.name} · launch offer`,
        schedule: launchSchedule(pick.plan),
        prefill: { name: user.name, email: user.email },
      });
    } catch (err) {
      return json(500, { message: err instanceof Error ? err.message : "Could not start the launch offer." });
    }
  },
});

app.http("launch-verify", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "launch/verify",
  handler: async (request) => {
    try {
      const user = await verifyRequestUser(request);
      if (!user) return json(401, { message: "Sign in to continue." });
      const body = await request.json().catch(() => null);
      const subscriptionId = body?.razorpay_subscription_id;
      const paymentId = body?.razorpay_payment_id;
      const signature = body?.razorpay_signature;
      if (!verifySubscriptionSignature({ subscriptionId, paymentId, signature, secret: keys().keySecret })) {
        return json(400, { message: "Payment signature verification failed." });
      }
      const db = getDb();
      const ref = db.collection(COLL).doc(subscriptionId);
      const snap = await ref.get();
      if (!snap.exists || snap.data().uid !== user.uid) return json(404, { message: "Subscription not found for this account." });

      const sub = await client().subscriptions.fetch(subscriptionId);
      await ref.update({ status: sub.status, authPaymentId: paymentId, chargeAt: (sub.charge_at || 0) * 1000 || null, updatedAt: Date.now() });
      return json(200, { ok: true, kind: snap.data().kind, status: sub.status, chargeAt: (sub.charge_at || 0) * 1000 || null });
    } catch (err) {
      return json(500, { message: err instanceof Error ? err.message : "Could not confirm the payment." });
    }
  },
});

app.http("launch-renew", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "launch/renew",
  handler: async (request) => {
    try {
      const user = await verifyRequestUser(request);
      if (!user) return json(401, { message: "Sign in to continue." });
      const body = await request.json().catch(() => null);
      const { keyId } = keys();
      const db = getDb();
      const ref = db.collection(COLL).doc(String(body?.launchSubscriptionId || ""));
      const snap = await ref.get();
      if (!snap.exists || snap.data().uid !== user.uid || snap.data().kind === "renewal") {
        return json(404, { message: "Launch subscription not found for this account." });
      }
      const launch = snap.data();
      const pick = resolveLaunchRequest({ tier: launch.tier, keyId });
      if (!pick.ok) return json(pick.status, { message: pick.message });

      // Reuse a renewal that is already waiting or approved.
      if (launch.renewalSubscriptionId) {
        const r = await db.collection(COLL).doc(launch.renewalSubscriptionId).get();
        if (r.exists && r.data().status !== "cancelled" && r.data().status !== "expired") {
          return json(200, { subscription_id: launch.renewalSubscriptionId, key_id: keyId, status: r.data().status, reused: true });
        }
      }

      const rz = client();
      const launchSub = await rz.subscriptions.fetch(launch.subscriptionId);
      if (!USED.has(launchSub.status)) return json(409, { message: "Start the launch offer first; renewal opens after the ₹1 trial payment." });

      const params = buildRenewalParams({ tier: launch.tier, uid: user.uid, plan: pick.plan, launchEndsAt: launchEndsAtFrom(launchSub) });
      let sub;
      try {
        sub = await rz.subscriptions.create(params);
      } catch (e) {
        return json(502, { message: rzpError(e, "Razorpay could not create the renewal."), razorpay: true });
      }
      const now = Date.now();
      await db.collection(COLL).doc(sub.id).set({
        subscriptionId: sub.id,
        kind: "renewal",
        launchSubscriptionId: launch.subscriptionId,
        uid: user.uid,
        email: user.email || null,
        tier: launch.tier,
        planId: pick.plan.regularPlanId,
        status: sub.status || "created",
        startAt: params.start_at * 1000,
        createdAt: now,
        updatedAt: now,
      });
      await ref.update({ renewalSubscriptionId: sub.id, updatedAt: now });
      return json(200, {
        subscription_id: sub.id,
        key_id: keyId,
        product_name: `${pick.plan.name} · monthly`,
        startsAt: params.start_at * 1000,
        priceINR: pick.plan.regularINR,
      });
    } catch (err) {
      return json(500, { message: err instanceof Error ? err.message : "Could not set up the renewal." });
    }
  },
});

app.http("launch-mine", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "launch/mine",
  handler: async (request) => {
    try {
      const user = await verifyRequestUser(request);
      if (!user) return json(401, { message: "Sign in to continue." });
      const snap = await getDb().collection(COLL).where("uid", "==", user.uid).get();
      const items = snap.docs
        .map((d) => d.data())
        // Links created but never paid are noise for the customer.
        .filter((r) => r.status !== "created" || Date.now() - (r.createdAt || 0) < 30 * 60 * 1000)
        .map((r) => ({
          subscriptionId: r.subscriptionId,
          kind: r.kind || "launch",
          tier: r.tier,
          status: r.status,
          startAt: r.startAt ?? null,
          chargeAt: r.chargeAt ?? null,
          renewalSubscriptionId: r.renewalSubscriptionId ?? null,
          createdAt: r.createdAt ?? 0,
        }))
        .sort((a, b) => b.createdAt - a.createdAt);
      return json(200, { items });
    } catch (err) {
      return json(500, { message: err instanceof Error ? err.message : "Could not load your launch offer." });
    }
  },
});
