# Phase 2 — one database and one login for the website and the XORA app

Owner decisions (5 Dec 2026):
- **Fresh database.** Nothing is copied from Firebase or from today's users; at the switch everyone starts fresh.
  Until then Firebase keeps running for the site and is retired afterwards.
- **XORA portal API** on Azure Container Apps, environment **`cae-xora`** in `rg-xora-aks` (Central India).
- **Address:** `https://xora-api.xtinex.com` (DNS zone `xtinex.com`, managed certificate).
- The trading engine (`trading_bot` v4) is **not changed** by this phase except one configuration switch at the end
  (where it reads users from), approved separately.

## What exists (read from the Azure portal, 5 Dec 2026)

| Resource | Name | Group / region |
|---|---|---|
| Cosmos DB account (free tier, provisioned) | `xtinex-cosmos` | `rg-xtinex-trading`, Central India |
| — databases | `xora` (prod, 100 RU/s shared), `xora-stg` (400 RU/s shared) | containers `xora-v4`, `xora-v2`, `xora-v4-test`, … |
| Kubernetes (engine) | `aks-xora` | `rg-xora-aks` |
| Container registry | `acrxtinex` | `rg-xora-aks` |
| Key Vaults | `kv-xora-prod`, `kv-xora-stg` | `rg-xora-aks` |
| Log Analytics | `log-xora` | `rg-xora-aks` |
| Website | Static Web App `xora-website` | `rg-xora-web`, East Asia |

## Accounts: one login

The app already identifies a user by **email (lower-cased)** and logs in against
`USER#<email> / PROFILE` (bcrypt `passwordHash`, `status` ACTIVE / APPROVED), returning a 7-day JWT signed with the
shared `JWT_SECRET` carrying `{ email, name, role, status }`; v4 and xor_api accept that token.

The portal owns accounts in the **same shape**, in the fresh database, and signs tokens with the **same secret**:
a token from the website works in the app and the other way round. It adds what v4 never had: sign-up, email
verification, password reset, profile.

At the switch, v4's read-only user table setting points to the new `users` container (config only).

## Fresh database: `xora-platform` (400 RU/s shared → account total 900 of the free 1,000)

| Container | Partition key | Items |
|---|---|---|
| `users` | `/pk` = `USER#<email>` | `PROFILE` (same fields v4 reads), `EXCHANGE#binance` (kept for v4), `RESET#…` tokens |
| `billing` | `/pk` = `USER#<email>` | `PLAN` (current plan — what the website and the app check), `SUB#<razorpaySubId>` (launch / renewal), `PAY#<id>` |
| `events` | `/pk` = `DAY#<yyyy-mm-dd>` | sign-ups, payments, webhook deliveries (audit) |

Trades are **read only** from the engine's own container (`xora` → `xora-v4`): `USER#<email>` / `TRADE#<closedAt>#<id>`
(`env` LIVE / DEMO, `netUsdt`, `approvedBy`). The portal never writes there.

## Dashboard: trading overview

From the user's closed trades (engine container, read only):

- **Executed by XORA** — `approvedBy` = `auto` (XORA opened it) or `manual` (the user approved a XORA setup).
- **Handled by XORA** — `approvedBy` = `manual-market` (the user's own Buy / Sell in the app) or `binance-manual`
  (opened on Binance, managed by XORA).
- **Net P&L** — sum of `netUsdt`, LIVE and DEMO separately; trades with `incomplete: true` (no realised P&L yet) are counted but not summed.

Last 30 days and all time; no per-trade list on the website.

## API (portal)

| Method | Path | |
|---|---|---|
| GET | `/health` | liveness |
| POST | `/v1/auth/register` | name, email, password → account (status ACTIVE), token |
| POST | `/v1/auth/login` | email, password → token (same rules and messages as v4) |
| GET | `/v1/me` | profile + current plan |
| GET | `/v1/me/overview` | trading overview (above) |
| GET | `/v1/launch/config` · POST `/v1/launch/subscribe` · `/v1/launch/verify` · `/v1/launch/renew` | the ₹1 launch offer (moved from the Static Web App functions) |
| POST | `/v1/razorpay/webhook` | Razorpay events (signature checked) |

## Security

- Secrets only in Key Vault `kv-xora-prod` (Razorpay key + secret, webhook secret, `JWT_SECRET`, Cosmos key),
  read by the Container App's managed identity; nothing in the image or the repo.
- CORS: `https://xora.xtinex.com` only (+ localhost in development). The app calls with its bearer token.
- Passwords: bcrypt (cost 12). Login: same error for unknown email and wrong password; rate limit per IP and email.
- Razorpay: checkout and webhook signatures (HMAC-SHA256, timing-safe), amounts and plan IDs checked server-side.
- Logs to `log-xora`; no tokens, passwords or card / UPI data are logged.

## Steps

1. **Portal service** (this folder `portal/`): accounts, plan, overview, launch offer, webhook; tests; Dockerfile. ← now
2. **Infrastructure script** (`portal/deploy/`): database + containers, Key Vault secrets, `cae-xora`, Container App, DNS + certificate.
3. **Website** switches sign-in and billing to the portal (Firebase stays as a fallback until the switch).
4. **App** signs in through the portal (same token), shows the plan.
5. **Switch day** (owner approval): Razorpay live keys, v4 reads users from `xora-platform/users`, Firebase retired, old users removed.
