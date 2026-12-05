import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const CATALOG = JSON.parse(fs.readFileSync(path.join(__dirname, "catalog.json"), "utf8"));

const DAY = 86400000;

export function getPlan(planId) {
  const plan = CATALOG.plans.find((p) => p.planId === planId);
  if (!plan) throw new Error(`Unknown plan: ${planId}`);
  return plan;
}

export function campaignActive(campaign = CATALOG.campaign, now = Date.now()) {
  if (!campaign.enabled) return false;
  if (campaign.startsAt && now < Date.parse(campaign.startsAt)) return false;
  if (campaign.endsAt && now >= Date.parse(campaign.endsAt)) return false;
  return true;
}

export function quotePair(pair, { campaign = CATALOG.campaign, now = Date.now(), launchUsed = false } = {}) {
  const launchApplied =
    campaignActive(campaign, now) && !(campaign.firstPeriodOnly && launchUsed) && pair.launch < pair.regular;
  const price = launchApplied ? pair.launch : pair.regular;
  return {
    regular: pair.regular,
    price,
    launchApplied,
    campaignId: launchApplied ? campaign.id : null,
  };
}

export function quoteProduct({ productId, billingPeriod, launchUsed = { app: false, course: false }, now = Date.now() }) {
  if (productId === "course") {
    return {
      ...quotePair(CATALOG.course, { now, launchUsed: !!launchUsed.course }),
      productName: CATALOG.course.name,
    };
  }
  if (productId === "bundle") {
    return {
      ...quotePair(CATALOG.bundle, { now, launchUsed: false }),
      productName: CATALOG.bundle.name,
    };
  }
  const plan = getPlan(productId);
  if (billingPeriod !== "weekly" && billingPeriod !== "monthly") {
    throw new Error("billingPeriod must be 'weekly' or 'monthly'.");
  }
  return {
    ...quotePair(plan.prices[billingPeriod], { now, launchUsed: !!launchUsed.app }),
    productName: `${plan.planName} (${billingPeriod})`,
  };
}

function toMillis(v) {
  if (v == null) return null;
  if (typeof v === "number") return v;
  if (typeof v?.toMillis === "function") return v.toMillis();
  return null;
}

export function normalizeState(doc) {
  if (!doc) {
    return {
      app: null,
      course: null,
      launchUsed: { app: false, course: false },
      paidLaunchUsed: { app: false, course: false },
      version: 0,
    };
  }
  const app = doc.app
    ? {
        ...doc.app,
        activatedAt: toMillis(doc.app.activatedAt) ?? 0,
        expiresAt: toMillis(doc.app.expiresAt) ?? 0,
      }
    : null;
  const course = doc.course
    ? {
        ...doc.course,
        activatedAt: toMillis(doc.course.activatedAt) ?? 0,
        expiresAt: toMillis(doc.course.expiresAt),
      }
    : null;
  return {
    app,
    course,
    launchUsed: { app: !!doc.launchUsed?.app, course: !!doc.launchUsed?.course },
    paidLaunchUsed: { app: !!doc.paidLaunchUsed?.app, course: !!doc.paidLaunchUsed?.course },
    version: doc.version ?? 0,
  };
}

export function isPaidAppActive(app, now) {
  if (!app || !app.isRealPurchase) return false;
  if (app.status === "superseded") return false;
  return now < app.expiresAt;
}

export function isCourseActive(course, now) {
  return !!course && (course.expiresAt == null || now < course.expiresAt);
}

function comparePlans(a, b) {
  const ra = getPlan(a.planId).rank;
  const rb = getPlan(b.planId).rank;
  if (rb !== ra) return rb > ra ? 1 : -1;
  if (a.billingPeriod === b.billingPeriod) return 0;
  return b.billingPeriod === "monthly" ? 1 : -1;
}

/** Validate whether a checkout order can be created for this user and compute the authoritative INR quote. */
export function validateCheckoutRequest({ productId, billingPeriod, currentState, now = Date.now() }) {
  if (!["starter", "trader", "pro", "course", "bundle"].includes(productId)) {
    return { ok: false, status: 400, outcome: "blocked", message: "Unknown product." };
  }
  if ((productId === "starter" || productId === "trader" || productId === "pro") && billingPeriod !== "weekly" && billingPeriod !== "monthly") {
    return { ok: false, status: 400, outcome: "blocked", message: "Choose weekly or monthly billing." };
  }

  const paidCourseActive = isCourseActive(currentState.course, now) && !!currentState.course?.isRealPurchase;
  const paidAppActive = isPaidAppActive(currentState.app, now);

  if (productId === "course") {
    if (paidCourseActive) {
      return { ok: false, status: 409, outcome: "already_owned", message: "You already have the complete Futures Edge course." };
    }
  } else if (productId === "bundle") {
    const { plan, period } = CATALOG.bundle.includes;
    if (paidAppActive) {
      if (getPlan(currentState.app.planId).rank > getPlan(plan).rank) {
        return {
          ok: false,
          status: 409,
          outcome: "blocked",
          message: `You already have ${getPlan(currentState.app.planId).planName}. Get the course on its own instead, so your plan is not replaced.`,
        };
      }
      if (currentState.app.planId === plan && currentState.app.billingPeriod === period) {
        return {
          ok: false,
          status: 409,
          outcome: "blocked",
          message: paidCourseActive
            ? "You already have everything in the Starter Pack."
            : `You already have ${getPlan(plan).planName} (monthly). Get the course on its own instead.`,
        };
      }
    }
  } else if (paidAppActive) {
    const cur = currentState.app;
    const dir = comparePlans(cur, { planId: productId, billingPeriod });
    const name = getPlan(productId).planName;
    if (dir === 0) {
      if (cur.cancelAtPeriodEnd || cur.scheduledChange) {
        return {
          ok: false,
          status: 409,
          outcome: "use_action",
          action: "keep_current",
          message: `${name} (${billingPeriod}) can be resumed without a new charge.`,
        };
      }
      return { ok: false, status: 409, outcome: "already_active", message: `${name} (${billingPeriod}) is already active.` };
    }
    if (dir < 0) {
      return {
        ok: false,
        status: 409,
        outcome: "use_action",
        action: "schedule_downgrade",
        message: `${name} (${billingPeriod}) is a downgrade and can be scheduled for period end without charging now.`,
      };
    }
  }

  const quote = quoteProduct({
    productId,
    billingPeriod,
    launchUsed: currentState.paidLaunchUsed,
    now,
  });
  return { ok: true, quote };
}

function makePaidMarkers({ amountCollected, orderId, paymentId }) {
  return {
    activationSource: "payment",
    paymentStatus: "paid",
    amountCollected,
    isRealPurchase: true,
    provider: "razorpay",
    providerOrderId: orderId,
    providerPaymentId: paymentId,
  };
}

/** Pure fulfillment builder used inside the Firestore transaction on payment verify / webhook. */
export function buildPaidFulfillment({ order, paymentId, beforeState, now = Date.now(), newId = () => crypto.randomUUID() }) {
  const { uid, productId, billingPeriod, expectedAmountINR, regularPriceINR, campaignId, orderId } = order;
  const records = [];
  const updates = [];
  let nextApp = beforeState.app;
  let nextCourse = beforeState.course;
  const nextPaidLaunch = { ...beforeState.paidLaunchUsed };
  const nextLaunch = { ...beforeState.launchUsed };
  let outcome = "activated";
  let message = "";

  const paidCourseActive = isCourseActive(beforeState.course, now) && !!beforeState.course?.isRealPurchase;
  const prevApp = beforeState.app;
  const prevAppLive = prevApp && prevApp.status !== "superseded" && now < prevApp.expiresAt;

  if (productId === "course") {
    const subId = newId();
    const rec = {
      ...makePaidMarkers({ amountCollected: expectedAmountINR, orderId, paymentId }),
      subscriptionId: subId,
      userId: uid,
      planId: "course",
      productType: "course",
      purchasedProductId: "course",
      bundleId: null,
      billingPeriod: null,
      status: "active",
      activatedAt: now,
      expiresAt: CATALOG.courseAccessDays == null ? null : now + CATALOG.courseAccessDays * DAY,
      regularPriceINR,
      displayedOfferPriceINR: expectedAmountINR,
      campaignId: campaignId || null,
      createdAt: now,
      updatedAt: now,
    };
    records.push(rec);
    nextCourse = {
      ...makePaidMarkers({ amountCollected: expectedAmountINR, orderId, paymentId }),
      subscriptionId: subId,
      activatedAt: now,
      expiresAt: rec.expiresAt,
      regularPriceINR: rec.regularPriceINR,
      displayedOfferPriceINR: rec.displayedOfferPriceINR,
      campaignId: rec.campaignId,
      viaBundle: false,
    };
    nextPaidLaunch.course = true;
    nextLaunch.course = true;
    outcome = "course_activated";
    message = "The complete Futures Edge course is unlocked.";
  } else if (productId === "bundle") {
    const bundleId = newId();
    const { plan, period } = CATALOG.bundle.includes;
    const courseShare = paidCourseActive
      ? 0
      : Math.round((expectedAmountINR * CATALOG.course.regular) / CATALOG.bundle.regular);
    const planShare = expectedAmountINR - courseShare;

    if (!paidCourseActive) {
      const courseSubId = newId();
      const cRec = {
        ...makePaidMarkers({ amountCollected: courseShare, orderId, paymentId }),
        subscriptionId: courseSubId,
        userId: uid,
        planId: "course",
        productType: "course",
        purchasedProductId: "bundle",
        bundleId,
        billingPeriod: null,
        status: "active",
        activatedAt: now,
        expiresAt: CATALOG.courseAccessDays == null ? null : now + CATALOG.courseAccessDays * DAY,
        regularPriceINR: CATALOG.course.regular,
        displayedOfferPriceINR: courseShare,
        campaignId: campaignId || null,
        createdAt: now,
        updatedAt: now,
      };
      records.push(cRec);
      nextCourse = {
        ...makePaidMarkers({ amountCollected: courseShare, orderId, paymentId }),
        subscriptionId: courseSubId,
        activatedAt: now,
        expiresAt: cRec.expiresAt,
        regularPriceINR: cRec.regularPriceINR,
        displayedOfferPriceINR: cRec.displayedOfferPriceINR,
        campaignId: cRec.campaignId,
        viaBundle: true,
      };
    }

    const planSubId = newId();
    const pRec = {
      ...makePaidMarkers({ amountCollected: planShare, orderId, paymentId }),
      subscriptionId: planSubId,
      userId: uid,
      planId: plan,
      productType: "app_subscription",
      purchasedProductId: "bundle",
      bundleId,
      billingPeriod: period,
      status: "active",
      activatedAt: now,
      expiresAt: now + CATALOG.periodDays[period] * DAY,
      regularPriceINR: getPlan(plan).prices[period].regular,
      displayedOfferPriceINR: planShare,
      campaignId: campaignId || null,
      createdAt: now,
      updatedAt: now,
    };
    records.push(pRec);
    nextApp = {
      ...makePaidMarkers({ amountCollected: planShare, orderId, paymentId }),
      subscriptionId: planSubId,
      planId: plan,
      billingPeriod: period,
      status: "active",
      activatedAt: now,
      expiresAt: pRec.expiresAt,
      regularPriceINR: pRec.regularPriceINR,
      displayedOfferPriceINR: pRec.displayedOfferPriceINR,
      campaignId: pRec.campaignId,
      viaBundle: true,
      scheduledChange: null,
      cancelAtPeriodEnd: false,
    };
    if (prevApp) {
      updates.push({ subscriptionId: prevApp.subscriptionId, status: prevAppLive ? "superseded" : "expired" });
    }
    nextPaidLaunch.app = true;
    nextPaidLaunch.course = true;
    nextLaunch.app = true;
    nextLaunch.course = true;
    outcome = "bundle_activated";
    message = "The Complete Starter Pack is active: the full course and one month of XORA Trader.";
  } else {
    const plan = getPlan(productId);
    const subId = newId();
    const rec = {
      ...makePaidMarkers({ amountCollected: expectedAmountINR, orderId, paymentId }),
      subscriptionId: subId,
      userId: uid,
      planId: productId,
      productType: "app_subscription",
      purchasedProductId: productId,
      bundleId: null,
      billingPeriod,
      status: "active",
      activatedAt: now,
      expiresAt: now + CATALOG.periodDays[billingPeriod] * DAY,
      regularPriceINR,
      displayedOfferPriceINR: expectedAmountINR,
      campaignId: campaignId || null,
      createdAt: now,
      updatedAt: now,
    };
    records.push(rec);
    nextApp = {
      ...makePaidMarkers({ amountCollected: expectedAmountINR, orderId, paymentId }),
      subscriptionId: subId,
      planId: productId,
      billingPeriod,
      status: "active",
      activatedAt: now,
      expiresAt: rec.expiresAt,
      regularPriceINR: rec.regularPriceINR,
      displayedOfferPriceINR: rec.displayedOfferPriceINR,
      campaignId: rec.campaignId,
      viaBundle: false,
      scheduledChange: null,
      cancelAtPeriodEnd: false,
    };
    if (prevApp && prevApp.status !== "superseded") {
      updates.push({ subscriptionId: prevApp.subscriptionId, status: prevAppLive ? "superseded" : "expired" });
    }
    const isUpgrade = !!prevAppLive && !!prevApp?.isRealPurchase && comparePlans(prevApp, { planId: productId, billingPeriod }) > 0;
    const isRenew = !prevAppLive && !!prevApp?.isRealPurchase;
    outcome = isUpgrade ? "upgraded" : isRenew ? "renewed" : "activated";
    message = isUpgrade
      ? `Upgraded to ${plan.planName} (${billingPeriod}).`
      : isRenew
        ? `${plan.planName} (${billingPeriod}) renewed.`
        : `${plan.planName} (${billingPeriod}) is active.`;
    nextPaidLaunch.app = true;
    nextLaunch.app = true;
  }

  return {
    outcome,
    message,
    nextEntitlementDoc: {
      uid,
      app: nextApp,
      course: nextCourse,
      launchUsed: nextLaunch,
      paidLaunchUsed: nextPaidLaunch,
      version: beforeState.version + 1,
      updatedAt: now,
    },
    records,
    updates,
    event: {
      type: `payment_${outcome}`,
      product: productId,
      detail: `${expectedAmountINR} INR via Razorpay (${paymentId})`,
    },
  };
}

/** Zero-charge subscription actions (cancel, keep_current, schedule_downgrade) for paid plans. */
export function applyPaidSubscriptionAction({ action, productId, billingPeriod, beforeState, now = Date.now() }) {
  const cur = beforeState.app;
  if (!cur || !cur.isRealPurchase || cur.status === "superseded" || now >= cur.expiresAt) {
    return { ok: false, status: 409, outcome: "blocked", message: "There is no active paid plan to update." };
  }

  if (action === "cancel") {
    if (cur.cancelAtPeriodEnd) {
      return { ok: true, outcome: "cancelled", message: "Your plan is already cancelled.", changed: false };
    }
    const nextApp = { ...cur, cancelAtPeriodEnd: true, scheduledChange: null, status: "cancelled" };
    return {
      ok: true,
      changed: true,
      outcome: "cancelled",
      message: `Cancelled. You keep access until ${new Date(cur.expiresAt).toLocaleDateString("en-IN")}.`,
      nextEntitlementDoc: { ...beforeState, app: nextApp, version: beforeState.version + 1, updatedAt: now },
      updates: [{ subscriptionId: cur.subscriptionId, status: "cancelled" }],
      event: { type: "sub_cancelled", product: cur.planId, detail: cur.billingPeriod },
    };
  }

  if (action === "keep_current") {
    if (!cur.cancelAtPeriodEnd && !cur.scheduledChange) {
      return { ok: false, status: 409, outcome: "blocked", message: "There is nothing to undo." };
    }
    const nextApp = { ...cur, cancelAtPeriodEnd: false, scheduledChange: null, status: "active" };
    return {
      ok: true,
      changed: true,
      outcome: "change_cleared",
      message: "Your current plan continues as before.",
      nextEntitlementDoc: { ...beforeState, app: nextApp, version: beforeState.version + 1, updatedAt: now },
      updates: [{ subscriptionId: cur.subscriptionId, status: "active" }],
      event: { type: "sub_change_cleared", product: cur.planId, detail: cur.billingPeriod },
    };
  }

  if (action === "schedule_downgrade") {
    if (!["starter", "trader", "pro"].includes(productId) || (billingPeriod !== "weekly" && billingPeriod !== "monthly")) {
      return { ok: false, status: 400, outcome: "blocked", message: "Invalid plan or billing period." };
    }
    if (comparePlans(cur, { planId: productId, billingPeriod }) >= 0) {
      return { ok: false, status: 409, outcome: "blocked", message: "Use checkout for upgrades or renewals." };
    }
    const nextApp = { ...cur, scheduledChange: { planId: productId, billingPeriod }, cancelAtPeriodEnd: false, status: "scheduled_change" };
    const name = getPlan(productId).planName;
    return {
      ok: true,
      changed: true,
      outcome: "scheduled_downgrade",
      message: `${name} (${billingPeriod}) is scheduled. Your current plan stays until ${new Date(cur.expiresAt).toLocaleDateString("en-IN")}.`,
      nextEntitlementDoc: { ...beforeState, app: nextApp, version: beforeState.version + 1, updatedAt: now },
      updates: [{ subscriptionId: cur.subscriptionId, status: "scheduled_change" }],
      event: { type: "sub_downgrade_scheduled", product: productId, detail: `${cur.planId} ${cur.billingPeriod} -> ${productId} ${billingPeriod}` },
    };
  }

  return { ok: false, status: 400, outcome: "blocked", message: `Unknown action: ${action}` };
}

export async function fulfillPaidOrder({ db, orderId, paymentId, amountPaise = null, expectedUid = null, now = Date.now() }) {
  const orderRef = db.collection("paymentOrders").doc(orderId);
  return db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) {
      const err = new Error(`Order ${orderId} was not found.`);
      err.status = 404;
      throw err;
    }
    const order = orderSnap.data();
    if (expectedUid && order.uid !== expectedUid) {
      const err = new Error("Order does not belong to the signed-in user.");
      err.status = 403;
      throw err;
    }
    if (order.status === "paid") {
      return {
        alreadyFulfilled: true,
        outcome: order.outcome || "activated",
        message: order.message || "Your XORA plan is already active.",
      };
    }
    if (amountPaise != null && Number(amountPaise) !== Math.round(order.expectedAmountINR * 100)) {
      const err = new Error(`Payment amount mismatch for order ${orderId}.`);
      err.status = 400;
      throw err;
    }

    const entRef = db.collection("entitlements").doc(order.uid);
    const entSnap = await tx.get(entRef);
    const beforeState = normalizeState(entSnap.data());
    const result = buildPaidFulfillment({
      order: { ...order, orderId },
      paymentId,
      beforeState,
      now,
    });

    tx.set(entRef, result.nextEntitlementDoc);
    for (const r of result.records) {
      tx.set(db.collection("subscriptions").doc(r.subscriptionId), r);
    }
    for (const u of result.updates) {
      tx.update(db.collection("subscriptions").doc(u.subscriptionId), { status: u.status, updatedAt: now });
    }
    tx.update(orderRef, {
      status: "paid",
      paymentId,
      outcome: result.outcome,
      message: result.message,
      fulfilledAt: now,
    });
    tx.set(db.collection("events").doc(), {
      uid: order.uid,
      email: order.email || "",
      type: result.event.type,
      lesson: result.event.product.slice(0, 8),
      detail: result.event.detail.slice(0, 200),
      at: now,
    });

    return { alreadyFulfilled: false, outcome: result.outcome, message: result.message };
  });
}

export async function runSubscriptionAction({ db, uid, email, action, productId, billingPeriod, now = Date.now() }) {
  const entRef = db.collection("entitlements").doc(uid);
  return db.runTransaction(async (tx) => {
    const entSnap = await tx.get(entRef);
    const beforeState = normalizeState(entSnap.data());
    const res = applyPaidSubscriptionAction({ action, productId, billingPeriod, beforeState, now });
    if (!res.ok || !res.changed) return res;

    tx.set(entRef, { ...res.nextEntitlementDoc, uid });
    for (const u of res.updates) {
      tx.update(db.collection("subscriptions").doc(u.subscriptionId), { status: u.status, updatedAt: now });
    }
    tx.set(db.collection("events").doc(), {
      uid,
      email: email || "",
      type: res.event.type,
      lesson: res.event.product.slice(0, 8),
      detail: res.event.detail.slice(0, 200),
      at: now,
    });
    return res;
  });
}
