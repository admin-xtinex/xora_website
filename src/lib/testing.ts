// XORA Android closed testing on Google Play.
//
// Automatic (preferred): the visitor signs in with Google, POST /api/testers/join (api/lib/testers.mjs) adds that
// account to the testers Google Group listed on the Play closed-testing track, and Google Play's opt-in page opens.
// It turns on by itself once the Azure Static Web App has the TESTERS_* settings; /api/testers/config says so.
//
// Links only (fallback): with VITE_TESTERS_GROUP_URL set in .env.production and the endpoint not configured, the
// dialog shows three links instead (join the group yourself → become a tester → install).
// With neither, every "Test the XORA app" button stays hidden.
import { useEffect, useState } from "react";

const env = import.meta.env;
const pkg = (env.VITE_ANDROID_PACKAGE || "com.xtinex.xora").trim();
const groupUrl = (env.VITE_TESTERS_GROUP_URL || "").trim();

export type TestingConfig = {
  mode: "auto" | "links" | "off";
  googleClientId: string;
  groupUrl: string;
  optInUrl: string;
  storeUrl: string;
};

const LINKS_ONLY: TestingConfig = {
  mode: /^https:\/\/groups\.google\.com\//.test(groupUrl) ? "links" : "off",
  googleClientId: "",
  groupUrl,
  optInUrl: `https://play.google.com/apps/testing/${pkg}`,
  storeUrl: `https://play.google.com/store/apps/details?id=${pkg}`,
};

export const TESTING_PATH = "/test";

let pending: Promise<TestingConfig> | null = null;

export function loadTestingConfig(): Promise<TestingConfig> {
  if (!pending) {
    pending = fetch("/api/testers/config", { headers: { Accept: "application/json" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { enabled?: boolean; googleClientId?: string; playUrl?: string; storeUrl?: string } | null) =>
        c?.enabled && c.googleClientId
          ? { ...LINKS_ONLY, mode: "auto" as const, googleClientId: c.googleClientId, optInUrl: c.playUrl || LINKS_ONLY.optInUrl, storeUrl: c.storeUrl || LINKS_ONLY.storeUrl }
          : LINKS_ONLY,
      )
      .catch(() => LINKS_ONLY);
  }
  return pending;
}

/** null while loading; mode "off" hides every entry point. */
export function useTestingConfig(): TestingConfig | null {
  const [cfg, setCfg] = useState<TestingConfig | null>(null);
  useEffect(() => {
    let live = true;
    loadTestingConfig().then((c) => live && setCfg(c));
    return () => {
      live = false;
    };
  }, []);
  return cfg;
}

export type JoinResult =
  | { ok: true; alreadyMember: boolean; playUrl: string; storeUrl: string; email: string }
  | { ok: false; message: string };

export async function joinTesters(credential: string): Promise<JoinResult> {
  try {
    const res = await fetch("/api/testers/join", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ credential }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success || !data.playUrl) {
      return { ok: false, message: data?.message || "We couldn't enable testing access right now. Please try again in a minute." };
    }
    return { ok: true, alreadyMember: Boolean(data.alreadyMember), playUrl: data.playUrl, storeUrl: data.storeUrl || LINKS_ONLY.storeUrl, email: data.email || "" };
  } catch {
    return { ok: false, message: "We couldn't reach XORA. Check your connection and try again." };
  }
}

export const TESTING_COPY = {
  cta: "Test the XORA app",
  kicker: "Closed testing · Android",
  title: "Join the XORA app test",
  intro:
    "The XORA Android app is in closed testing on Google Play. Continue with the Google account you use in the Play Store on your phone, try the app, and tell us what to improve before the public release.",
  autoSteps: ["Google account verified", "Turning on test access", "Opening Google Play"],
  doneTitle: "You’re in",
  doneNew: "Test access is on for {email}. On Google Play, tap “Become a tester”, then install XORA.",
  doneExisting: "{email} already has test access. On Google Play, tap “Become a tester” if you haven’t yet, then install XORA.",
  doneHint: "If Google Play says the app isn’t available yet, wait a minute and open it again.",
  linkSteps: [
    {
      title: "Join the XORA testers group",
      line: "Opens Google Groups. Sign in with your Play Store Google account and tap “Join group”.",
      action: "Join the group",
    },
    {
      title: "Accept the test on Google Play",
      line: "Tap “Become a tester”. If it says the app isn’t available yet, wait a few minutes after joining and try again.",
      action: "Become a tester",
    },
    {
      title: "Install XORA",
      line: "Open XORA in the Play Store on the same account and install it.",
      action: "Open Google Play",
    },
  ],
  note: "Android only. The test app is pre-release and may have bugs. To leave the test, tap “Leave the program” on the Google Play testing page.",
} as const;

const OPEN_EVENT = "xora:test-open";

/** Opens the join dialog from anywhere on the site (header, hero, final call to action). */
export function openTestDialog() {
  window.dispatchEvent(new Event(OPEN_EVENT));
}

export function onTestDialogOpen(cb: () => void) {
  window.addEventListener(OPEN_EVENT, cb);
  return () => window.removeEventListener(OPEN_EVENT, cb);
}
