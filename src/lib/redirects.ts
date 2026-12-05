// Where people land: after signing in, from "Get Started", and from old or guessed addresses.
// One place for these rules so every page sends people to the same places.

/** Where a signed-in person goes when nothing else asked for a page. */
export const HOME_SIGNED_IN = "/dashboard";

const AUTH_PAGES = new Set(["/signin", "/signup"]);

/**
 * The page to open after signing in: ?next= when it is a page on this site, otherwise the dashboard.
 * "//host", "/\host" and full URLs would leave the site; /signin and /signup would loop back to the form.
 */
export function safeNext(raw: string | null | undefined): string {
  const n = (raw || "").trim();
  if (!n.startsWith("/") || n.startsWith("//") || n.includes("\\")) return HOME_SIGNED_IN;
  const path = (n.split(/[?#]/)[0] || "/").replace(/\/+$/, "") || "/";
  return AUTH_PAGES.has(path) ? HOME_SIGNED_IN : n;
}

/** The sign-in address that brings the person back to `next` afterwards. */
export const signInFor = (next: string) => "/signin?next=" + encodeURIComponent(safeNext(next));

/** "Get Started": new visitors create an account (and land on their dashboard); signed-in people go to it. */
export const startHref = (signedIn: boolean) => (signedIn ? HOME_SIGNED_IN : "/signup");

/** Addresses people type or old links use, and where they now live. */
export const ALIASES: Record<string, string> = {
  "/login": "/signin",
  "/log-in": "/signin",
  "/sign-in": "/signin",
  "/register": "/signup",
  "/sign-up": "/signup",
  "/account": "/dashboard",
  "/my-account": "/dashboard",
  "/portfolio": "/dashboard",
  "/profile": "/dashboard",
  "/settings": "/dashboard",
  "/subscription": "/account/subscription",
  "/billing": "/account/subscription",
  "/plans": "/pricing",
};

/** Is the page the person asked for part of the course (so the sign-in page can say so)? */
export const isCoursePath = (p: string) => p === "/course" || p.startsWith("/learn/") || p === "/learn";
