// Loads Razorpay Standard Checkout (checkout.js) on demand and wraps payment modal events in a Promise.

export type RazorpaySuccess = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

type RazorpayInstance = {
  on: (event: string, handler: (res: { error?: { description?: string; reason?: string } }) => void) => void;
  open: () => void;
};

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

let scriptPromise: Promise<RazorpayConstructor> | null = null;

export function loadRazorpayScript(): Promise<RazorpayConstructor> {
  if (typeof window === "undefined") return Promise.reject(new Error("Razorpay Checkout requires a browser."));
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      s.async = true;
      s.onload = () => {
        if (window.Razorpay) resolve(window.Razorpay);
        else {
          scriptPromise = null;
          reject(new Error("Razorpay Checkout did not initialize."));
        }
      };
      s.onerror = () => {
        scriptPromise = null;
        reject(new Error("Could not load Razorpay Checkout. Check your connection and try again."));
      };
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

export class CheckoutCancelledError extends Error {
  constructor() {
    super("Payment cancelled. Nothing was charged.");
    this.name = "CheckoutCancelledError";
  }
}

export async function openRazorpayCheckout(opts: {
  keyId: string;
  orderId: string;
  amount: number;
  currency: string;
  productName: string;
  prefill?: { name?: string; email?: string };
}): Promise<RazorpaySuccess> {
  const Razorpay = await loadRazorpayScript();
  return new Promise((resolve, reject) => {
    let settled = false;
    const rzp = new Razorpay({
      key: opts.keyId,
      amount: opts.amount,
      currency: opts.currency,
      name: "XORA by XTINEX",
      description: opts.productName,
      order_id: opts.orderId,
      prefill: opts.prefill,
      theme: { color: "#00c8ff" },
      handler: (response: RazorpaySuccess) => {
        if (settled) return;
        settled = true;
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          reject(new CheckoutCancelledError());
        },
      },
    });
    rzp.on("payment.failed", (resp) => {
      if (settled) return;
      settled = true;
      reject(new Error(resp?.error?.description || "Payment failed. Please try again."));
    });
    rzp.open();
  });
}

export type RazorpaySubscriptionSuccess = {
  razorpay_payment_id: string;
  razorpay_subscription_id: string;
  razorpay_signature: string;
};

/** Razorpay Checkout for a subscription (the launch offer's ₹1 trial, or approving the monthly renewal). */
export async function openRazorpaySubscriptionCheckout(opts: {
  keyId: string;
  subscriptionId: string;
  productName: string;
  prefill?: { name?: string; email?: string };
}): Promise<RazorpaySubscriptionSuccess> {
  const Razorpay = await loadRazorpayScript();
  return new Promise((resolve, reject) => {
    let settled = false;
    const rzp = new Razorpay({
      key: opts.keyId,
      subscription_id: opts.subscriptionId,
      name: "XORA by XTINEX",
      description: opts.productName,
      prefill: opts.prefill,
      theme: { color: "#00c8ff" },
      handler: (response: RazorpaySubscriptionSuccess) => {
        if (settled) return;
        settled = true;
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          if (settled) return;
          settled = true;
          reject(new CheckoutCancelledError());
        },
      },
    });
    rzp.on("payment.failed", (resp) => {
      if (settled) return;
      settled = true;
      reject(new Error(resp?.error?.description || "Payment failed. Please try again."));
    });
    rzp.open();
  });
}
