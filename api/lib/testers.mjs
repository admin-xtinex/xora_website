// "Test the XORA app": put a visitor's Google account into the Google Play closed test.
//
// The closed-testing track in Play Console lists a Google Group (a Google Workspace group, e.g. the one Goti Striker
// already uses) as its testers. The visitor signs in with Google on the site; this endpoint checks that sign-in,
// adds the account to the group with the Admin SDK Directory API, and answers with the Play opt-in page.
//
// Azure Static Web App settings (Configuration → Application settings):
//   TESTERS_GOOGLE_CLIENT_ID   OAuth web client ID used by "Sign in with Google" (its Authorized JavaScript origins
//                              must include https://xora.xtinex.com)
//   TESTERS_GROUP_EMAIL        the testers group, e.g. testers@xtinex.com
//   TESTERS_SA_KEY_JSON        service account key JSON (or its base64) allowed to manage that group's members
//   TESTERS_ADMIN_SUBJECT      optional: Workspace admin to act as, when the service account uses domain-wide
//                              delegation. Leave empty when the service account holds a Groups admin role itself.
//   ANDROID_PACKAGE            optional, default com.xtinex.xora
// Goti Striker's names work too: GOOGLE_CLIENT_ID, GOTI_TESTER_GROUP_EMAIL, GOOGLE_SERVICE_ACCOUNT_CLIENT_EMAIL,
// GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY, GOOGLE_WORKSPACE_ADMIN_EMAIL.
import { JWT, OAuth2Client } from "google-auth-library";

const MEMBER_SCOPE = "https://www.googleapis.com/auth/admin.directory.group.member";

export function testersConfig(env = process.env) {
  const v = (...names) => names.map((n) => (env[n] || "").trim()).find(Boolean) || "";
  const pkg = v("ANDROID_PACKAGE") || "com.xtinex.xora";
  // Goti Striker's Static Web App names its settings differently; both sets are read, so its settings can be
  // copied over unchanged (Azure portal → Environment variables → Advanced edit).
  const googleClientId = v("TESTERS_GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_ID");
  const groupEmail = v("TESTERS_GROUP_EMAIL", "GOTI_TESTER_GROUP_EMAIL");
  let keyJson = v("TESTERS_SA_KEY_JSON");
  const saEmail = v("GOOGLE_SERVICE_ACCOUNT_CLIENT_EMAIL");
  const saKey = v("GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY");
  if (!keyJson && saEmail && saKey) keyJson = JSON.stringify({ client_email: saEmail, private_key: saKey.replace(/\\n/g, "\n") });
  return {
    googleClientId,
    groupEmail,
    keyJson,
    adminSubject: v("TESTERS_ADMIN_SUBJECT", "GOOGLE_WORKSPACE_ADMIN_EMAIL"),
    playUrl: `https://play.google.com/apps/testing/${pkg}`,
    storeUrl: `https://play.google.com/store/apps/details?id=${pkg}`,
    enabled: Boolean(googleClientId && groupEmail && keyJson),
    missing: [
      googleClientId ? null : "TESTERS_GOOGLE_CLIENT_ID (or GOOGLE_CLIENT_ID)",
      groupEmail ? null : "TESTERS_GROUP_EMAIL (or GOTI_TESTER_GROUP_EMAIL)",
      keyJson ? null : "TESTERS_SA_KEY_JSON (or GOOGLE_SERVICE_ACCOUNT_CLIENT_EMAIL + GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY)",
    ].filter(Boolean),
  };
}

function parseKey(raw) {
  const text = raw.startsWith("{") ? raw : Buffer.from(raw, "base64").toString("utf8");
  const key = JSON.parse(text);
  if (!key.client_email || !key.private_key) throw new Error("TESTERS_SA_KEY_JSON has no client_email / private_key.");
  return key;
}

/** Checks a "Sign in with Google" credential and returns the verified email, or null. */
export async function verifyGoogleCredential(credential, clientId, client = new OAuth2Client(clientId)) {
  if (typeof credential !== "string" || credential.length < 20) return null;
  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    const p = ticket.getPayload();
    if (!p?.email || p.email_verified !== true) return null;
    return { email: p.email.toLowerCase(), name: p.name || "" };
  } catch {
    return null;
  }
}

/** Adds the email to the group. Resolves { added: true } or { added: false } when it was already a member. */
export async function serviceAccountToken(keyJson, adminSubject) {
  const key = parseKey(keyJson);
  const jwt = new JWT({ email: key.client_email, key: key.private_key, scopes: [MEMBER_SCOPE], subject: adminSubject || undefined });
  const { token } = await jwt.getAccessToken();
  if (!token) throw new Error("No access token for the testers service account.");
  return token;
}

export async function addGroupMember({ groupEmail, email, keyJson, adminSubject }, fetchImpl = fetch, getToken = serviceAccountToken) {
  const token = await getToken(keyJson, adminSubject);
  const res = await fetchImpl(`https://admin.googleapis.com/admin/directory/v1/groups/${encodeURIComponent(groupEmail)}/members`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ email, role: "MEMBER", delivery_settings: "NONE" }),
  });
  if (res.ok) return { added: true };
  if (res.status === 409) return { added: false };
  const detail = await res.text().catch(() => "");
  const err = new Error(`Directory API ${res.status}: ${detail.slice(0, 300)}`);
  err.status = res.status;
  throw err;
}

/**
 * POST /api/testers/join  { credential } → { success, playUrl, storeUrl, alreadyMember } or { success: false, message }.
 * Same answer shape as goti.xtinex.com's /api/goti/tester. `deps` lets tests swap the Google calls.
 */
export async function joinTesters(body, cfg = testersConfig(), deps = {}) {
  const verify = deps.verify ?? ((c) => verifyGoogleCredential(c, cfg.googleClientId));
  const add = deps.add ?? ((email) => addGroupMember({ groupEmail: cfg.groupEmail, email, keyJson: cfg.keyJson, adminSubject: cfg.adminSubject }));
  if (!cfg.enabled) return { status: 503, body: { success: false, message: "Testing sign-up is not open yet. Please try again later." } };
  const user = await verify(body?.credential);
  if (!user) return { status: 401, body: { success: false, message: "We couldn't verify your Google account. Please try again." } };
  try {
    const r = await add(user.email);
    return { status: 200, body: { success: true, email: user.email, alreadyMember: !r.added, playUrl: cfg.playUrl, storeUrl: cfg.storeUrl } };
  } catch (e) {
    return { status: 502, body: { success: false, message: "We couldn't enable testing access right now. Please try again in a minute." }, error: e };
  }
}
