// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Payments mode, so the launch offer can show (Preview Mode never shows it).
vi.mock("../catalog", async (orig) => ({ ...(await orig<typeof import("../catalog")>()), BILLING_MODE: "payments" }));

import { AuthProvider } from "@/auth/AuthProvider";
import { EntitlementProvider } from "../EntitlementProvider";
import { PricingPage } from "../PricingPage";
import { fmtDate, launchCardFor, launchDates, launchUsed, trialUsedTiers, type LaunchConfig, type LaunchRecord } from "../launch";

const CONFIG = {
  enabled: true,
  mode: "test",
  available: { starter: true, trader: true, pro: true },
  plans: {
    starter: { name: "XORA Essential", today: 1, trialDays: 7, firstMonth: 499, thenMonthly: 999, text: "" },
    trader: { name: "XORA Plus", today: 1, trialDays: 7, firstMonth: 999, thenMonthly: 2999, text: "" },
    pro: { name: "XORA Ultimate", today: 4999, trialDays: 0, firstMonth: 4999, thenMonthly: 4999, wasMonthly: 14999, text: "" },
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

  it("₹1 for 7 days on Essential and Plus; Ultimate shows only ₹4,999 / month", async () => {
    renderPricing();
    expect(await screen.findAllByRole("button", { name: "Start for ₹1" })).toHaveLength(2);
    expect(screen.getByText(/Try XORA Essential \(Weekly\) or XORA Plus for ₹1 for 7 days/)).toBeTruthy();
    for (const [name, first, regular] of [["XORA Essential", "₹499", "₹999"], ["XORA Plus", "₹999", "₹2,999"]]) {
      const card = screen.getByRole("heading", { name }).closest("article") as HTMLElement;
      expect(within(card).getByText("for 7 days")).toBeTruthy();
      const d = launchDates(7);
      expect(within(card).getByText(`From ${fmtDate(d.firstMonthOn)}`)).toBeTruthy();
      expect(within(card).getByText(`From ${fmtDate(d.regularFrom)}`)).toBeTruthy();
      expect(within(card).getByText(/for your first month/).textContent).toContain(first);
      expect(within(card).getByText(/once you confirm/).textContent).toContain(regular);
    }
    const pro = screen.getByRole("heading", { name: "XORA Ultimate" }).closest("article") as HTMLElement;
    expect(within(pro).getByText("₹4,999")).toBeTruthy();
    expect(within(pro).getByText("₹14,999")).toBeTruthy();
    expect(within(pro).getByRole("button", { name: "Subscribe" })).toBeTruthy();
    // Nothing else about Ultimate's price: no trial, no first-month note, no ₹1.
    expect(within(pro).queryByText(/for 3 days|₹1\b|first month|Founders/)).toBeNull();
  });

  it("keeps the normal Buy Now when the offer is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    renderPricing();
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Buy Now" }).length).toBeGreaterThanOrEqual(3));
    expect(screen.queryByRole("button", { name: "Start for ₹1" })).toBeNull();
  });
});

describe("launchDates", () => {
  it("gives real calendar dates: 5 Dec → 8 Dec / 8 Jan (3 days) and 12 Dec / 12 Jan (7 days)", () => {
    const now = new Date(2026, 11, 5, 10, 0).getTime();
    expect(fmtDate(launchDates(3, now).firstMonthOn)).toBe(fmtDate(new Date(2026, 11, 8, 10, 0).getTime()));
    expect(fmtDate(launchDates(3, now).regularFrom)).toBe(fmtDate(new Date(2027, 0, 8, 10, 0).getTime()));
    expect(fmtDate(launchDates(7, now).firstMonthOn)).toBe(fmtDate(new Date(2026, 11, 12, 10, 0).getTime()));
    expect(fmtDate(launchDates(7, now).regularFrom)).toBe(fmtDate(new Date(2027, 0, 12, 10, 0).getTime()));
  });
});

describe("₹1 trial once per plan", () => {
  const rec = (tier: LaunchRecord["tier"], status: string): LaunchRecord => ({
    subscriptionId: `sub_${tier}`, kind: "launch", tier, status, startAt: null, chargeAt: null, renewalSubscriptionId: null, createdAt: 1,
  });
  it("a used Starter trial still leaves the Trader trial open", () => {
    const used = trialUsedTiers([rec("starter", "authenticated")]);
    expect(launchCardFor(CONFIG as LaunchConfig, "starter", used)).toBeNull();
    expect(launchCardFor(CONFIG as LaunchConfig, "trader", used)?.kind).toBe("trial");
  });
  it("Pro is always the monthly price, never a trial", () => {
    expect(launchCardFor(CONFIG as LaunchConfig, "pro", new Set())?.kind).toBe("monthly");
    expect(launchCardFor(CONFIG as LaunchConfig, "pro", new Set(["pro"]))?.kind).toBe("monthly");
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
