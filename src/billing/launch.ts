// XORA launch & welcome offer on the site: ₹1 for 3 days → first month at the launch price → approve the
// regular monthly price in one tap. Server: api/src/launch.mjs. Shown only in payments mode, monthly billing.
import { useCallback, useEffect, useRef, useState } from "react";
import { useAuth } from "@/auth/AuthProvider";
import { navigate } from "@/lib/router";
import { signInFor } from "@/lib/redirects";
import { showToast } from "@/components/ui/Toast";
import { BILLING_MODE } from "./catalog";
import { CheckoutCancelledError, openRazorpaySubscriptionCheckout } from "./razorpay";
import { useEntitlements } from "./EntitlementProvider";

export type LaunchTier = "starter" | "trader" | "pro";
export type LaunchPlanInfo = { name: string; today: number; trialDays: number; firstMonth: number; thenMonthly: number; wasMonthly?: number; text: string };
export type LaunchConfig = { enabled: boolean; mode: string; available: Record<LaunchTier, boolean>; plans: Record<LaunchTier, LaunchPlanInfo> };
export type LaunchRecord = {
  subscriptionId: string;
  kind: "launch" | "renewal";
  tier: LaunchTier;
  status: string;
  startAt: number | null;
  chargeAt: number | null;
  renewalSubscriptionId: string | null;
  createdAt: number;
};

/** Statuses that mean the ₹1 was paid (or the plan is running / done): the offer is used. */
export const USED_STATUSES = new Set(["authenticated", "active", "pending", "completed", "halted"]);

export const isLaunchTier = (id: string): id is LaunchTier => id === "starter" || id === "trader" || id === "pro";

export const fmtDate = (ms: number | null | undefined) =>
  ms ? new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

/** Calendar dates for a customer starting now: first-month charge after the trial, regular price a month later. */
export function launchDates(trialDays: number, now = Date.now()) {
  const firstMonth = new Date(now + trialDays * 86400000);
  const regular = new Date(firstMonth);
  regular.setMonth(regular.getMonth() + 1);
  return { firstMonthOn: firstMonth.getTime(), regularFrom: regular.getTime() };
}

/** Plans whose ₹1 trial this customer has already used (the trial is once per plan: Starter and Trader each). */
export function trialUsedTiers(records: LaunchRecord[] | null) {
  return new Set((records ?? []).filter((r) => r.kind === "launch" && USED_STATUSES.has(r.status)).map((r) => r.tier));
}

/** True when the customer has used the ₹1 trial on any plan (kept for older callers). */
export function launchUsed(records: LaunchRecord[] | null) {
  return trialUsedTiers(records).size > 0;
}

/** What a plan card shows: the ₹1 trial (Starter, Trader), the monthly launch price (Pro), or nothing (offer not available / trial used). */
export function launchCardFor(config: LaunchConfig | null, tier: LaunchTier, usedTiers: Set<string>): (LaunchPlanInfo & { kind: "trial" | "monthly" }) | null {
  if (!config?.available[tier]) return null;
  const p = config.plans[tier];
  if (p.trialDays > 0) return usedTiers.has(tier) ? null : { ...p, kind: "trial" };
  return { ...p, kind: "monthly" };
}

async function postJson<T>(url: string, token: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Firebase-Auth": token },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as T & { message?: string };
  if (!res.ok) throw new Error(data.message || "Something went wrong. Please try again.");
  return data;
}

/** Launch offer config + the signed-in customer's launch records, and the two actions (start, renew). */
// ── Remembering "Start for ₹1" across sign-in ────────────────────────────────
const PENDING_LAUNCH_KEY = "xora.pendingLaunch";
const PENDING_LAUNCH_MAX_AGE = 30 * 60 * 1000;

export function savePendingLaunch(tier: LaunchTier, now = Date.now()) {
  try { sessionStorage.setItem(PENDING_LAUNCH_KEY, JSON.stringify({ tier, at: now })); } catch { /* they can click again */ }
}
/** Reads and removes the remembered plan, so the checkout opens at most once. */
export function takePendingLaunch(now = Date.now()): LaunchTier | null {
  try {
    const raw = sessionStorage.getItem(PENDING_LAUNCH_KEY);
    sessionStorage.removeItem(PENDING_LAUNCH_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as { tier?: unknown; at?: unknown };
    if (typeof p?.tier !== "string" || !isLaunchTier(p.tier) || typeof p.at !== "number" || now - p.at > PENDING_LAUNCH_MAX_AGE) return null;
    return p.tier;
  } catch {
    return null;
  }
}

export function useLaunchOffer() {
  const { enabled, user, api } = useAuth();
  const [config, setConfig] = useState<LaunchConfig | null>(null);
  const [mine, setMine] = useState<LaunchRecord[] | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const on = BILLING_MODE === "payments";
  const ent = useEntitlements();
  const synced = useRef(false);

  // The server records a paid launch subscription as the user's plan when it is missing (verify or webhook did not
  // land); reload the plan once so this page shows it without a refresh.
  useEffect(() => {
    if (synced.current || !mine) return;
    const paid = mine.find((r) => USED_STATUSES.has(r.status));
    if (paid && ent.state.app?.subscriptionId !== paid.subscriptionId && ent.state.app?.subscriptionId !== paid.renewalSubscriptionId) {
      synced.current = true;
      ent.reload();
    }
  }, [mine, ent]);

  useEffect(() => {
    if (!on) return;
    let live = true;
    fetch("/api/launch/config")
      .then((r) => (r.ok ? r.json() : null))
      .then((c: LaunchConfig | null) => live && setConfig(c && c.enabled ? c : null))
      .catch(() => live && setConfig(null));
    return () => { live = false; };
  }, [on]);

  useEffect(() => {
    if (!on || !user) { setMine(null); return; }
    let live = true;
    (async () => {
      try {
        const token = await (await api()).getIdToken();
        if (!token) return;
        const res = await fetch("/api/launch/mine", { headers: { "X-Firebase-Auth": token } });
        const data = (await res.json().catch(() => ({}))) as { items?: LaunchRecord[] };
        if (live) setMine(res.ok ? data.items ?? [] : []);
      } catch {
        if (live) setMine([]);
      }
    })();
    return () => { live = false; };
  }, [on, user, api, tick]);

  const token = useCallback(async () => {
    const t = await (await api()).getIdToken();
    if (!t) throw new Error("Sign in again to continue.");
    return t;
  }, [api]);

  /** Start for ₹1: sign in if needed, create the launch subscription, pay ₹1 in Razorpay, confirm. */
  const start = useCallback(
    async (tier: LaunchTier) => {
      if (pending) return;
      if (enabled && !user) {
        // Sign in, come back to Pricing and the checkout for this plan opens by itself.
        savePendingLaunch(tier);
        navigate(signInFor("/pricing"));
        return;
      }
      setPending(tier);
      try {
        const t = await token();
        const created = await postJson<{ subscription_id: string; key_id: string; product_name: string; prefill?: { name?: string; email?: string } }>(
          "/api/launch/create-subscription", t, { tier },
        );
        const paid = await openRazorpaySubscriptionCheckout({
          keyId: created.key_id,
          subscriptionId: created.subscription_id,
          productName: created.product_name,
          prefill: created.prefill ?? { name: user?.name, email: user?.email },
        });
        const ok = await postJson<{ chargeAt: number | null }>("/api/launch/verify", t, paid);
        const plan = config?.plans[tier];
        showToast(
          plan && plan.trialDays > 0
            ? `Your ${plan.trialDays}-day trial has started. ${"₹" + plan.firstMonth.toLocaleString("en-IN")} for your first month will be charged on ${fmtDate(ok.chargeAt)}.`
            : plan
              ? `${plan.name} is active. ${"₹" + plan.thenMonthly.toLocaleString("en-IN")} renews every month.`
              : "Your plan is active.",
          "ok",
        );
        setTick((n) => n + 1);
        navigate("/dashboard");
      } catch (e) {
        if (e instanceof CheckoutCancelledError) showToast(e.message, "info");
        else showToast(e instanceof Error ? e.message : "Could not start the launch offer.", "error");
      } finally {
        setPending(null);
      }
    },
    [pending, enabled, user, token, config],
  );

  /** Approve the regular monthly price; it starts when the launch month ends. */
  const renew = useCallback(
    async (launchSubscriptionId: string) => {
      if (pending) return;
      setPending("renew");
      try {
        const t = await token();
        const r = await postJson<{ subscription_id: string; key_id: string; product_name?: string; status?: string; reused?: boolean; startsAt?: number }>(
          "/api/launch/renew", t, { launchSubscriptionId },
        );
        if (r.reused && r.status && USED_STATUSES.has(r.status)) {
          showToast("Your monthly plan is already approved.", "info");
          return;
        }
        const paid = await openRazorpaySubscriptionCheckout({
          keyId: r.key_id,
          subscriptionId: r.subscription_id,
          productName: r.product_name || "XORA monthly plan",
          prefill: { name: user?.name, email: user?.email },
        });
        await postJson("/api/launch/verify", t, paid);
        showToast(`Approved. Your monthly plan continues from ${fmtDate(r.startsAt ?? null)}.`, "ok");
        setTick((n) => n + 1);
      } catch (e) {
        if (e instanceof CheckoutCancelledError) showToast(e.message, "info");
        else showToast(e instanceof Error ? e.message : "Could not approve the monthly plan.", "error");
      } finally {
        setPending(null);
      }
    },
    [pending, token, user],
  );

  // Back on Pricing after signing in: continue the "Start for ₹1" / "Subscribe" that sent them to sign in (once).
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !on || !user || !config || mine === null || location.pathname !== "/pricing") return;
    resumed.current = true;
    const tier = takePendingLaunch();
    if (tier) void start(tier);
  }, [on, user, config, mine, start]);

  const usedTiers = trialUsedTiers(mine);
  const anyTrial = !!config && (["starter", "trader", "pro"] as LaunchTier[]).some((t) => launchCardFor(config, t, usedTiers)?.kind === "trial");
  return { on, config, mine, used: launchUsed(mine), usedTiers, anyTrial, pending, start, renew, reload: () => setTick((n) => n + 1) };
}
