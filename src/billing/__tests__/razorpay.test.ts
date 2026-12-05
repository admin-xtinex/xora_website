import crypto from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { APP_PLANS, BUNDLE_PRODUCT, COURSE_PRODUCT } from "../catalog";
import {
  applyPaidSubscriptionAction,
  buildPaidFulfillment,
  CATALOG,
  normalizeState,
  quoteProduct,
  validateCheckoutRequest,
} from "../../../api/lib/entitlements.mjs";
import { createRazorpayOrder, verifyCheckoutSignature, verifyWebhookSignature } from "../../../api/lib/razorpay.mjs";

const T0 = Date.parse("2026-12-05T07:30:00Z");

describe("razorpay signature & order helpers", () => {
  it("verifies valid checkout signatures and rejects mismatches", () => {
    const secret = "test_secret_123";
    const orderId = "order_abc";
    const paymentId = "pay_xyz";
    const signature = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");

    expect(verifyCheckoutSignature({ orderId, paymentId, signature, secret })).toBe(true);
    expect(verifyCheckoutSignature({ orderId, paymentId: "pay_other", signature, secret })).toBe(false);
    expect(verifyCheckoutSignature({ orderId, paymentId, signature: "bad", secret })).toBe(false);
  });

  it("verifies valid webhook signatures and rejects tampered payloads", () => {
    const secret = "whsec_test_123";
    const rawBody = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: { id: "pay_1" } } } });
    const signature = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");

    expect(verifyWebhookSignature({ rawBody, signature, secret })).toBe(true);
    expect(verifyWebhookSignature({ rawBody: rawBody + " ", signature, secret })).toBe(false);
  });

  it("creates a Razorpay order in paise and enforces minimum 100 paise", async () => {
    const createMock = vi.fn().mockResolvedValue({ id: "order_1", amount: 79900, currency: "INR" });
    const order = await createRazorpayOrder({
      keyId: "rzp_test_key",
      keySecret: "rzp_test_sec",
      amountInr: 799,
      receipt: "rcpt_1",
      notes: { uid: "u1" },
      client: { orders: { create: createMock } },
    });
    expect(order.id).toBe("order_1");
    expect(createMock).toHaveBeenCalledWith({
      amount: 79900,
      currency: "INR",
      receipt: "rcpt_1",
      notes: { uid: "u1" },
    });

    await expect(
      createRazorpayOrder({
        keyId: "rzp_test_key",
        keySecret: "rzp_test_sec",
        amountInr: 0,
        receipt: "rcpt_0",
        client: { orders: { create: createMock } },
      }),
    ).rejects.toThrow(/at least 100 paise/);
  });
});

describe("server-side catalog, quotes, and paid fulfillment", () => {
  it("keeps frontend catalog in exact sync with api/lib/catalog.json", () => {
    expect(APP_PLANS).toEqual(CATALOG.plans);
    expect(COURSE_PRODUCT).toEqual(CATALOG.course);
    expect(BUNDLE_PRODUCT).toEqual(CATALOG.bundle);
  });

  it("computes launch price for first paid period and regular price afterwards", () => {
    const first = quoteProduct({ productId: "trader", billingPeriod: "monthly", launchUsed: { app: false, course: false }, now: T0 });
    expect(first.price).toBe(3999);
    expect(first.launchApplied).toBe(true);

    const next = quoteProduct({ productId: "trader", billingPeriod: "monthly", launchUsed: { app: true, course: false }, now: T0 });
    expect(next.price).toBe(7999);
    expect(next.launchApplied).toBe(false);
  });

  it("allows purchasing a real plan even if user had a preview plan", () => {
    const previewState = normalizeState({
      app: {
        subscriptionId: "prev_1",
        planId: "pro",
        billingPeriod: "monthly",
        status: "active_preview",
        activatedAt: T0 - 1000,
        expiresAt: T0 + 29 * 86400000,
        isRealPurchase: false,
      },
      launchUsed: { app: true, course: false },
      version: 1,
    });
    const check = validateCheckoutRequest({ productId: "starter", billingPeriod: "monthly", currentState: previewState, now: T0 });
    expect(check.ok).toBe(true);
    expect(check.quote?.price).toBe(999);
  });

  it("fulfills bundle payment with proportional INR shares summing to expectedAmountINR", () => {
    const res = buildPaidFulfillment({
      order: {
        orderId: "order_bundle_1",
        uid: "u1",
        productId: "bundle",
        billingPeriod: null,
        expectedAmountINR: 1499,
        regularPriceINR: 9998,
        campaignId: "founders-launch",
      },
      paymentId: "pay_bundle_1",
      beforeState: normalizeState(undefined),
      now: T0,
      newId: (() => {
        let i = 0;
        return () => `sub_${++i}`;
      })(),
    });
    expect(res.outcome).toBe("bundle_activated");
    expect(res.records).toHaveLength(2);
    const total = res.records.reduce((acc: number, r: { amountCollected: number }) => acc + r.amountCollected, 0);
    expect(total).toBe(1499);
    expect(
      res.records.every(
        (r: { isRealPurchase: boolean; paymentStatus: string; activationSource: string }) =>
          r.isRealPurchase && r.paymentStatus === "paid" && r.activationSource === "payment",
      ),
    ).toBe(true);
    expect(res.nextEntitlementDoc.app?.planId).toBe("trader");
    expect(res.nextEntitlementDoc.course?.viaBundle).toBe(true);
  });

  it("supports cancel, keep_current, and schedule_downgrade on paid plans", () => {
    const paid = buildPaidFulfillment({
      order: {
        orderId: "order_pro_1",
        uid: "u1",
        productId: "pro",
        billingPeriod: "monthly",
        expectedAmountINR: 1599,
        regularPriceINR: 15999,
        campaignId: "founders-launch",
      },
      paymentId: "pay_pro_1",
      beforeState: normalizeState(undefined),
      now: T0,
      newId: () => "sub_pro_1",
    }).nextEntitlementDoc;

    const cancelled = applyPaidSubscriptionAction({ action: "cancel", beforeState: paid, now: T0 + 1000 });
    expect(cancelled.ok).toBe(true);
    expect(cancelled.nextEntitlementDoc.app?.cancelAtPeriodEnd).toBe(true);

    const resumed = applyPaidSubscriptionAction({ action: "keep_current", beforeState: cancelled.nextEntitlementDoc, now: T0 + 2000 });
    expect(resumed.ok).toBe(true);
    expect(resumed.nextEntitlementDoc.app?.cancelAtPeriodEnd).toBe(false);

    const downgraded = applyPaidSubscriptionAction({
      action: "schedule_downgrade",
      productId: "starter",
      billingPeriod: "weekly",
      beforeState: resumed.nextEntitlementDoc,
      now: T0 + 3000,
    });
    expect(downgraded.ok).toBe(true);
    expect(downgraded.nextEntitlementDoc.app?.scheduledChange).toEqual({ planId: "starter", billingPeriod: "weekly" });
  });
});
