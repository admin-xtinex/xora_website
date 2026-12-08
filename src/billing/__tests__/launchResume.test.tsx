// @vitest-environment jsdom
// "Start for ₹1" while signed out → sign in → back on Pricing the checkout for that plan opens by itself, once.
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../catalog", async (orig) => ({ ...(await orig<typeof import("../catalog")>()), BILLING_MODE: "payments" }));
vi.mock("@/auth/AuthProvider", () => ({
  useAuth: () => ({ enabled: true, ready: true, isAdmin: false, user: { uid: "u1", email: "a@b.c", name: "A" }, api: async () => ({ getIdToken: async () => "tok" }) }),
}));
vi.mock("../EntitlementProvider", () => ({ useEntitlements: () => ({ state: { app: null }, reload: () => {} }) }));
const checkout = vi.hoisted(() => vi.fn());
vi.mock("../razorpay", async (orig) => ({ ...(await orig<typeof import("../razorpay")>()), openRazorpaySubscriptionCheckout: checkout }));

import { CheckoutCancelledError } from "../razorpay";
import { savePendingLaunch, useLaunchOffer } from "../launch";

const CONFIG = {
  enabled: true,
  mode: "test",
  available: { starter: true, trader: true, pro: true },
  plans: {
    starter: { name: "XORA Essential", today: 1, trialDays: 7, firstMonth: 499, thenMonthly: 999, text: "" },
    trader: { name: "XORA Plus", today: 1, trialDays: 7, firstMonth: 999, thenMonthly: 2999, text: "" },
    pro: { name: "XORA Ultimate", today: 4999, trialDays: 0, firstMonth: 4999, thenMonthly: 4999, text: "" },
  },
};

function Pricing() {
  useLaunchOffer();
  return null;
}

let created: unknown[] = [];
beforeEach(() => {
  created = [];
  sessionStorage.clear();
  checkout.mockReset().mockRejectedValue(new CheckoutCancelledError());
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      const u = String(url);
      if (u.endsWith("/api/launch/config")) return new Response(JSON.stringify(CONFIG), { status: 200 });
      if (u.endsWith("/api/launch/mine")) return new Response(JSON.stringify({ items: [] }), { status: 200 });
      if (u.endsWith("/api/launch/create-subscription")) {
        created.push(JSON.parse(String(init?.body)));
        return new Response(JSON.stringify({ subscription_id: "sub_1", key_id: "rzp_test_x", product_name: "XORA Plus" }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Start for ₹1 after signing in", () => {
  it("opens the checkout for the plan they chose, on Pricing, once", async () => {
    history.replaceState(null, "", "/pricing");
    savePendingLaunch("trader");
    const { rerender } = render(<Pricing />);
    await waitFor(() => expect(checkout).toHaveBeenCalledTimes(1));
    expect(created).toEqual([{ tier: "trader" }]);
    rerender(<Pricing />);
    await new Promise((r) => setTimeout(r, 50));
    expect(checkout).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem("xora.pendingLaunch")).toBeNull();
  });

  it("does nothing on other pages or without a remembered plan", async () => {
    history.replaceState(null, "", "/dashboard");
    savePendingLaunch("starter");
    render(<Pricing />);
    await new Promise((r) => setTimeout(r, 100));
    expect(checkout).not.toHaveBeenCalled();
    cleanup();
    history.replaceState(null, "", "/pricing");
    sessionStorage.clear();
    render(<Pricing />);
    await new Promise((r) => setTimeout(r, 100));
    expect(checkout).not.toHaveBeenCalled();
  });
});
