export type LaunchPlan = { name: string; trialDays?: number; launchPlanId: string; regularPlanId: string; launchINR: number; regularINR: number };
export type LaunchConfig = {
  mode: "test" | "live";
  enabled: boolean;
  trialDays: number;
  upfront: { name: string; amountPaise: number };
  totalCount: number;
  renewTotalCount: number;
  plans: Record<string, LaunchPlan>;
};
export const LAUNCH: LaunchConfig;
export const TIERS: string[];
export function trialDaysOf(plan: LaunchPlan, cfg?: LaunchConfig): number;
export function hasTrial(plan: LaunchPlan, cfg?: LaunchConfig): boolean;
export function launchAvailability(cfg?: LaunchConfig): Record<string, boolean>;
export function resolveLaunchRequest(opts: { tier: unknown; keyId?: string; cfg?: LaunchConfig }):
  | { ok: false; status: number; message: string }
  | { ok: true; plan: LaunchPlan };
type SubParams = {
  plan_id: string;
  total_count: number;
  quantity: number;
  customer_notify: number;
  start_at: number;
  addons?: { item: { name: string; amount: number; currency: string } }[];
  notes: Record<string, string>;
};
export function buildSubscriptionParams(opts: { tier: string; uid: string; plan: LaunchPlan; cfg?: LaunchConfig; now?: number }): SubParams;
export function buildRenewalParams(opts: {
  tier: string;
  uid: string;
  plan: LaunchPlan;
  launchEndsAt: number | null;
  cfg?: LaunchConfig;
  now?: number;
}): SubParams;
export function launchEndsAtFrom(sub: Record<string, number | null | undefined>, cfg?: LaunchConfig): number | null;
export function verifySubscriptionSignature(opts: {
  subscriptionId?: string;
  paymentId?: string;
  signature?: string;
  secret?: string;
}): boolean;
export function launchSchedule(plan: LaunchPlan, cfg?: LaunchConfig): {
  today: number;
  trialDays: number;
  firstMonth: number;
  thenMonthly: number;
  wasMonthly?: number;
  text: string;
};
export function buildLaunchEntitlementDoc(opts: {
  record: { subscriptionId: string; uid: string; tier: string; kind: "launch" | "renewal"; startAt?: number | null };
  sub: Record<string, any> | null;
  paymentId?: string | null;
  plan: LaunchPlan;
  beforeState: { app: any; course: any; launchUsed: { app: boolean; course: boolean }; paidLaunchUsed: { app: boolean; course: boolean }; version: number };
  now?: number;
}): Record<string, any>;
export function launchWebhookChange(opts: { event: string; sub: Record<string, any>; app: Record<string, any> | null; now?: number }): Record<string, any> | null;
