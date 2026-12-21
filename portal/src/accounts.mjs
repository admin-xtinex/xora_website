// Accounts: one login for the website and the XORA app.
// Same record and token as trading_bot v4 (src/api/auth.js): USER#<email> / PROFILE with a bcrypt passwordHash and
// status ACTIVE | APPROVED; a JWT signed with the shared JWT_SECRET carrying { email, name, role, status }.
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

export const norm = (e) => String(e || "").trim().toLowerCase();
export const userPk = (email) => `USER#${norm(email)}`;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LOGINABLE = new Set(["ACTIVE", "APPROVED"]);
/** The SAME message for an unknown email and a wrong password (as v4). */
export const BAD_LOGIN = "Invalid email or password";

export function validateSignup({ name, email, password }) {
  const n = String(name || "").trim();
  const e = norm(email);
  if (n.length < 2 || n.length > 80) return "Enter your name (2 to 80 characters).";
  if (!EMAIL_RE.test(e) || e.length > 254) return "Enter a valid email address.";
  const p = String(password || "");
  if (p.length < 8 || p.length > 128) return "Use a password of 8 to 128 characters.";
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Use at least one letter and one number in your password.";
  return null;
}

export function signToken(user, cfg) {
  return jwt.sign({ email: user.email, name: user.name, role: user.role, status: user.status }, cfg.jwtSecret, {
    expiresIn: `${cfg.tokenDays}d`,
    subject: norm(user.email),
  });
}

/** Verifies a bearer token (from the website or the app). Returns { email, name, role, status } or null. */
export function verifyToken(token, cfg) {
  try {
    const p = jwt.verify(String(token || ""), cfg.jwtSecret);
    const email = norm(p.email || p.sub);
    return email ? { email, name: p.name || "", role: p.role || "USER", status: p.status || "ACTIVE" } : null;
  } catch {
    return null;
  }
}

/** Public view of a profile (never the hash). */
export const publicProfile = (p) => ({ email: p.email, name: p.name, role: p.role, status: p.status, createdAt: p.createdAt });

export async function register(store, cfg, body, now = Date.now()) {
  const problem = validateSignup(body || {});
  if (problem) return { ok: false, status: 400, message: problem };
  const email = norm(body.email);
  const profile = {
    pk: userPk(email),
    sk: "PROFILE",
    email,
    name: String(body.name).trim(),
    role: "USER",
    status: "ACTIVE",
    passwordHash: await bcrypt.hash(String(body.password), 12),
    source: "portal",
    createdAt: now,
    updatedAt: now,
  };
  const created = await store.users.create(profile);
  // Do not reveal whether an email is registered beyond what sign-up must say.
  if (!created) return { ok: false, status: 409, message: "An account with this email already exists. Sign in instead." };
  return { ok: true, token: signToken(profile, cfg), user: publicProfile(profile) };
}

export async function login(store, cfg, body) {
  const email = norm(body?.email);
  const password = String(body?.password || "");
  if (!email || !password) return { ok: false, status: 400, message: "Email and password are required" };
  if (!EMAIL_RE.test(email)) return { ok: false, status: 400, message: "A valid email is required" };
  const profile = await store.users.get(userPk(email), "PROFILE");
  // Compare even when the user is unknown, so timing does not reveal which emails exist.
  const hash = profile?.passwordHash || "$2a$12$CwTycUXWue0Thq9StjUM0uJ8.4B0ZB9g2wE5b3hXyQyrPvKkMZ0ny";
  const match = await bcrypt.compare(password, hash);
  if (!profile || !match) return { ok: false, status: 401, message: BAD_LOGIN };
  if (!LOGINABLE.has(profile.status) || profile.restrictions?.loginDisabled === true) {
    return { ok: false, status: 403, message: "This account cannot sign in right now. Contact support@xtinex.com." };
  }
  return { ok: true, token: signToken(profile, cfg), user: publicProfile(profile) };
}

/** Express middleware: req.user from `Authorization: Bearer <token>`. */
export function requireUser(cfg) {
  return (req, res, next) => {
    const h = req.get("authorization") || "";
    const user = h.startsWith("Bearer ") ? verifyToken(h.slice(7), cfg) : null;
    if (!user) return res.status(401).json({ message: "Sign in to continue." });
    req.user = user;
    next();
  };
}
