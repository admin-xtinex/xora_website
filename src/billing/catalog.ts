// The single source of every price, plan, feature and campaign setting on the site.
// Components read prices only through src/billing/pricing.ts; never type a price anywhere else.
import type { AppPlanId, BillingPeriod, Campaign, PlanProduct, OneTimeProduct, FeatureRow } from "./types";

/** Paymentless Preview Mode: Buy Now grants a preview entitlement without any payment. Real billing replaces this later. */
export const BILLING_MODE: "paymentless_preview" | "payments" = "paymentless_preview";

/** Lock course lessons beyond the free introduction behind the course entitlement. */
export const COURSE_PAYWALL_ENABLED = true;

/** Days of access per billing period. Monthly is 30 days during preview (documented in docs/PRICING_ARCHITECTURE.md). */
export const PERIOD_DAYS: Record<BillingPeriod, number> = { weekly: 7, monthly: 30 };

/** Full-course access length in days; null = no automatic expiry (the preview policy). */
export const COURSE_ACCESS_DAYS: number | null = null;

export const FOUNDERS_CAMPAIGN: Campaign = {
  id: "founders-launch",
  name: "XORA FOUNDERS LAUNCH OFFER",
  headline: "Trade Smarter. Learn Better. Launch for Less.",
  label: "Founders launch price",
  description: "Launch prices for the first period of any plan, the complete course and the Starter Pack.",
  enabled: true,
  // No launch date has been fixed yet: leave both null until it is. A countdown appears only when endsAt is set.
  startsAt: null,
  endsAt: null,
  // Intended: 30 days or the first 100 paying customers. Only real, verified payments may count toward the cap,
  // so it stays inactive while the site runs in Paymentless Preview Mode.
  customerCap: 100,
  customerCapActive: false,
  firstPeriodOnly: true,
};

/** Shown in the app plans; plan tiers are not tied to the app's strategy modes. */
export const APP_PLANS: PlanProduct[] = [
  {
    planId: "starter",
    planName: "XORA Starter",
    productType: "app_subscription",
    tagline: "For beginners and paper traders.",
    rank: 1,
    // Founders launch: 90% off the first period.
    prices: { weekly: { regular: 599, launch: 59 }, monthly: { regular: 1999, launch: 199 } },
    concurrentTrades: 0,
    displayOrder: 1,
    enabled: true,
    campaignId: "founders-launch",
  },
  {
    planId: "trader",
    planName: "XORA Trader",
    productType: "app_subscription",
    tagline: "For active manual and alert traders.",
    rank: 2,
    prices: { weekly: { regular: 2399, launch: 239 }, monthly: { regular: 7999, launch: 799 } },
    concurrentTrades: 5,
    displayOrder: 2,
    enabled: true,
    campaignId: "founders-launch",
    recommended: true,
  },
  {
    planId: "pro",
    planName: "XORA Pro",
    productType: "app_subscription",
    tagline: "For full-automation futures traders.",
    rank: 3,
    prices: { weekly: { regular: 4799, launch: 479 }, monthly: { regular: 15999, launch: 1599 } },
    concurrentTrades: 10,
    displayOrder: 3,
    enabled: true,
    campaignId: "founders-launch",
  },
];

export const COURSE_PRODUCT: OneTimeProduct = {
  productId: "course",
  name: "Complete XORA Futures Edge",
  productType: "course",
  regular: 1999,
  launch: 999,
  enabled: true,
  campaignId: "founders-launch",
};

export const BUNDLE_PRODUCT: OneTimeProduct & { includes: { course: true; plan: AppPlanId; period: BillingPeriod } } = {
  productId: "bundle",
  name: "XORA Complete Starter Pack",
  productType: "bundle",
  // Course regular ₹1,999 + Trader monthly regular ₹7,999. Launch: below course ₹999 + Trader ₹799 bought separately.
  regular: 9998,
  launch: 1499,
  enabled: true,
  campaignId: "founders-launch",
  includes: { course: true, plan: "trader", period: "monthly" },
};

/** Lessons open to every signed-in learner (the Free Introduction); everything else needs the course entitlement. */
export const FREE_LESSONS = ["V00", "T01", "T02"] as const;

/**
 * Feature rows for the plan cards and the comparison table. `status` keeps the page honest:
 * "available" works today; "app_rollout" depends on the XORA app, which enables it when it is ready;
 * "proposed" is a planned allowance the trading engine does not enforce yet.
 */
export const PLAN_FEATURES: FeatureRow[] = [
  { id: "binance", label: "Binance integration",
    values: { starter: "None (standalone app only)", trader: "Read-only alert and manual sync (no auto-execution)", pro: "Full Binance API auto-trading" },
    status: "app_rollout", note: "Activating a plan never starts a live trade; live trading turns on only when the XORA app supports and authorises it." },
  { id: "execution", label: "Trade execution mode",
    values: { starter: "Simulated / guided demo only", trader: "AI trade signals + 1-click manual confirmation", pro: "24/7 automated order execution" },
    status: "app_rollout" },
  { id: "concurrent", label: "Concurrent auto-trades",
    values: { starter: "Not applicable (demo slots only)", trader: "Manual tracking (up to 5 active alerts)", pro: "Up to 10 concurrent auto-trades" },
    status: "proposed", note: "Proposed limits; the trading engine does not enforce them yet." },
  { id: "safety", label: "Risk and protection controls",
    values: { starter: "Demo stop-loss simulator", trader: "Real-time SL/TP alerts and manual emergency exit", pro: "Automated SL/TP, trailing exit and emergency kill-switch" },
    status: "app_rollout", note: "Every plan has protections that fit how it trades." },
  { id: "analysis", label: "AI market analysis",
    values: { starter: "Standard (basic P1–P6 pattern alerts)", trader: "Higher (multi-layer pattern + volume and trend score)", pro: "Highest (real-time low-latency execution engine)" },
    status: "app_rollout" },
  { id: "monitoring", label: "Market monitoring capacity",
    values: { starter: "Standard (major pairs, delayed refresh)", trader: "Extended (custom watchlists, fast refresh)", pro: "Maximum (full USDT-M futures scanning, tick-level)" },
    status: "app_rollout" },
  { id: "demo", label: "Guided demo trading and learning features", values: { starter: true, trader: true, pro: true }, status: "available" },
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
