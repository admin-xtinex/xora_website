export type LaunchPlan = { planId: string; name: string; regularINR: number; launchINR: number };
export type LaunchConfig = {
  mode: "test" | "live";
  enabled: boolean;
  trialDays: number;
  upfront: { name: string; amountPaise: number };
  totalCount: number;
  plans: Record<string, LaunchPlan>;
  offers: Record<string, Record<string, string | null>>;
};
export const LAUNCH: LaunchConfig;
export const TIERS: string[];
export const METHODS: string[];
export function launchAvailability(cfg?: LaunchConfig): Record<string, Record<string, boolean>>;
export function resolveLaunchRequest(opts: { tier: unknown; method: unknown; keyId?: string; cfg?: LaunchConfig }):
  | { ok: false; status: number; message: string }
  | { ok: true; plan: LaunchPlan; offerId: string };
export function buildSubscriptionParams(opts: {
  tier: string;
  method: string;
  uid: string;
  plan: LaunchPlan;
  offerId: string;
  cfg?: LaunchConfig;
  now?: number;
}): {
  plan_id: string;
  total_count: number;
  quantity: number;
  customer_notify: number;
  start_at: number;
  offer_id: string;
  addons: { item: { name: string; amount: number; currency: string } }[];
  notes: Record<string, string>;
};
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
  text: string;
};
