// The single source of every price, plan, feature and campaign setting on the site.
// Prices, plans and campaign definitions come from api/lib/catalog.json so frontend and backend never drift.
import catalogData from "../../api/lib/catalog.json";
import type { AppPlanId, BillingPeriod, Campaign, PlanProduct, OneTimeProduct, FeatureRow } from "./types";

/** Billing mode: "payments" uses Razorpay Checkout + /api/*; otherwise Paymentless Preview Mode. */
export const BILLING_MODE: "paymentless_preview" | "payments" =
  import.meta.env.VITE_BILLING_MODE === "payments" ? "payments" : "paymentless_preview";

/** Lock course lessons beyond the free introduction behind the course entitlement. */
export const COURSE_PAYWALL_ENABLED = true;

/** Days of access per billing period. Monthly is 30 days (documented in docs/PRICING_ARCHITECTURE.md). */
export const PERIOD_DAYS: Record<BillingPeriod, number> = catalogData.periodDays;

/** Full-course access length in days; null = no automatic expiry. */
export const COURSE_ACCESS_DAYS: number | null = catalogData.courseAccessDays;

export const FOUNDERS_CAMPAIGN: Campaign = catalogData.campaign;

/** Shown in the app plans; plan tiers are not tied to the app's strategy modes. */
export const APP_PLANS: PlanProduct[] = catalogData.plans as PlanProduct[];

export const COURSE_PRODUCT: OneTimeProduct = catalogData.course as OneTimeProduct;

export const BUNDLE_PRODUCT: OneTimeProduct & { includes: { course: true; plan: AppPlanId; period: BillingPeriod } } =
  catalogData.bundle as OneTimeProduct & { includes: { course: true; plan: AppPlanId; period: BillingPeriod } };

/** Lessons open to every signed-in learner (the Free Introduction); everything else needs the course entitlement. */
export const FREE_LESSONS = ["V00", "T01", "T02"] as const;

/**
 * Feature rows for the plan cards and the comparison table. `status` keeps the page honest:
 * "available" works today; "app_rollout" depends on the XORA app, which enables it when it is ready;
 * "proposed" is a planned allowance the trading engine does not enforce yet.
 */
export const PLAN_FEATURES: FeatureRow[] = [
  { id: "binance", label: "Binance integration",
    values: { starter: "None (trade manually on Binance with XORA signals)", trader: "Direct 1-device Binance sync, auto-import & 1-click orders", pro: "Full Binance API 24/7 live auto-trading" },
    status: "app_rollout", note: "Activating a plan never starts a live trade; live trading turns on only when the XORA app supports and authorises it." },
  { id: "execution", label: "Trade execution mode",
    values: { starter: "Signals analysis only (manual execution outside app)", trader: "1-click manual orders & Active Trade Cockpit", pro: "24/7 automated order execution" },
    status: "app_rollout" },
  { id: "concurrent", label: "Live auto-trade capacity",
    values: { starter: "Not included (signals & demo only)", trader: "Not included (manual & auto-imported live trades)", pro: "Full engine concurrency (unthrottled for Net PnL)" },
    status: "app_rollout", note: "XORA targets higher Net PnL via asymmetric Risk-to-Reward rather than capped trade counts." },
  { id: "safety", label: "Risk and protection controls",
    values: { starter: "Pre-trade signal levels & demo risk controls", trader: "Auto-import protection, Confirmed SL, Trailing Profit & Re-enable Zones", pro: "Automated SL/TP, Trailing Exit, Profit Chase & emergency kill-switch" },
    status: "app_rollout", note: "Every plan has protections that fit how it trades." },
  { id: "analysis", label: "AI market analysis",
    values: { starter: "3-engine signals (Matched Patterns, XORA AI & Forecast AI)", trader: "3-engine signals + Live Support Carousel & Trade Replay", pro: "Full 3-engine signals + Pro Mode ML filters on dedicated compute" },
    status: "app_rollout" },
  { id: "monitoring", label: "Market monitoring capacity",
    values: { starter: "Standard (Market Pulse & Moving Now radar)", trader: "Extended (custom watchlists, fast refresh)", pro: "Maximum (full USDT-M futures scanning, tick-level)" },
    status: "app_rollout" },
  { id: "demo", label: "Full Demo trading (Beginner, Pro & Advanced modes)", values: { starter: true, trader: true, pro: true }, status: "available" },
  { id: "seats", label: "Infrastructure & availability",
    values: { starter: "Shared cloud", trader: "Priority cloud sync", pro: "Limited seats · Dedicated execution resources" },
    status: "available" },
  { id: "support", label: "Support", values: { starter: "Email", trader: "Priority email", pro: "Priority email + 1-on-1 API onboarding call" }, status: "available" },
];

/** What the course products contain (drawn from the real course: see courseData.ts). */
export const COURSE_FEATURES = {
  free: ["Welcome video and the first lessons (V00, T01, T02)", "Glossary of trading terms", "Progress saved to your account"],
  full: [
    "All animated video lessons and checkpoints, including Phase 6 · XORA Intelligence",
    "Voiceover on the welcome video, lessons T01–T23 and CP1; English and Malayalam subtitles throughout",
    "Slides, notes, hands-on practice and quizzes for every lesson",
    "Checkpoints A and B with explained answers",
    "Lifetime access during preview (no automatic expiry)",
  ],
};

export const PLAN_ORDER: AppPlanId[] = ["starter", "trader", "pro"];
