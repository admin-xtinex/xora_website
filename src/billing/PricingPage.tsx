import { useEffect, useState } from "react";
import { Check, Clock, GraduationCap, Info, Minus, Package, ShieldAlert, Sparkles } from "lucide-react";
import { linkClick } from "@/lib/router";
import { APP_PLANS, BILLING_MODE, BUNDLE_PRODUCT, COURSE_FEATURES, COURSE_PRODUCT, FOUNDERS_CAMPAIGN, PLAN_FEATURES, PLAN_ORDER } from "./catalog";
import { useEntitlements } from "./EntitlementProvider";
import { fmtDate, isLaunchTier, launchCardFor, launchDates, useLaunchOffer } from "./launch";
import { activePlan, hasCourse } from "./subscriptions";
import { bundleQuote, campaignActive, campaignRemainingMs, courseQuote, getPlan, inr, periodLabel, planQuote } from "./pricing";
import type { ActivationRequest, BillingPeriod, FeatureRow, Quote } from "./types";
import "./pricing.css";

/** Show Weekly / Monthly toggle so Essential & Plus ₹1 7-day plans and Ultimate options are selectable. */
const SHOW_WEEKLY = true;

const STATUS_NOTE: Record<FeatureRow["status"], string> = {
  available: "",
  app_rollout: "Rolling out in the XORA app",
  proposed: "Proposed limit, not enforced yet",
};

function Price({ q, period }: { q: Quote; period?: BillingPeriod }) {
  return (
    <div className="pr-price">
      {q.launchApplied ? <s aria-label={`Regular price ${inr(q.regular)}`}>{inr(q.regular)}</s> : null}
      <b>{inr(q.price)}</b>
      {period ? <span>/ {periodLabel(period)}</span> : <span>one-time</span>}
      {q.launchApplied && q.savings > 0 ? <em>Save {inr(q.savings)} ({q.savingsPct}%)</em> : null}
    </div>
  );
}

function Countdown({ ms }: { ms: number }) {
  const d = Math.floor(ms / 86400000), h = Math.floor((ms % 86400000) / 3600000);
  return <span className="pr-countdown"><Clock size={14} aria-hidden /> Ends in {d} d {h} h</span>;
}

export function PricingPage() {
  const { buy, busy, state, mode } = useEntitlements();
  const launch = useLaunchOffer();
  const [period, setPeriod] = useState<BillingPeriod>("monthly");
  const [pending, setPending] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const now = Date.now();
  const offer = campaignActive(FOUNDERS_CAMPAIGN, now);
  const remaining = campaignRemainingMs(FOUNDERS_CAMPAIGN, now);
  const current = activePlan(state, now);
  const ownsCourse = hasCourse(state, now);

  useEffect(() => {
    document.title = "Pricing | XORA by XTINEX";
  }, []);

  const go = async (key: string, req: ActivationRequest) => {
    if (busy || pending) return;
    setPending(key);
    try {
      await buy(req);
    } finally {
      setPending(null);
    }
  };
  const cta = (key: string, req: ActivationRequest, label = "Buy Now") => (
    <button type="button" className="pr-buy" disabled={!!pending || busy} aria-busy={pending === key} onClick={() => go(key, req)}>
      {pending === key ? (BILLING_MODE === "payments" ? "Opening checkout…" : "Activating…") : label}
    </button>
  );
  const launchUsed = state.launchUsed;
  const courseQ = courseQuote({ launchUsed: launchUsed.course });
  const bundleQ = bundleQuote();

  return (
    <div className="pr">
      {/* A. Hero */}
      <section className="pr-hero container">
        <p className="pr-kicker">XORA Pricing</p>
        <h1>Power Your Trading with XORA</h1>
        <p className="pr-sub">AI Trading Intelligence. Automated Execution. One Platform.</p>
        {offer && !launch.anyTrial ? (
          <div className="pr-offer" role="note">
            <Sparkles size={18} aria-hidden />
            <div>
              <b>{FOUNDERS_CAMPAIGN.name}</b>
              <span>{FOUNDERS_CAMPAIGN.headline} Launch prices apply to your first period.</span>
            </div>
            {remaining != null ? <Countdown ms={remaining} /> : null}
          </div>
        ) : null}
        {launch.anyTrial ? (
          <div className="pr-offer pr-launch-hero" role="note">
            <Sparkles size={18} aria-hidden />
            <div>
              <b>LAUNCH &amp; WELCOME OFFER</b>
              <span>Try XORA Essential (Weekly) or XORA Plus for ₹1 for 7 days, then launch pricing on your first month.</span>
            </div>
          </div>
        ) : null}
        {BILLING_MODE === "paymentless_preview" ? (
          <p className="pr-preview" role="note">
            <Info size={16} aria-hidden />
            <span>
              <b>Preview Mode:</b> Buy Now activates your plan instantly. No payment is taken and no card or UPI details are asked for.
              {mode === "local" ? " (Local preview on this browser only: sign-in is not configured here.)" : ""}
            </span>
          </p>
        ) : null}
      </section>

      {/* B. Billing toggle + C. Plans */}
      <section className="container pr-plans-wrap" aria-labelledby="pr-plans">
        <div className="pr-plans-head">
          <h2 id="pr-plans">XORA app plans</h2>
          {SHOW_WEEKLY ? (<div className="pr-toggle" role="radiogroup" aria-label="Billing period">
            {(["weekly", "monthly"] as BillingPeriod[]).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={period === p} className={period === p ? "is-on" : ""} onClick={() => setPeriod(p)}>
                {p === "weekly" ? "Weekly" : "Monthly"}
              </button>
            ))}
          </div>) : null}
        </div>
        <div className="pr-plans">
          {[...APP_PLANS].filter((p) => p.enabled).sort((a, b) => a.displayOrder - b.displayOrder).map((plan) => {
            const q = planQuote(plan.planId, period, { launchUsed: launchUsed.app });
            const mine = current === plan.planId && state.app?.billingPeriod === period;
            const tier = isLaunchTier(plan.planId) ? plan.planId : null;
            const card = tier && period === "monthly" ? launchCardFor(launch.config, tier, launch.usedTiers) : null;
            const lp = card?.kind === "trial" ? card : null;
            const mp = card?.kind === "monthly" ? card : null;
            return (
              <article key={plan.planId} className={`pr-card${plan.recommended ? " is-rec" : ""}${expanded[plan.planId] ? " is-open" : ""}`} aria-labelledby={`plan-${plan.planId}`}>
                {plan.badge || (plan.recommended ? "Recommended" : null) ? (
                  <span className={`pr-badge${plan.planId === "pro" ? " pr-badge-limited" : ""}`}>{plan.badge ?? "Recommended"}</span>
                ) : null}
                <h3 id={`plan-${plan.planId}`}>{plan.planName}</h3>
                <p className="pr-tag">{plan.tagline}</p>
                {lp ? (
                  <div className="pr-trial" aria-label={`Launch offer: ₹${lp.today} for ${lp.trialDays} days`}>
                    <span className="pr-trial-tag">Launch offer</span>
                    <div className="pr-price">
                      <b>₹{lp.today}</b>
                      <span>for {lp.trialDays} days</span>
                    </div>
                    <ol className="pr-steps">
                      <li><b>Today</b> <span>₹{lp.today} for {lp.trialDays} days</span></li>
                      <li><b>From {fmtDate(launchDates(lp.trialDays, now).firstMonthOn)}</b> <span>{inr(lp.firstMonth)} for your first month <s>{inr(lp.thenMonthly)}</s></span></li>
                      <li><b>From {fmtDate(launchDates(lp.trialDays, now).regularFrom)}</b> <span>{inr(lp.thenMonthly)} / month, once you confirm</span></li>
                    </ol>
                  </div>
                ) : mp ? (
                  <div className="pr-price-block">
                    <div className="pr-price">
                      {mp.wasMonthly && mp.wasMonthly > mp.thenMonthly ? <s>{inr(mp.wasMonthly)}</s> : null}
                      <b>{inr(mp.thenMonthly)}</b>
                      <span>/ month</span>
                    </div>
                  </div>
                ) : (
                  <Price q={q} period={period} />
                )}
                {!lp && !mp && q.launchApplied ? <p className="pr-note">{FOUNDERS_CAMPAIGN.label} for your first {periodLabel(period)}; then {inr(q.regular)} / {periodLabel(period)}.</p> : null}
                {plan.allocationNote ? <p className="pr-note pr-allocation">{plan.allocationNote}</p> : null}
                <button type="button" className="pr-more-toggle" aria-expanded={!!expanded[plan.planId]} aria-controls={`feats-${plan.planId}`}
                  onClick={() => setExpanded((e) => ({ ...e, [plan.planId]: !e[plan.planId] }))}>
                  {expanded[plan.planId] ? "Hide details" : "More details"}
                </button>
                <ul className="pr-feats" id={`feats-${plan.planId}`}>
                  {PLAN_FEATURES.map((f) => {
                    const v = f.values[plan.planId];
                    if (v === false) return null;
                    return (
                      <li key={f.id}>
                        <Check size={16} aria-hidden />
                        <span>
                          {v === true ? f.label : `${f.label}: ${v}`}
                          {STATUS_NOTE[f.status] ? <small>{STATUS_NOTE[f.status]}</small> : null}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {mine ? (
                  <p className="pr-current">Your current plan</p>
                ) : mp && tier ? (
                  <>
                    <button type="button" className="pr-buy" disabled={!!launch.pending || !!pending || busy} aria-busy={launch.pending === tier} onClick={() => launch.start(tier)}>
                      {launch.pending === tier ? "Opening checkout…" : "Subscribe"}
                    </button>
                    <p className="pr-trial-fine">UPI Autopay or card. Cancel anytime from My Subscription.</p>
                  </>
                ) : lp && tier ? (
                  <>
                    <button type="button" className="pr-buy" disabled={!!launch.pending || !!pending || busy} aria-busy={launch.pending === tier} onClick={() => launch.start(tier)}>
                      {launch.pending === tier ? "Opening checkout…" : `Start for ₹${lp.today}`}
                    </button>
                    <p className="pr-trial-fine">UPI Autopay or card. Cancel anytime from My Subscription.</p>
                  </>
                ) : (
                  cta(plan.planId + period, { productId: plan.planId, billingPeriod: period })
                )}
              </article>
            );
          })}
        </div>
        <p className="pr-fine">
          All plans include full Demo trading across Beginner, Pro and Advanced modes. XORA Essential focuses on signal analysis; XORA Plus adds direct 1-device Binance integration; only XORA Ultimate runs 24/7 live auto-trading on dedicated resources (limited seats). Activating a plan never starts a live trade.
        </p>
      </section>

      {/* D. Course */}
      <section className="container pr-course" aria-labelledby="pr-course">
        <h2 id="pr-course"><GraduationCap size={22} aria-hidden /> XORA Futures Edge course</h2>
        <div className="pr-course-grid">
          <article className="pr-card pr-card-flat">
            <h3>Free Introduction</h3>
            <div className="pr-price"><b>{inr(0)}</b><span>free with an account</span></div>
            <ul className="pr-feats">
              {COURSE_FEATURES.free.map((f) => <li key={f}><Check size={16} aria-hidden /><span>{f}</span></li>)}
            </ul>
            <a className="pr-buy pr-buy-ghost" href="/learn/futures-edge" onClick={linkClick("/learn/futures-edge")}>Start free</a>
          </article>
          <article className="pr-card pr-card-flat">
            <h3>Complete XORA Futures Edge</h3>
            <Price q={courseQ} />
            <ul className="pr-feats">
              {COURSE_FEATURES.full.map((f) => <li key={f}><Check size={16} aria-hidden /><span>{f}</span></li>)}
            </ul>
            {ownsCourse ? (
              <a className="pr-buy pr-buy-ghost" href="/learn/futures-edge" onClick={linkClick("/learn/futures-edge")}>You have the course · Open it</a>
            ) : cta("course", { productId: "course" })}
          </article>
        </div>
      </section>

      {/* E. Bundle */}
      <section className="container" aria-labelledby="pr-bundle">
        <article className="pr-bundle">
          <div>
            <span className="pr-badge pr-badge-inline"><Package size={14} aria-hidden /> Launch bundle</span>
            <h2 id="pr-bundle">{BUNDLE_PRODUCT.name}</h2>
            <ul className="pr-feats">
              <li><Check size={16} aria-hidden /><span>Complete XORA Futures Edge course</span></li>
              <li><Check size={16} aria-hidden /><span>One month of XORA Plus</span></li>
              <li><Check size={16} aria-hidden /><span>Plus: direct 1-device Binance integration &amp; active trade protection <small>Rolling out in the XORA app</small></span></li>
              <li><Check size={16} aria-hidden /><span>Full Demo trading (Beginner, Pro &amp; Advanced modes)</span></li>
            </ul>
          </div>
          <div className="pr-bundle-buy">
            <Price q={bundleQ} />
            <p className="pr-note">
              Course regular {inr(COURSE_PRODUCT.regular)} + Plus monthly regular {inr(getPlan("trader").prices.monthly.regular)} = {inr(BUNDLE_PRODUCT.regular)}.
            </p>
            {cta("bundle", { productId: "bundle" }, "Buy the Starter Pack")}
          </div>
        </article>
      </section>

      {/* F. Comparison */}
      <section className="container" aria-labelledby="pr-compare">
        <h2 id="pr-compare">Compare plans</h2>
        <div className="pr-table-wrap" tabIndex={0} role="region" aria-label="Plan comparison, scrolls sideways on small screens">
          <table className="pr-table">
            <thead>
              <tr>
                <th scope="col">Feature</th>
                {PLAN_ORDER.map((id) => <th key={id} scope="col">{APP_PLANS.find((p) => p.planId === id)!.planName.replace("XORA ", "")}</th>)}
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row">Price per {periodLabel(period)}</th>
                {PLAN_ORDER.map((id) => {
                  const q = planQuote(id, period, { launchUsed: launchUsed.app });
                  return <td key={id}>{inr(q.price)}{q.launchApplied ? <small> regular {inr(q.regular)}</small> : null}</td>;
                })}
              </tr>
              {PLAN_FEATURES.map((f) => (
                <tr key={f.id}>
                  <th scope="row">{f.label}{STATUS_NOTE[f.status] ? <small>{STATUS_NOTE[f.status]}</small> : null}</th>
                  {PLAN_ORDER.map((id) => {
                    const v = f.values[id];
                    return <td key={id}>{v === true ? <Check size={18} aria-label="Included" /> : v === false ? <Minus size={18} aria-label="Not included" /> : v}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* G. FAQ */}
      <section className="container pr-faq" aria-labelledby="pr-faq">
        <h2 id="pr-faq">Questions</h2>
        {FAQ.filter(([q]) => BILLING_MODE === "paymentless_preview" || q !== "What is Preview Mode?").map(([q, a]) => (
          <details key={q}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </section>

      {/* H. Risk */}
      <section className="container">
        <div className="pr-risk" role="note">
          <ShieldAlert size={22} aria-hidden />
          <p>
            <b>Trading risk.</b> Crypto futures are high risk. XORA does not guarantee profitable trades, and auto-trading can make losses,
            including fast losses with leverage. Plans and the course are tools and education, not financial advice or a promise of income.
            Only trade money you can afford to lose.
          </p>
        </div>
      </section>
    </div>
  );
}

const FAQ: [string, string][] = [
  ["How long does a plan last?", "Weekly plans give 7 days of access and monthly plans 30 days, starting when you activate. Nothing renews by itself: when a period ends you can renew it from My Subscription."],
  ["Which plans include auto-trading?", "Live 24/7 Binance auto-trading is exclusive to XORA Ultimate. XORA Essential focuses on AI signals and market analysis so you can execute trades manually on Binance. XORA Plus connects directly to Binance on one device for 1-click manual trading, auto-import of manual Binance positions, and active protection—without live auto-trading. Full Demo trading (Beginner, Pro and Advanced modes) works on every tier. Activating a plan here never starts a live trade."],
  ["Why is XORA Ultimate priced at ₹14,999/month with limited seats?", "Unlike shared signal tools, XORA Ultimate allocates dedicated low-latency compute and execution resources for each trader's 24/7 Binance Futures live auto-trading pipeline—with unthrottled engine concurrency optimized for Net PnL. Seats are strictly limited to protect execution speed and reliability."],
  ["How does the ₹1 seven-day offer work?", "Under the Founders Launch Offer, new subscribers can try XORA Plus or XORA Essential (weekly) for 7 days at ₹1 (first period only). Later periods use the regular price."],
  ["What is Preview Mode?", "XORA is in its launch preview. Buy Now activates the plan, course or bundle immediately without any payment: no card, UPI or bank details are asked for and nothing is charged. Your activation is recorded as a preview, not as a purchase."],
  ["How long can I use the course?", "The complete Futures Edge course stays unlocked on your account during the preview, with no automatic expiry. The free introduction (welcome video and the first two lessons) is open to every signed-in learner. Your progress is kept whatever plan you choose."],
  ["Can I upgrade or downgrade?", "Yes. An upgrade (a higher plan, or weekly to monthly) starts straight away with a fresh period. A downgrade (a lower plan, or monthly to weekly) is scheduled for the end of your current period, so you keep what you have until then. Cancelling stops the next period; you keep access until the current one ends."],
  ["How does the Founders launch price work?", "Launch prices apply to your first period of an app plan, and once to the course and the Starter Pack. Later periods use the regular price unless the offer policy changes."],
  ["Is my money at risk?", "Trading always carries risk, and auto-trading can lose money. XORA gives analysis, education and tools; it does not guarantee results. Never share your exchange password, OTP or API secret with anyone."],
];
