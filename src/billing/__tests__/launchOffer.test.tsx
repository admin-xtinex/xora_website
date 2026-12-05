// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Payments mode, so the launch offer can show (Preview Mode never shows it).
vi.mock("../catalog", async (orig) => ({ ...(await orig<typeof import("../catalog")>()), BILLING_MODE: "payments" }));

import { AuthProvider } from "@/auth/AuthProvider";
import { EntitlementProvider } from "../EntitlementProvider";
import { PricingPage } from "../PricingPage";
import { launchUsed, type LaunchRecord } from "../launch";

const CONFIG = {
  enabled: true,
  mode: "test",
  available: { starter: true, trader: true, pro: true },
  plans: {
    starter: { name: "XORA Starter", today: 1, trialDays: 7, firstMonth: 999, thenMonthly: 2999, text: "" },
    trader: { name: "XORA Trader", today: 1, trialDays: 7, firstMonth: 3999, thenMonthly: 7999, text: "" },
    pro: { name: "XORA Pro", today: 1, trialDays: 3, firstMonth: 8999, thenMonthly: 19999, text: "" },
  },
};

const renderPricing = () =>
  render(
    <AuthProvider>
      <EntitlementProvider>
        <PricingPage />
      </EntitlementProvider>
    </AuthProvider>,
  );

describe("launch offer on the pricing page", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).endsWith("/api/launch/config")) return new Response(JSON.stringify(CONFIG), { status: 200 });
        return new Response("{}", { status: 404 });
      }),
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("shows ₹1 for 7 days (Starter, Trader) or 3 days (Pro) and the full schedule on every plan", async () => {
    renderPricing();
    const buttons = await screen.findAllByRole("button", { name: "Start for ₹1" });
    expect(buttons).toHaveLength(3);
    expect(screen.getByText(/7 days on Starter and Trader, 3 days on Pro/)).toBeTruthy();
    for (const [name, days, first, regular] of [["XORA Starter", "7", "₹999", "₹2,999"], ["XORA Trader", "7", "₹3,999", "₹7,999"], ["XORA Pro", "3", "₹8,999", "₹19,999"]]) {
      const card = screen.getByRole("heading", { name }).closest("article") as HTMLElement;
      expect(within(card).getByText(`for ${days} days`)).toBeTruthy();
      expect(within(card).getByText(new RegExp(`Day ${days}`))).toBeTruthy();
      expect(within(card).getByText(/for your first month/).textContent).toContain(first);
      expect(within(card).getByText(/only after you approve it in one tap/).textContent).toContain(regular);
    }
  });

  it("keeps the normal Buy Now when the offer is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    renderPricing();
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Buy Now" }).length).toBeGreaterThanOrEqual(3));
    expect(screen.queryByRole("button", { name: "Start for ₹1" })).toBeNull();
  });
});

describe("launchUsed", () => {
  const rec = (status: string, kind: LaunchRecord["kind"] = "launch"): LaunchRecord => ({
    subscriptionId: "sub_1", kind, tier: "starter", status, startAt: null, chargeAt: null, renewalSubscriptionId: null, createdAt: 1,
  });
  it("counts the offer as used once the ₹1 is paid", () => {
    expect(launchUsed([rec("authenticated")])).toBe(true);
    expect(launchUsed([rec("completed")])).toBe(true);
  });
  it("does not count an unpaid link or a renewal", () => {
    expect(launchUsed([rec("created")])).toBe(false);
    expect(launchUsed([rec("active", "renewal")])).toBe(false);
    expect(launchUsed(null)).toBe(false);
  });
});
