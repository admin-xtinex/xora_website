import { useEffect } from "react";
import { BarChart3, BookOpen, CheckCircle2, CreditCard, Download, KeyRound, Lock, LogOut, Settings, Smartphone, Sparkles, UserRound } from "lucide-react";
import { useAuth } from "@/auth/AuthProvider";
import { linkClick, navigate } from "@/lib/router";
import { openTestDialog } from "@/lib/testing";
import { showToast } from "@/components/ui/Toast";
import { PLAN_FEATURES, PLAN_ORDER } from "@/billing/catalog";
import { useEntitlements } from "@/billing/EntitlementProvider";
import { LaunchStatus } from "@/billing/LaunchStatus";
import { fmtDate } from "@/billing/launch";
import { getPlan, inr } from "@/billing/pricing";
import { activePlan, appStatus } from "@/billing/subscriptions";
import type { AppPlanId } from "@/billing/types";
import "@/billing/pricing.css";
import "./dashboard.css";

const FE_ENABLED = import.meta.env.VITE_FUTURES_EDGE_ENABLED === "true";
const COURSE_PATH = FE_ENABLED ? "/learn/futures-edge" : "/course";

type LaunchInfo = { kind: "launch" | "renewal"; trialEndsAt: number | null; firstMonthEndsAt: number | null; regularFrom: number | null };

/** For each feature: what this plan gets, and the next plan that gets more (if any). */
export function featureLadder(planId: AppPlanId | null) {
  const idx = planId ? PLAN_ORDER.indexOf(planId) : -1;
  return PLAN_FEATURES.map((f) => {
    const mine = planId ? f.values[planId] : false;
    const better = PLAN_ORDER.slice(idx + 1).find((p) => f.values[p] !== false && f.values[p] !== mine);
    return { id: f.id, label: f.label, mine, upgradeTo: better ?? null, upgradeValue: better ? f.values[better] : null, best: f.values.pro };
  });
}

export function DashboardPage() {
  const { enabled, ready: authReady, user, api } = useAuth();
  const { ready, state } = useEntitlements();
  const now = Date.now();

  useEffect(() => { document.title = "Dashboard | XORA"; }, []);
  useEffect(() => {
    if (enabled && authReady && !user) navigate("/signin?next=" + encodeURIComponent("/dashboard"), true);
  }, [enabled, authReady, user]);

  if (!ready || (enabled && !user)) {
    return <main className="dash container"><p role="status" className="acc-who">Loading your dashboard…</p></main>;
  }

  const planId = activePlan(state, now);
  const plan = planId ? getPlan(planId) : null;
  const st = appStatus(state.app, now);
  const launch = (state.app as unknown as { launch?: LaunchInfo } | null)?.launch ?? null;
  const inTrial = !!(planId && launch?.kind === "launch" && launch.trialEndsAt && now < launch.trialEndsAt);
  const ladder = featureLadder(planId);
  const nextTier = planId ? PLAN_ORDER[PLAN_ORDER.indexOf(planId) + 1] ?? null : "starter";
  const first = (user?.name || "").trim().split(/\s+/)[0];

  const statusPill = !planId
    ? ["No plan yet", "off"]
    : inTrial
      ? [`Trial · until ${fmtDate(launch!.trialEndsAt)}`, "ok"]
      : st === "cancelled"
        ? [`Cancelled · access until ${fmtDate(state.app!.expiresAt)}`, "warn"]
        : st === "active_preview"
          ? ["Active · Preview", "ok"]
          : ["Active", "ok"];

  const signOut = async () => {
    try {
      await (await api()).signOutUser();
      navigate("/");
    } catch {
      showToast("Could not sign out. Please try again.", "error");
    }
  };

  return (
    <main className="dash container" id="main">
      <header className="dash-head">
        <div>
          <p className="pr-kicker">Dashboard</p>
          <h1>{first ? `Welcome, ${first}` : "Welcome to XORA"}</h1>
          {user ? <p className="acc-who">{user.email}</p> : null}
        </div>
        {nextTier ? (
          <a className="pr-buy dash-upgrade" href="/pricing" onClick={linkClick("/pricing")}>
            <Sparkles size={16} aria-hidden /> {planId ? `Upgrade to ${getPlan(nextTier).planName}` : "Choose a plan"}
          </a>
        ) : null}
      </header>

      <div className="dash-grid">
        {/* Your plan */}
        <section className="acc-card dash-plan" aria-labelledby="dash-plan">
          <h2 id="dash-plan">
            <CreditCard size={20} aria-hidden /> {plan ? plan.planName : "Your XORA plan"}
            <span className={`acc-pill ${statusPill[1]}`}>{statusPill[0]}</span>
          </h2>
          {plan && state.app ? (
            <dl className="acc-grid">
              {launch?.kind === "launch" ? (
                <>
                  <div><dt>Trial</dt><dd>₹1 until {fmtDate(launch.trialEndsAt)}</dd></div>
                  <div><dt>First month</dt><dd>{inr(state.app.displayedOfferPriceINR)} from {fmtDate(launch.trialEndsAt)}</dd></div>
                  <div><dt>Then</dt><dd>{inr(state.app.regularPriceINR)} / month from {fmtDate(launch.regularFrom)}, once you confirm</dd></div>
                </>
              ) : (
                <>
                  <div><dt>Billing</dt><dd>{inr(state.app.displayedOfferPriceINR)} / month</dd></div>
                  <div><dt>{st === "cancelled" ? "Access until" : "Renews"}</dt><dd>{fmtDate(state.app.expiresAt)}</dd></div>
                </>
              )}
            </dl>
          ) : (
            <p className="acc-who">
              You are on a free account. Try XORA Essential or XORA Plus for ₹1 for 7 days, or choose XORA Ultimate.
            </p>
          )}
          <div className="acc-actions">
            {plan ? (
              <a className="pr-buy pr-buy-ghost" href="/account/subscription" onClick={linkClick("/account/subscription")}>Manage subscription</a>
            ) : (
              <a className="pr-buy" href="/pricing" onClick={linkClick("/pricing")}>View plans</a>
            )}
          </div>
        </section>

        {/* What to do next */}
        <section className="acc-card dash-next" aria-labelledby="dash-next">
          <h2 id="dash-next"><CheckCircle2 size={20} aria-hidden /> What to do next</h2>
          <ol className="dash-steps">
            <li>
              <Smartphone size={18} aria-hidden />
              <div>
                <b>Install the XORA app</b>
                <span>Android, through Google Play closed testing.</span>
                <button type="button" className="dash-link" onClick={() => openTestDialog()}><Download size={14} aria-hidden /> Get the app</button>
              </div>
            </li>
            <li>
              <UserRound size={18} aria-hidden />
              <div>
                <b>Sign in to the app with {user?.email ?? "this email"}</b>
                <span>Use the same email as this website so your plan is recognised.</span>
              </div>
            </li>
            <li>
              <KeyRound size={18} aria-hidden />
              <div>
                {planId === "pro" || planId === "trader" ? (
                  <>
                    <b>Connect Binance in the app</b>
                    <span>{planId === "pro" ? "Ultimate unlocks 24/7 Binance auto-trading on dedicated resources." : "Plus connects 1 device directly to Binance for 1-click orders and auto-import."}</span>
                  </>
                ) : (
                  <>
                    <b>Analyze signals &amp; practise in Demo</b>
                    <span>{planId ? "Essential covers 3-engine AI signals and full Demo trading across all modes." : "Every plan includes full Demo trading."}</span>
                  </>
                )}
              </div>
            </li>
            <li>
              <BookOpen size={18} aria-hidden />
              <div>
                <b>Learn with Futures Edge</b>
                <span>The free introduction is open to every account.</span>
                <a className="dash-link" href={COURSE_PATH} onClick={linkClick(COURSE_PATH)}>Open the course</a>
              </div>
            </li>
          </ol>
        </section>

        {/* Trading overview */}
        <section className="acc-card dash-trades" aria-labelledby="dash-trades">
          <h2 id="dash-trades"><BarChart3 size={20} aria-hidden /> Trading overview</h2>
          <div className="dash-stats">
            <div><span>Trades executed by XORA</span><b>—</b></div>
            <div><span>Trades handled by XORA</span><b>—</b></div>
            <div><span>Net P&amp;L</span><b>—</b></div>
          </div>
          <p className="acc-who dash-note">
            Your numbers from the XORA app appear here once your app account and this website account are linked. That link is
            being built now; nothing is estimated in the meantime.
          </p>
        </section>

        {/* Plan features + upgrade */}
        <section className="acc-card dash-feats" aria-labelledby="dash-feats">
          <h2 id="dash-feats"><Sparkles size={20} aria-hidden /> {plan ? `What ${plan.planName} includes` : "What the plans include"}</h2>
          <ul className="dash-feat-list">
            {ladder.map((f) => (
              <li key={f.id} className={f.mine === false && planId ? "is-locked" : ""}>
                {f.mine === false && planId ? <Lock size={16} aria-hidden /> : <CheckCircle2 size={16} aria-hidden />}
                <div>
                  <b>{f.label}</b>
                  {typeof f.mine === "string" ? <span>{f.mine}</span> : f.mine === false && planId ? <span>Not on your plan</span> : null}
                  {planId && f.upgradeTo && typeof f.upgradeValue === "string" ? (
                    <a className="dash-upsell" href="/pricing" onClick={linkClick("/pricing")}>
                      Upgrade to {getPlan(f.upgradeTo).planName}: {f.upgradeValue}
                    </a>
                  ) : !planId ? (
                    typeof f.best === "string" ? (
                      <a className="dash-upsell" href="/pricing" onClick={linkClick("/pricing")}>Up to XORA Ultimate: {f.best}</a>
                    ) : (
                      <span>Included in every plan</span>
                    )
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          {nextTier ? (
            <div className="acc-actions">
              <a className="pr-buy" href="/pricing" onClick={linkClick("/pricing")}>
                {planId ? "Upgrade to use additional features" : "Choose a plan"}
              </a>
            </div>
          ) : null}
        </section>

        <div className="dash-wide"><LaunchStatus /></div>

        {/* Profile & settings */}
        <section className="acc-card dash-settings" aria-labelledby="dash-settings">
          <h2 id="dash-settings"><Settings size={20} aria-hidden /> Profile &amp; settings</h2>
          <dl className="acc-grid">
            <div><dt>Name</dt><dd>{user?.name || "—"}</dd></div>
            <div><dt>Email</dt><dd className="dash-break">{user?.email || "—"}</dd></div>
            <div><dt>Sign-in</dt><dd>{user?.provider === "google.com" ? "Google" : "Email and password"}</dd></div>
          </dl>
          <div className="acc-actions">
            <a className="pr-buy pr-buy-ghost" href="/account/subscription" onClick={linkClick("/account/subscription")}>Billing &amp; subscription</a>
            <button type="button" className="pr-buy pr-buy-ghost" onClick={signOut}><LogOut size={16} aria-hidden /> Sign out</button>
          </div>
          <p className="acc-who dash-note">
            To delete your account and data, see <a href="/account-deletion" onClick={linkClick("/account-deletion")}>account deletion</a>.
          </p>
        </section>
      </div>
    </main>
  );
}
