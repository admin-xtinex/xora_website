import { describe, expect, it } from "vitest";
import { APP_PLANS, BUNDLE_PRODUCT, COURSE_PRODUCT, FOUNDERS_CAMPAIGN, PERIOD_DAYS } from "../catalog";
import { bundleQuote, campaignActive, campaignRemainingMs, courseQuote, inr, planQuote, quote } from "../pricing";

const approved = {
  starter: { weekly: [599, 59], monthly: [2999, 999] },
  trader: { weekly: [2399, 239], monthly: [7999, 3999] },
  pro: { weekly: [4799, 479], monthly: [19999, 8999] },
} as const;

describe("catalogue", () => {
  it("has the approved regular and launch prices for every plan and period", () => {
    for (const [id, periods] of Object.entries(approved)) {
      const plan = APP_PLANS.find((p) => p.planId === id)!;
      for (const [period, [regular, launch]] of Object.entries(periods)) {
        expect(plan.prices[period as "weekly"]).toEqual({ regular, launch });
      }
    }
  });
  it("has the course and bundle prices", () => {
    expect([COURSE_PRODUCT.regular, COURSE_PRODUCT.launch]).toEqual([1999, 999]);
    expect([BUNDLE_PRODUCT.regular, BUNDLE_PRODUCT.launch]).toEqual([9998, 1499]);
    expect(BUNDLE_PRODUCT.regular).toBe(COURSE_PRODUCT.regular + APP_PLANS.find((p) => p.planId === "trader")!.prices.monthly.regular);
  });
  it("recommends Trader only, and uses 7 / 30 day periods", () => {
    expect(APP_PLANS.filter((p) => p.recommended).map((p) => p.planId)).toEqual(["trader"]);
    expect(PERIOD_DAYS).toEqual({ weekly: 7, monthly: 30 });
  });
  it("starts with no launch dates and the customer cap inactive (no payments yet)", () => {
    expect(FOUNDERS_CAMPAIGN.startsAt).toBeNull();
    expect(FOUNDERS_CAMPAIGN.endsAt).toBeNull();
    expect(FOUNDERS_CAMPAIGN.customerCapActive).toBe(false);
  });
});

describe("quotes and savings", () => {
  it("shows the launch price with savings while the offer runs", () => {
    expect(planQuote("trader", "monthly")).toEqual({ regular: 7999, price: 3999, launchApplied: true, savings: 4000, savingsPct: 50 });
    expect(planQuote("starter", "monthly")).toMatchObject({ price: 999, savings: 2000, savingsPct: 67 });
    expect(planQuote("pro", "monthly")).toMatchObject({ price: 8999, savings: 11000, savingsPct: 55 });
    expect(planQuote("starter", "weekly")).toMatchObject({ price: 59, savings: 540, savingsPct: 90 });
    expect(planQuote("pro", "weekly")).toMatchObject({ price: 479, savings: 4320, savingsPct: 90 });
    expect(courseQuote()).toMatchObject({ price: 999, savings: 1000, savingsPct: 50 });
    expect(bundleQuote()).toMatchObject({ price: 1499, savings: 8499, savingsPct: 85 });
  });
  it("switches every price between weekly and monthly", () => {
    expect(["starter", "trader", "pro"].map((p) => planQuote(p as "pro", "weekly").price)).toEqual([59, 239, 479]);
    expect(["starter", "trader", "pro"].map((p) => planQuote(p as "pro", "monthly").price)).toEqual([999, 3999, 8999]);
  });
  it("uses the regular price after the first period", () => {
    expect(planQuote("trader", "monthly", { launchUsed: true })).toMatchObject({ price: 7999, launchApplied: false, savings: 0 });
  });
  it("uses regular prices when the campaign is off, not started or over", () => {
    const off = { ...FOUNDERS_CAMPAIGN, enabled: false };
    const later = { ...FOUNDERS_CAMPAIGN, startsAt: "2099-01-01T00:00:00Z" };
    const over = { ...FOUNDERS_CAMPAIGN, startsAt: "2020-01-01T00:00:00Z", endsAt: "2020-01-31T00:00:00Z" };
    for (const c of [off, later, over]) {
      expect(campaignActive(c)).toBe(false);
      expect(quote({ regular: 2999, launch: 1999 }, { campaign: c })).toMatchObject({ price: 2999, launchApplied: false });
    }
  });
  it("counts down only when an end date is configured", () => {
    expect(campaignRemainingMs(FOUNDERS_CAMPAIGN)).toBeNull();
    const now = Date.parse("2026-11-01T00:00:00Z");
    const dated = { ...FOUNDERS_CAMPAIGN, startsAt: "2026-10-25T00:00:00Z", endsAt: "2026-11-24T00:00:00Z" };
    expect(campaignRemainingMs(dated, now)).toBe(23 * 86400000);
    expect(campaignActive(dated, Date.parse("2026-11-24T00:00:00Z"))).toBe(false);
  });
  it("formats rupees with Indian grouping", () => {
    expect(inr(4998)).toBe("₹4,998");
    expect(inr(100000)).toBe("₹1,00,000");
  });
});
