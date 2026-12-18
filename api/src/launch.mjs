// HTTP endpoints for the XORA launch offer (option C):
//   POST /api/launch/create-subscription {tier}        ₹1 now, launch-month price on day 3 (one cycle)
//   POST /api/launch/verify {razorpay_*}               confirm a launch or renewal payment
//   POST /api/launch/renew {launchSubscriptionId}      regular plan, starts when the launch month ends
//   GET  /api/launch/config                            what is on offer (no secrets)
// Registered from src/index.mjs. Records live in Firestore "launchSubscriptions" until the shared Cosmos DB (Phase 2).
import { app } from "@azure/functions";
import { logFail } from "../lib/log.mjs";
import Razorpay from "razorpay";
import { getDb, verifyRequestUser } from "../lib/firebase.mjs";
import { normalizeState } from "../lib/entitlements.mjs";
import {
  LAUNCH,
  TIERS,
  buildLaunchEntitlementDoc,
  buildRenewalParams,
  buildSubscriptionParams,
  hasTrial,
  launchAvailability,
  launchEndsAtFrom,
  launchSchedule,
  launchWebhookChange,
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

const LIVE_SUB = new Set(["authenticated", "active", "pending"]);

/**
 * One plan at a time: once a new launch subscription is paid, cancel the user's other running ones so nobody is
 * charged twice (e.g. a Starter trial, then a Trader trial). A trial not yet charged ("authenticated") ends now;
 * a paid month ("active") runs to the end of its cycle.
 */
async function cancelOtherLaunchSubs(db, uid, keepId) {
  const snap = await db.collection(COLL).where("uid", "==", uid).get();
  const others = snap.docs.map((d) => d.data()).filter((r) => r.subscriptionId !== keepId && LIVE_SUB.has(r.status));
  if (!others.length) return;
  const rz = client();
  await Promise.all(others.map(async (r) => {
    try {
      const atCycleEnd = r.status === "active";
      const sub = await rz.subscriptions.cancel(r.subscriptionId, atCycleEnd);
      await db.collection(COLL).doc(r.subscriptionId).update({
        status: sub?.status || (atCycleEnd ? r.status : "cancelled"),
        replacedBy: keepId,
        cancelAtCycleEnd: atCycleEnd,
        updatedAt: Date.now(),
      });
    } catch (e) {
      console.error("[launch] could not cancel replaced subscription", r.subscriptionId, e?.error?.description || e?.message);
    }
  }));
}

/** Record a paid launch / renewal subscription as the user's plan (entitlements/{uid}), in one transaction. */
async function grantLaunchEntitlement(db, record, sub, paymentId) {
  const plan = LAUNCH.plans[record.tier];
  if (!plan) return;
  const entRef = db.collection("entitlements").doc(record.uid);
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(entRef);
    const beforeState = normalizeState(snap.data());
    // Never replace a different, still-running paid plan with an older launch record.
    const cur = beforeState.app;
    if (cur && cur.isRealPurchase && cur.subscriptionId !== record.subscriptionId && cur.expiresAt > Date.now() && record.kind === "launch" && cur.launch?.kind === "renewal") return;
    tx.set(entRef, buildLaunchEntitlementDoc({ record, sub, paymentId, plan, beforeState }));
  });
}

/** Razorpay subscription.* webhook for launch / renewal subscriptions. Called from the payments webhook. */
export async function handleLaunchWebhook(db, payload) {
  const event = payload?.event || "";
  const sub = payload?.payload?.subscription?.entity;
  if (!event.startsWith("subscription.") || !sub?.id) return false;
  const ref = db.collection(COLL).doc(sub.id);
  const snap = await ref.get();
  if (!snap.exists) return false;
  const record = snap.data();
  await ref.update({ status: sub.status, chargeAt: (sub.charge_at || 0) * 1000 || null, updatedAt: Date.now() });
  const paymentId = payload?.payload?.payment?.entity?.id || null;
  if (event === "subscription.authenticated" || event === "subscription.activated") {
    await grantLaunchEntitlement(db, record, sub, paymentId);
    if (record.kind !== "renewal") await cancelOtherLaunchSubs(db, record.uid, record.subscriptionId);
    return true;
  }
  const entRef = db.collection("entitlements").doc(record.uid);
  await db.runTransaction(async (tx) => {
    const e = await tx.get(entRef);
    const state = normalizeState(e.data());
    const next = launchWebhookChange({ event, sub, app: state.app });
    if (next) tx.set(entRef, { ...state, uid: record.uid, app: next, version: state.version + 1, updatedAt: Date.now() });
  });
  return true;
}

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
  handler: async (request, context) => {
    try {
      const user = await verifyRequestUser(request);
      if (!user) return json(401, { message: "Sign in to continue." });
      const body = await request.json().catch(() => null);
      const { keyId, keySecret } = keys();
      if (!keyId || !keySecret) return json(503, { message: "Payments are not configured." });

      const pick = resolveLaunchRequest({ tier: body?.tier, keyId });
      if (!pick.ok) return json(pick.status, { message: pick.message });

      // ₹1 trial: once per plan (Starter and Trader each). Pro (no trial): not while a Pro subscription is running.
      const db = getDb();
      const mine = (await db.collection(COLL).where("uid", "==", user.uid).get()).docs.map((d) => d.data());
      const sameTier = mine.filter((r) => r.kind !== "renewal" && r.tier === body.tier);
      if (hasTrial(pick.plan) && sameTier.some((r) => USED.has(r.status))) {
        return json(409, { message: `You have already used the ₹1 trial for ${pick.plan.name}.` });
      }
      if (!hasTrial(pick.plan) && sameTier.some((r) => LIVE_SUB.has(r.status))) {
        return json(409, { message: `You already have ${pick.plan.name}.` });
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
        startAt: params.start_at ? params.start_at * 1000 : now,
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
      logFail(context, "launch-create-subscription", err);
      return json(500, { message: err instanceof Error ? err.message : "Could not start the launch offer." });
    }
  },
});

app.http("launch-verify", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "launch/verify",
  handler: async (request, context) => {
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
      if (USED.has(sub.status)) {
        await grantLaunchEntitlement(db, { ...snap.data(), uid: user.uid }, sub, paymentId);
        if (snap.data().kind !== "renewal") await cancelOtherLaunchSubs(db, user.uid, subscriptionId);
      }
      return json(200, { ok: true, kind: snap.data().kind, status: sub.status, chargeAt: (sub.charge_at || 0) * 1000 || null });
    } catch (err) {
      logFail(context, "launch-verify", err);
      return json(500, { message: err instanceof Error ? err.message : "Could not confirm the payment." });
    }
  },
});

app.http("launch-renew", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "launch/renew",
  handler: async (request, context) => {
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
      if (!hasTrial(pick.plan)) return json(409, { message: `${pick.plan.name} renews every month on its own.` });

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
      logFail(context, "launch-renew", err);
      return json(500, { message: err instanceof Error ? err.message : "Could not set up the renewal." });
    }
  },
});

app.http("launch-mine", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "launch/mine",
  handler: async (request, context) => {
    try {
      const user = await verifyRequestUser(request);
      if (!user) return json(401, { message: "Sign in to continue." });
      const db = getDb();
      let snap = await db.collection(COLL).where("uid", "==", user.uid).get();
      // Refresh records still marked "created" from Razorpay: the ₹1 may have been paid without our verify call
      // or webhook landing (e.g. UPI Autopay approved in the bank app). At most 5 recent ones, per visit.
      const stale = snap.docs
        .map((d) => d.data())
        .filter((r) => r.status === "created" && Date.now() - (r.createdAt || 0) < 14 * 24 * 3600 * 1000)
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        .slice(0, 5);
      if (stale.length) {
        const rz = client();
        await Promise.all(stale.map(async (r) => {
          try {
            const sub = await rz.subscriptions.fetch(r.subscriptionId);
            if (sub.status && sub.status !== r.status) {
              await db.collection(COLL).doc(r.subscriptionId).update({ status: sub.status, chargeAt: (sub.charge_at || 0) * 1000 || null, updatedAt: Date.now() });
            }
          } catch { /* keep the stored status */ }
        }));
        snap = await db.collection(COLL).where("uid", "==", user.uid).get();
      }
      // Self-heal: a paid launch / renewal that is not yet the user's plan (missed verify or webhook).
      try {
        const paid = snap.docs.map((d) => d.data()).filter((r) => USED.has(r.status)).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
        if (paid) {
          const ent = normalizeState((await db.collection("entitlements").doc(user.uid).get()).data());
          if (ent.app?.subscriptionId !== paid.subscriptionId && !(ent.app?.launch?.kind === "renewal" && paid.kind === "launch")) {
            const sub = await client().subscriptions.fetch(paid.subscriptionId);
            if (USED.has(sub.status)) await grantLaunchEntitlement(db, paid, sub, paid.authPaymentId || null);
          }
        }
      } catch { /* the list below still loads */ }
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
      logFail(context, "launch-mine", err);
      return json(500, { message: err instanceof Error ? err.message : "Could not load your launch offer." });
    }
  },
});
