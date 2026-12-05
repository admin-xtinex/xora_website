// XORA Android closed testing on Google Play.
//
// How it works: the closed-testing track in Play Console lists a Google Group as its testers. Anyone who joins
// that group with the Google account they use in the Play Store can then accept the test and install the app.
// The group must let anyone join (Google Groups → Group settings → "Who can join the group: Anyone on the web").
//
// Set in .env.production:
//   VITE_TESTERS_GROUP_URL  the group's join page, e.g. https://groups.google.com/g/xora-testers
//   VITE_ANDROID_PACKAGE    the app's package name (default com.xtinex.xora)
// Until VITE_TESTERS_GROUP_URL is set, every "Test XORA" button stays hidden, so nothing half-finished goes live.

const env = import.meta.env;

const groupUrl = (env.VITE_TESTERS_GROUP_URL || "").trim();
const pkg = (env.VITE_ANDROID_PACKAGE || "com.xtinex.xora").trim();

export const TESTING = {
  enabled: /^https:\/\/groups\.google\.com\//.test(groupUrl),
  groupUrl,
  optInUrl: `https://play.google.com/apps/testing/${pkg}`,
  storeUrl: `https://play.google.com/store/apps/details?id=${pkg}`,
  /** A shareable address that opens the join steps on the home page. */
  path: "/test",
} as const;

export const TESTING_COPY = {
  cta: "Test the XORA app",
  kicker: "Closed testing · Android",
  title: "Join the XORA app test",
  intro:
    "The XORA Android app is in closed testing on Google Play. Join with the Google account you use in the Play Store on your phone, try the app, and tell us what to improve before the public release.",
  steps: [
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
  note: "Android only. The test app is pre-release and may have bugs. To leave the test, leave the group or tap “Leave the program” on the Google Play testing page.",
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
