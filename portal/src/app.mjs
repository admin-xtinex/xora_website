// XORA portal API (Express). Routes: health, accounts, me, overview. Launch offer and Razorpay webhook follow.
import express from "express";
import { login, publicProfile, register, requireUser, userPk } from "./accounts.mjs";
import { overviewFor } from "./overview.mjs";

/** Small fixed-window limiter (per instance), enough to slow password guessing. */
function rateLimit({ windowMs, max, key }) {
  const hits = new Map();
  return (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    const h = hits.get(k);
    if (!h || now - h.start > windowMs) hits.set(k, { start: now, n: 1 });
    else if (++h.n > max) return res.status(429).json({ message: "Too many attempts. Please wait a few minutes and try again." });
    if (hits.size > 50_000) hits.clear();
    next();
  };
}

export function createApp({ cfg, store, now = () => Date.now() }) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "32kb" }));

  // CORS: the website only; the app calls without an Origin header.
  app.use((req, res, next) => {
    const origin = req.get("origin");
    if (origin && cfg.corsOrigins.includes(origin)) {
      res.set("Access-Control-Allow-Origin", origin);
      res.set("Vary", "Origin");
      res.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      res.set("Access-Control-Max-Age", "600");
    }
    if (req.method === "OPTIONS") return res.status(origin && cfg.corsOrigins.includes(origin) ? 204 : 403).end();
    next();
  });
  app.use((_req, res, next) => {
    res.set("Cache-Control", "no-store");
    res.set("X-Content-Type-Options", "nosniff");
    next();
  });

  app.get("/health", (_req, res) => res.json({ ok: true, store: store.kind }));

  const authLimit = rateLimit({ windowMs: 10 * 60_000, max: 20, key: (req) => `${req.ip}|${String(req.body?.email || "").toLowerCase()}` });

  app.post("/v1/auth/register", authLimit, async (req, res, next) => {
    try {
      const r = await register(store, cfg, req.body, now());
      return r.ok ? res.status(201).json({ token: r.token, user: r.user }) : res.status(r.status).json({ message: r.message });
    } catch (e) { next(e); }
  });

  app.post("/v1/auth/login", authLimit, async (req, res, next) => {
    try {
      const r = await login(store, cfg, req.body);
      return r.ok ? res.json({ token: r.token, user: r.user }) : res.status(r.status).json({ message: r.message });
    } catch (e) { next(e); }
  });

  const auth = requireUser(cfg);

  app.get("/v1/me", auth, async (req, res, next) => {
    try {
      const profile = await store.users.get(userPk(req.user.email), "PROFILE");
      if (!profile) return res.status(404).json({ message: "Account not found." });
      const plan = await store.billing.get(userPk(req.user.email), "PLAN");
      return res.json({ user: publicProfile(profile), plan: plan ? { ...plan, pk: undefined, sk: undefined } : null });
    } catch (e) { next(e); }
  });

  app.get("/v1/me/overview", auth, async (req, res, next) => {
    try {
      return res.json(await overviewFor(store, req.user.email, { now: now() }));
    } catch (e) { next(e); }
  });

  app.use((_req, res) => res.status(404).json({ message: "Not found." }));
  // Never leak internals (stack traces, Cosmos messages) to clients.
  app.use((err, _req, res, _next) => {
    console.error("[portal] error", err?.code || "", err?.message || err);
    res.status(500).json({ message: "Something went wrong. Please try again." });
  });
  return app;
}
