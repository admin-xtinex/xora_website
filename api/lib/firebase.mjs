import fs from "node:fs";
import path from "node:path";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

function loadServiceAccount() {
  const inline = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || "").trim();
  if (inline) {
    const raw = inline.startsWith("{") ? inline : Buffer.from(inline, "base64").toString("utf8");
    return JSON.parse(raw);
  }
  const filePath = (process.env.FIREBASE_SERVICE_ACCOUNT_PATH || "").trim();
  if (filePath) {
    const resolved = path.isAbsolute(filePath) ? filePath : path.resolve(process.cwd(), filePath);
    if (fs.existsSync(resolved)) {
      return JSON.parse(fs.readFileSync(resolved, "utf8"));
    }
  }
  throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON (or FIREBASE_SERVICE_ACCOUNT_PATH) is not configured.");
}

export function ensureFirebaseAdmin() {
  if (!getApps().length) {
    initializeApp({ credential: cert(loadServiceAccount()) });
  }
}

export function getDb() {
  ensureFirebaseAdmin();
  return getFirestore();
}

export async function verifyRequestUser(request) {
  // Azure Static Web Apps rewrites/injects the standard Authorization header when proxying to managed
  // functions, so clients send the Firebase ID token in X-Firebase-Auth.
  const token = (request.headers.get("x-firebase-auth") || "").trim();
  if (!token) return null;
  try {
    ensureFirebaseAdmin();
    const decoded = await getAuth().verifyIdToken(token);
    return {
      uid: decoded.uid,
      email: (decoded.email || "").toLowerCase(),
      name: decoded.name || (decoded.email || "").split("@")[0] || "Learner",
    };
  } catch {
    return null;
  }
}
