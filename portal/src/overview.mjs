// Trading overview for the dashboard, from the engine's closed trades (read only):
//   USER#<email> / TRADE#<closedAt padded>#<tradeId>  with env (LIVE | DEMO), netUsdt, approvedBy, incomplete.
// Executed by XORA: approvedBy "auto" (XORA opened it) or "manual" (the user approved a XORA setup).
// Handled by XORA:  approvedBy "manual-market" (the user's Buy / Sell in the app) or "binance-manual" (opened on
//                   Binance, managed by XORA).
import { userPk } from "./accounts.mjs";

export const EXECUTED = new Set(["auto", "manual"]);
export const HANDLED = new Set(["manual-market", "binance-manual"]);
const DAY = 86400000;
/** Same padding as v4 V4Store pad(): 15-digit epoch ms. */
export const pad = (n) => String(Math.max(0, Math.floor(n))).padStart(15, "0");

const empty = () => ({ executed: 0, handled: 0, other: 0, netUsdt: 0, wins: 0, losses: 0, pending: 0 });

export function summarise(trades, { now = Date.now(), days = 30 } = {}) {
  const since = now - days * DAY;
  const out = { LIVE: { all: empty(), recent: empty() }, DEMO: { all: empty(), recent: empty() } };
  let lastClosedAt = null;
  for (const t of trades) {
    const env = t.env === "LIVE" ? "LIVE" : "DEMO";
    const buckets = [out[env].all];
    if ((t.closedAt ?? 0) >= since) buckets.push(out[env].recent);
    for (const b of buckets) {
      if (EXECUTED.has(t.approvedBy)) b.executed++;
      else if (HANDLED.has(t.approvedBy)) b.handled++;
      else b.other++;
      if (t.incomplete || typeof t.netUsdt !== "number") b.pending++;
      else {
        b.netUsdt += t.netUsdt;
        if (t.netUsdt > 0) b.wins++;
        else if (t.netUsdt < 0) b.losses++;
      }
    }
    if (t.closedAt && (!lastClosedAt || t.closedAt > lastClosedAt)) lastClosedAt = t.closedAt;
  }
  for (const env of ["LIVE", "DEMO"]) for (const k of ["all", "recent"]) out[env][k].netUsdt = Math.round(out[env][k].netUsdt * 100) / 100;
  return { days, lastClosedAt, ...out };
}

/** Reads at most `max` closed trades (newest first) for the user and summarises them. */
export async function overviewFor(store, email, { now = Date.now(), days = 30, max = 2000 } = {}) {
  const trades = await store.trades.query(userPk(email), { between: [`TRADE#${pad(0)}`, `TRADE#${pad(now)}#￿`], desc: true, limit: max });
  return { ...summarise(trades, { now, days }), counted: trades.length, capped: trades.length >= max };
}
