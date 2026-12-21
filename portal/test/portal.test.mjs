import { test } from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.mjs";
import { BAD_LOGIN, verifyToken } from "../src/accounts.mjs";
import { loadConfig, checkConfig } from "../src/config.mjs";
import { MemoryTable, cosmosId } from "../src/store.mjs";
import { pad, summarise } from "../src/overview.mjs";

const SECRET = "test-secret-that-is-at-least-32-characters-long";
const cfg = { ...loadConfig({}), jwtSecret: SECRET, corsOrigins: ["https://xora.xtinex.com"] };
const NOW = Date.UTC(2026, 11, 5, 12, 0, 0);
const DAY = 86400000;

function newStore() {
  return { kind: "memory", users: new MemoryTable(), billing: new MemoryTable(), trades: new MemoryTable({ readOnly: true }) };
}

async function withServer(store, fn) {
  const app = createApp({ cfg, store, now: () => NOW });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = async (method, path, { body, token, origin } = {}) => {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    if (origin) headers.Origin = origin;
    const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    return { status: res.status, headers: res.headers, json: text ? JSON.parse(text) : null };
  };
  try { await fn(call); } finally { server.close(); }
}

test("record ids use exactly trading_bot v4's encoding (Db.js cosmosId)", () => {
  const v4 = (sk) => String(sk).replace(/[%/\\?#]/g, (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`);
  for (const sk of ["PROFILE", "TRADE#000001796000000000#abc", "EXCHANGE#binance", "a/b\\c?d%e"]) assert.equal(cosmosId(sk), v4(sk));
});

test("trade keys use v4's 15-digit padding", () => {
  assert.equal(pad(NOW).length, 15);
  assert.equal(pad(NOW), String(NOW).padStart(15, "0"));
});

test("config refuses a short JWT secret, and Cosmos in production", () => {
  assert.deepEqual(checkConfig({ ...cfg, jwtSecret: "short" }), ["JWT_SECRET (32+ characters)"]);
  assert.ok(checkConfig(cfg, { production: true }).includes("COSMOS_ENDPOINT / COSMOS_KEY"));
  assert.deepEqual(checkConfig(cfg, { production: false }), []);
});

test("sign-up, sign-in, one token for the website and the app", async () => {
  const store = newStore();
  await withServer(store, async (call) => {
    const weak = await call("POST", "/v1/auth/register", { body: { name: "Asha", email: "asha@example.com", password: "short" } });
    assert.equal(weak.status, 400);

    const reg = await call("POST", "/v1/auth/register", { body: { name: "Asha", email: " Asha@Example.com ", password: "trade2026x" } });
    assert.equal(reg.status, 201);
    assert.equal(reg.json.user.email, "asha@example.com");
    assert.equal(reg.json.user.passwordHash, undefined);

    // Stored exactly where and how v4 reads it.
    const profile = await store.users.get("USER#asha@example.com", "PROFILE");
    assert.equal(profile.status, "ACTIVE");
    assert.match(profile.passwordHash, /^\$2[aby]\$12\$/);

    const dup = await call("POST", "/v1/auth/register", { body: { name: "Asha", email: "asha@example.com", password: "trade2026x" } });
    assert.equal(dup.status, 409);

    const wrong = await call("POST", "/v1/auth/login", { body: { email: "asha@example.com", password: "nope12345" } });
    const unknown = await call("POST", "/v1/auth/login", { body: { email: "nobody@example.com", password: "nope12345" } });
    assert.equal(wrong.status, 401);
    assert.equal(unknown.status, 401);
    assert.equal(wrong.json.message, BAD_LOGIN);
    assert.equal(unknown.json.message, BAD_LOGIN);

    const ok = await call("POST", "/v1/auth/login", { body: { email: "ASHA@example.com", password: "trade2026x" } });
    assert.equal(ok.status, 200);
    // The token carries v4's claims and verifies with the shared secret (as v4 / xor_api do).
    const claims = jwt.verify(ok.json.token, SECRET);
    assert.deepEqual({ email: claims.email, name: claims.name, role: claims.role, status: claims.status }, { email: "asha@example.com", name: "Asha", role: "USER", status: "ACTIVE" });

    const me = await call("GET", "/v1/me", { token: ok.json.token });
    assert.equal(me.status, 200);
    assert.equal(me.json.user.email, "asha@example.com");
    assert.equal(me.json.plan, null);
    assert.equal((await call("GET", "/v1/me")).status, 401);
  });
});

test("a token issued by v4's login works on the portal", () => {
  const v4Token = jwt.sign({ email: "Trader@Example.com", name: "T", role: "USER", status: "APPROVED" }, SECRET, { expiresIn: "7d" });
  assert.deepEqual(verifyToken(v4Token, cfg), { email: "trader@example.com", name: "T", role: "USER", status: "APPROVED" });
  assert.equal(verifyToken(jwt.sign({ email: "x@y.z" }, "another-secret-another-secret-123456"), cfg), null);
});

test("disabled accounts cannot sign in", async () => {
  const store = newStore();
  await withServer(store, async (call) => {
    await call("POST", "/v1/auth/register", { body: { name: "Ravi", email: "ravi@example.com", password: "trade2026x" } });
    const p = await store.users.get("USER#ravi@example.com", "PROFILE");
    await store.users.put({ ...p, status: "SUSPENDED" });
    const r = await call("POST", "/v1/auth/login", { body: { email: "ravi@example.com", password: "trade2026x" } });
    assert.equal(r.status, 403);
  });
});

test("too many sign-in attempts are slowed down", async () => {
  await withServer(newStore(), async (call) => {
    let last;
    for (let i = 0; i < 21; i++) last = await call("POST", "/v1/auth/login", { body: { email: "brute@example.com", password: "guess1234" } });
    assert.equal(last.status, 429);
  });
});

test("CORS allows the website only", async () => {
  await withServer(newStore(), async (call) => {
    const ok = await call("OPTIONS", "/v1/me", { origin: "https://xora.xtinex.com" });
    assert.equal(ok.status, 204);
    assert.equal(ok.headers.get("access-control-allow-origin"), "https://xora.xtinex.com");
    const bad = await call("OPTIONS", "/v1/me", { origin: "https://evil.example" });
    assert.equal(bad.status, 403);
    assert.equal(bad.headers.get("access-control-allow-origin"), null);
  });
});

const trade = (closedAt, approvedBy, netUsdt, env = "LIVE", extra = {}) => ({
  pk: "USER#asha@example.com", sk: `TRADE#${pad(closedAt)}#t${closedAt}`, tradeId: `t${closedAt}`, closedAt, approvedBy, netUsdt, env, ...extra,
});

test("overview: executed vs handled by XORA, net P&L, LIVE and DEMO apart", () => {
  const s = summarise([
    trade(NOW - 1 * DAY, "auto", 12.5),
    trade(NOW - 2 * DAY, "manual", -4),
    trade(NOW - 3 * DAY, "manual-market", 2.25),
    trade(NOW - 40 * DAY, "binance-manual", 10),
    trade(NOW - 5 * DAY, "auto", null, "LIVE", { incomplete: true }),
    trade(NOW - 1 * DAY, "auto", 100, "DEMO"),
  ], { now: NOW, days: 30 });
  assert.deepEqual(s.LIVE.all, { executed: 3, handled: 2, other: 0, netUsdt: 20.75, wins: 3, losses: 1, pending: 1 });
  assert.deepEqual(s.LIVE.recent, { executed: 3, handled: 1, other: 0, netUsdt: 10.75, wins: 2, losses: 1, pending: 1 });
  assert.equal(s.DEMO.all.netUsdt, 100);
  assert.equal(s.lastClosedAt, NOW - DAY);
});

test("overview endpoint reads only the signed-in user's trades, never writes", async () => {
  const store = newStore();
  store.trades.seed(trade(NOW - DAY, "auto", 5));
  store.trades.seed({ ...trade(NOW - DAY, "auto", 999), pk: "USER#someone@else.com" });
  await assert.rejects(store.trades.put({ pk: "x", sk: "y" }), /read-only/);
  await withServer(store, async (call) => {
    const reg = await call("POST", "/v1/auth/register", { body: { name: "Asha", email: "asha@example.com", password: "trade2026x" } });
    const r = await call("GET", "/v1/me/overview", { token: reg.json.token });
    assert.equal(r.status, 200);
    assert.equal(r.json.LIVE.all.executed, 1);
    assert.equal(r.json.LIVE.all.netUsdt, 5);
    assert.equal(r.json.counted, 1);
  });
});

test("errors never leak internals", async () => {
  const store = newStore();
  store.users.get = async () => { throw new Error("Cosmos secret detail"); };
  await withServer(store, async (call) => {
    const tok = jwt.sign({ email: "a@b.co", name: "A", role: "USER", status: "ACTIVE" }, SECRET);
    const r = await call("GET", "/v1/me", { token: tok });
    assert.equal(r.status, 500);
    assert.doesNotMatch(JSON.stringify(r.json), /Cosmos|secret/);
  });
});
