import { app } from "@azure/functions";
import { logFail } from "../lib/log.mjs";
import { getDb, verifyRequestUser } from "../lib/firebase.mjs";
import { createRazorpayOrder, verifyCheckoutSignature, verifyWebhookSignature } from "../lib/razorpay.mjs";
import { fulfillPaidOrder, normalizeState, runSubscriptionAction, validateCheckoutRequest } from "../lib/entitlements.mjs";
import { joinTesters, testersConfig } from "../lib/testers.mjs";
import { handleLaunchWebhook } from "./launch.mjs"; // XORA launch offer endpoints (/api/launch/*)

const json = (status, body) => ({
  status,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});

app.http("health", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "health",
  handler: async () =>
    json(200, {
      ok: true,
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      webhookConfigured: Boolean(process.env.RAZORPAY_WEBHOOK_SECRET),
    }),
});

app.http("create-order", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "create-order",
  handler: async (request, context) => {
    try {
      const user = await verifyRequestUser(request);
      if (!user) return json(401, { message: "Sign in to continue." });

      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") return json(400, { message: "Invalid request body." });

      const { productId, billingPeriod } = body;
      const db = getDb();
      const now = Date.now();
      const entSnap = await db.collection("entitlements").doc(user.uid).get();
      const currentState = normalizeState(entSnap.data());

      const check = validateCheckoutRequest({ productId, billingPeriod, currentState, now });
      if (!check.ok) {
        return json(check.status, { outcome: check.outcome, action: check.action, message: check.message });
      }

      const keyId = (process.env.RAZORPAY_KEY_ID || "").trim();
      const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
      const receipt = `xora_${user.uid.slice(0, 8)}_${now.toString(36)}`;
      const order = await createRazorpayOrder({
        keyId,
        keySecret,
        amountInr: check.quote.price,
        receipt,
        notes: {
          uid: user.uid,
          productId,
          billingPeriod: billingPeriod || "",
        },
      });

      await db.collection("paymentOrders").doc(order.id).set({
        orderId: order.id,
        uid: user.uid,
        email: user.email,
        productId,
        billingPeriod: billingPeriod || null,
        expectedAmountINR: check.quote.price,
        regularPriceINR: check.quote.regular,
        launchApplied: check.quote.launchApplied,
        campaignId: check.quote.campaignId,
        status: "created",
        createdAt: now,
      });

      return json(200, {
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        key_id: keyId,
        product_name: check.quote.productName,
        prefill: { name: user.name, email: user.email },
      });
    } catch (err) {
      logFail(context, "create-order", err);
      const status = typeof err?.status === "number" ? err.status : 500;
      return json(status, { message: err instanceof Error ? err.message : "Could not create payment order." });
    }
  },
});

app.http("verify-payment", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "verify-payment",
  handler: async (request, context) => {
    try {
      const user = await verifyRequestUser(request);
      if (!user) return json(401, { message: "Sign in to continue." });

      const body = await request.json().catch(() => null);
      const orderId = body?.razorpay_order_id;
      const paymentId = body?.razorpay_payment_id;
      const signature = body?.razorpay_signature;
      if (!orderId || !paymentId || !signature) {
        return json(400, { message: "Missing Razorpay payment confirmation fields." });
      }

      const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
      if (!verifyCheckoutSignature({ orderId, paymentId, signature, secret: keySecret })) {
        logFail(context, "verify-payment", Object.assign(new Error("Checkout signature mismatch"), { status: 400 }), { orderId });
        return json(400, { message: "Payment signature verification failed." });
      }

      const db = getDb();
      const res = await fulfillPaidOrder({ db, orderId, paymentId, expectedUid: user.uid });
      context.log(`[xora-api] verify-payment ok ${JSON.stringify({ orderId, outcome: res.outcome, alreadyFulfilled: !!res.alreadyFulfilled })}`);
      return json(200, { ok: true, ...res });
    } catch (err) {
      logFail(context, "verify-payment", err);
      const status = typeof err?.status === "number" ? err.status : 500;
      return json(status, { message: err instanceof Error ? err.message : "Payment verification failed." });
    }
  },
});

app.http("payments-webhook", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "payments/webhook",
  handler: async (request, context) => {
    try {
      const rawBody = await request.text();
      const signature = request.headers.get("x-razorpay-signature") || "";
      const secret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
      if (!verifyWebhookSignature({ rawBody, signature, secret })) {
        logFail(context, "payments-webhook", Object.assign(new Error("Webhook signature mismatch"), { status: 400 }), { secretSet: !!secret });
        return json(400, { message: "Invalid webhook signature." });
      }

      const payload = JSON.parse(rawBody);
      const event = payload?.event;
      const paymentEntity = payload?.payload?.payment?.entity;
      const orderEntity = payload?.payload?.order?.entity;
      const orderId = paymentEntity?.order_id || orderEntity?.id;
      const paymentId = paymentEntity?.id;
      const amountPaise = paymentEntity?.amount ?? orderEntity?.amount_paid ?? orderEntity?.amount;
      context.log(`[xora-api] payments-webhook received ${JSON.stringify({ event, orderId: orderId || null, paymentId: paymentId || null })}`);

      if (typeof event === "string" && event.startsWith("subscription.")) {
        await handleLaunchWebhook(getDb(), payload);
      } else if ((event === "payment.captured" || event === "order.paid") && orderId && paymentId) {
        const db = getDb();
        try {
          await fulfillPaidOrder({ db, orderId, paymentId, amountPaise });
        } catch (e) {
          // Subscription charges (launch offer) also send payment.captured / order.paid for Razorpay's own invoice
          // orders, which are not one-time orders of ours: acknowledge them instead of failing the webhook.
          if (e?.status !== 404) throw e;
        }
      } else if (event === "payment.failed" && orderId) {
        const db = getDb();
        const ref = db.collection("paymentOrders").doc(orderId);
        const snap = await ref.get();
        if (snap.exists && snap.data()?.status === "created") {
          await ref.update({
            status: "failed",
            lastError: paymentEntity?.error_description || "Payment failed",
            updatedAt: Date.now(),
          });
        }
      }

      return json(200, { received: true });
    } catch (err) {
      logFail(context, "payments-webhook", err);
      return json(500, { message: err instanceof Error ? err.message : "Webhook processing failed." });
    }
  },
});

app.http("subscription-action", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "subscription/action",
  handler: async (request, context) => {
    try {
      const user = await verifyRequestUser(request);
      if (!user) return json(401, { message: "Sign in to continue." });

      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") return json(400, { message: "Invalid request body." });

      const db = getDb();
      const res = await runSubscriptionAction({
        db,
        uid: user.uid,
        email: user.email,
        action: body.action,
        productId: body.productId,
        billingPeriod: body.billingPeriod,
      });
      if (!res.ok) return json(res.status || 400, { outcome: res.outcome, message: res.message });
      return json(200, res);
    } catch (err) {
      logFail(context, "subscription-action", err);
      return json(500, { message: err instanceof Error ? err.message : "Could not update subscription." });
    }
  },
});

// ── "Test the XORA app": Google Play closed testing (see api/lib/testers.mjs) ──
app.http("testers-config", {
  methods: ["GET"],
  authLevel: "anonymous",
  route: "testers/config",
  handler: async () => {
    const cfg = testersConfig();
    return {
      status: 200,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      // `missing` lists setting names only (never values), so a half-done setup is easy to spot.
      body: JSON.stringify({ enabled: cfg.enabled, googleClientId: cfg.enabled ? cfg.googleClientId : "", playUrl: cfg.playUrl, storeUrl: cfg.storeUrl, missing: cfg.missing }),
    };
  },
});

app.http("testers-join", {
  methods: ["POST"],
  authLevel: "anonymous",
  route: "testers/join",
  handler: async (request, context) => {
    const body = await request.json().catch(() => null);
    const res = await joinTesters(body);
    if (res.error) context.error("testers/join failed", res.error);
    else if (res.status === 200) context.log(`testers/join ${res.body.alreadyMember ? "existing" : "added"}`);
    return { status: res.status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(res.body) };
  },
});
