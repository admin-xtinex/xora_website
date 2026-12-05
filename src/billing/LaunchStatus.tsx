import { Sparkles } from "lucide-react";
import { inr } from "./pricing";
import { fmtDate, useLaunchOffer, type LaunchRecord } from "./launch";

const DAY = 86400000;

const STATUS: Record<string, [string, "ok" | "warn" | "off"]> = {
  created: ["Waiting for the ₹1 payment", "warn"],
  authenticated: ["Trial active", "ok"],
  active: ["First month active", "ok"],
  pending: ["Payment retrying", "warn"],
  halted: ["Payment failed", "off"],
  completed: ["Launch month finished", "off"],
  cancelled: ["Cancelled", "off"],
  expired: ["Expired", "off"],
};

/** My Subscription: the launch offer (₹1 trial → launch-price month) and the one-tap monthly approval. */
export function LaunchStatus() {
  const { on, config, mine, pending, renew } = useLaunchOffer();
  if (!on || !mine?.length) return null;
  // The current launch subscription (a replaced or cancelled one is history, not the plan).
  const launch = mine.find((r) => r.kind === "launch" && r.status !== "cancelled" && r.status !== "expired");
  if (!launch) return null;
  const renewal: LaunchRecord | undefined = mine.find((r) => r.subscriptionId === launch.renewalSubscriptionId);
  const plan = config?.plans[launch.tier];
  // Plans without a trial (Pro) renew every month on their own: the plan card on the dashboard covers them.
  if (plan && plan.trialDays === 0) return null;
  const [label, tone] = STATUS[launch.status] ?? [launch.status, "off"];
  const firstCharge = launch.chargeAt ?? launch.startAt;
  const launchEnds = launch.startAt ? launch.startAt + 30 * DAY : null;
  const approved = renewal && ["authenticated", "active"].includes(renewal.status);
  const canRenew = ["authenticated", "active", "completed"].includes(launch.status) && !approved;

  return (
    <section className="acc-card" aria-labelledby="acc-launch">
      <h2 id="acc-launch">
        <Sparkles size={20} aria-hidden /> {plan?.name ?? "XORA"} · launch offer
        <span className={`acc-pill ${tone}`}>{label}</span>
      </h2>
      {plan ? (
        <dl className="acc-grid">
          <div><dt>Trial</dt><dd>₹{plan.today} · {plan.trialDays} days</dd></div>
          <div><dt>First month</dt><dd>{inr(plan.firstMonth)} on {fmtDate(firstCharge)}</dd></div>
          <div>
            <dt>After that</dt>
            <dd>{approved ? `${inr(plan.thenMonthly)} / month from ${fmtDate(renewal?.startAt)}` : `${inr(plan.thenMonthly)} / month once you approve it`}</dd>
          </div>
        </dl>
      ) : null}
      {canRenew && plan ? (
        <div className="acc-actions">
          <button type="button" className="pr-buy" disabled={!!pending} aria-busy={pending === "renew"} onClick={() => renew(launch.subscriptionId)}>
            {pending === "renew" ? "Opening checkout…" : `Continue at ${inr(plan.thenMonthly)} / month`}
          </button>
          <p className="acc-who">Starts {fmtDate(launchEnds)}, when your launch month ends. Nothing is charged before then.</p>
        </div>
      ) : null}
    </section>
  );
}
