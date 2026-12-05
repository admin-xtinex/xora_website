// Portal configuration from the environment. Secrets come from Key Vault (kv-xora-prod) through the Container App's
// secret references; nothing secret has a default here.
export function loadConfig(env = process.env) {
  const list = (v, d) => String(v ?? d).split(",").map((s) => s.trim()).filter(Boolean);
  return {
    port: Number(env.PORT || 8080),
    /** Same secret as trading_bot v4 and xor_api, so one token works everywhere. */
    jwtSecret: env.JWT_SECRET || "",
    tokenDays: Number(env.TOKEN_DAYS || 7),
    corsOrigins: list(env.CORS_ORIGINS, "https://xora.xtinex.com"),
    cosmos: {
      endpoint: env.COSMOS_ENDPOINT || "",
      key: env.COSMOS_KEY || "",
      /** The fresh database for accounts and billing. */
      database: env.COSMOS_DATABASE || "xora-platform",
      usersContainer: env.COSMOS_USERS_CONTAINER || "users",
      billingContainer: env.COSMOS_BILLING_CONTAINER || "billing",
      /** The engine's own database and container, read only (trades). */
      engineDatabase: env.ENGINE_COSMOS_DATABASE || "xora",
      engineContainer: env.ENGINE_COSMOS_CONTAINER || "xora-v4",
    },
    razorpay: {
      keyId: env.RAZORPAY_KEY_ID || "",
      keySecret: env.RAZORPAY_KEY_SECRET || "",
      webhookSecret: env.RAZORPAY_WEBHOOK_SECRET || "",
    },
  };
}

/** Refuse to start in production without the essentials. */
export function checkConfig(cfg, { production = process.env.NODE_ENV === "production" } = {}) {
  const missing = [];
  if (!cfg.jwtSecret || cfg.jwtSecret.length < 32) missing.push("JWT_SECRET (32+ characters)");
  if (production && (!cfg.cosmos.endpoint || !cfg.cosmos.key)) missing.push("COSMOS_ENDPOINT / COSMOS_KEY");
  return missing;
}
