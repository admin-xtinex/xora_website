// HTTP endpoints for the XORA launch offer (₹1 for 3 days → launch-price first month → regular monthly).
// Registered from src/index.mjs. Records live in Firestore "launchSubscriptions" until the shared Cosmos DB (Phase 2).
import { app } from "@azure/functions";
import Razorpay from "razorpay";
import { getDb, verifyRequestUser } from "../lib/firebase.mjs";
import {
  LAUNCH,
  TIERS,
  buildSubscriptionParams,
  launchAvailability,
  launchSchedule,
  resolveLaunchRequest,
  verifySubscriptionSignature,
} from "../lib/launchTrial.mjs";

const json = (status, body) => ({ status, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
const keys = () => ({
  keyId: (process.env.RAZORPAY_KEY_ID || "").trim(),
  keySecret: (process.env.RAZORPAY_KEY_SECRET || "").trim(),
});
const rzpError = (e, fallback) => e?.error?.description || e?.message || fallback;
const HELD = new Set(["authenticated", "active", "pending"]);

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

      const pick = resolveLaunchRequest({ tier: body?.tier, method: body?.method, keyId });
      if (!pick.ok) return json(pick.status, { message: pick.message });

      // One launch offer per account.
      const db = getDb();
      const mine = await db.collection("launchSubscriptions").where("uid", "==", user.uid).get();
      if (mine.docs.some((d) => HELD.has(d.data().status))) {
        return json(409, { message: "You have already used the launch offer on this account." });
      }

      const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });
      const params = buildSubscriptionParams({ tier: body.tier, method: body.method, uid: user.uid, plan: pick.plan, offerId: pick.offerId });
      let sub;
      try {
        sub = await rzp.subscriptions.create(params);
      } catch (e) {
        return json(502, { message: rzpError(e, "Razorpay could not create the subscription."), razorpay: true });
      }

      const now = Date.now();
      await db.collection("launchSubscriptions").doc(sub.id).set({
        subscriptionId: sub.id,
        uid: user.uid,
        email: user.email || null,
        tier: body.tier,
        method: body.method,
        planId: pick.plan.planId,
        offerId: pick.offerId,
        status: sub.status || "created",
        startAt: params.start_at * 1000,
        createdAt: now,
        updatedAt: now,
      });

      return json(200, {
        subscription_id: sub.id,
        key_id: keyId,
        method: body.method,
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
      const { keyId, keySecret } = keys();
      if (!verifySubscriptionSignature({ subscriptionId, paymentId, signature, secret: keySecret })) {
        return json(400, { message: "Payment signature verification failed." });
      }
      const db = getDb();
      const ref = db.collection("launchSubscriptions").doc(subscriptionId);
      const snap = await ref.get();
      if (!snap.exists || snap.data().uid !== user.uid) return json(404, { message: "Subscription not found for this account." });

      const rzp = new Razorpay({ key_id: keyId, key_secret: keySecret });
      const sub = await rzp.subscriptions.fetch(subscriptionId);
      const now = Date.now();
      await ref.update({
        status: sub.status,
        authPaymentId: paymentId,
        trialEndsAt: (sub.start_at || sub.charge_at || 0) * 1000 || null,
        offerLinked: sub.offer_id || null,
        updatedAt: now,
      });
      return json(200, { ok: true, status: sub.status, trialEndsAt: (sub.start_at || sub.charge_at) * 1000, offer: sub.offer_id || null });
    } catch (err) {
      return json(500, { message: err instanceof Error ? err.message : "Could not confirm the payment." });
    }
  },
});
