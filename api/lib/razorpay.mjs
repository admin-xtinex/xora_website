import crypto from "node:crypto";
import Razorpay from "razorpay";

function timingSafeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (!/^[0-9a-f]+$/i.test(a) || !/^[0-9a-f]+$/i.test(b)) return false;
  const bufA = Buffer.from(a.toLowerCase(), "hex");
  const bufB = Buffer.from(b.toLowerCase(), "hex");
  if (bufA.length === 0 || bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/** Verify Razorpay Checkout payment signature: HMAC-SHA256(order_id + "|" + payment_id, key_secret). */
export function verifyCheckoutSignature({ orderId, paymentId, signature, secret }) {
  if (!orderId || !paymentId || !signature || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  return timingSafeEqualHex(expected, signature);
}

/** Verify Razorpay Webhook signature: HMAC-SHA256(rawBody, webhook_secret). */
export function verifyWebhookSignature({ rawBody, signature, secret }) {
  if (typeof rawBody !== "string" || !signature || !secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(rawBody, "utf8").digest("hex");
  return timingSafeEqualHex(expected, signature);
}

/** Create an order via the official Razorpay Node SDK (minimum 100 paise = ₹1). */
export async function createRazorpayOrder({ keyId, keySecret, amountInr, receipt, notes = {}, client }) {
  if (!keyId || !keySecret) throw new Error("Razorpay API credentials are not configured.");
  const amountPaise = Math.round(Number(amountInr) * 100);
  if (!Number.isInteger(amountPaise) || amountPaise < 100) {
    const err = new Error(`Order amount must be at least 100 paise (received ${amountPaise}).`);
    err.status = 400;
    throw err;
  }
  const rzp = client ?? new Razorpay({ key_id: keyId, key_secret: keySecret });
  try {
    return await rzp.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: String(receipt).slice(0, 40),
      notes,
    });
  } catch (e) {
    const desc = e?.error?.description || e?.message || "Razorpay order creation failed.";
    const err = new Error(desc);
    err.status = 500;
    throw err;
  }
}
