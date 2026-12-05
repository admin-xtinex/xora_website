// @vitest-environment jsdom
import { describe, expect, it, beforeEach } from "vitest";
import { ALIASES, safeNext, signInFor, startHref } from "../redirects";
import { savePendingLaunch, takePendingLaunch } from "@/billing/launch";

describe("after signing in", () => {
  it("goes to the dashboard when no page asked for sign-in", () => {
    expect(safeNext(null)).toBe("/dashboard");
    expect(safeNext("")).toBe("/dashboard");
  });
  it("returns to the page that asked", () => {
    expect(safeNext("/pricing")).toBe("/pricing");
    expect(safeNext("/learn/futures-edge/t05")).toBe("/learn/futures-edge/t05");
    expect(safeNext("/account/subscription")).toBe("/account/subscription");
  });
  it("never leaves the site", () => {
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "evil"]) {
      expect(safeNext(bad)).toBe("/dashboard");
    }
  });
  it("never loops back to the sign-in or sign-up form", () => {
    for (const loop of ["/signin", "/signup", "/signin?next=/x", "/signup/", "/signin#top"]) expect(safeNext(loop)).toBe("/dashboard");
  });
  it("builds the sign-in address with a safe return page", () => {
    expect(signInFor("/pricing")).toBe("/signin?next=%2Fpricing");
    expect(signInFor("//evil.example")).toBe("/signin?next=%2Fdashboard");
  });
});

describe("Get Started", () => {
  it("is sign-up for visitors and the dashboard for signed-in people, never the course", () => {
    expect(startHref(false)).toBe("/signup");
    expect(startHref(true)).toBe("/dashboard");
  });
});

describe("old and guessed addresses", () => {
  it("move to the page that exists now", () => {
    expect(ALIASES["/login"]).toBe("/signin");
    expect(ALIASES["/register"]).toBe("/signup");
    expect(ALIASES["/portfolio"]).toBe("/dashboard");
    expect(ALIASES["/account"]).toBe("/dashboard");
    expect(ALIASES["/subscription"]).toBe("/account/subscription");
  });
  it("never point at another alias or off the site", () => {
    for (const to of Object.values(ALIASES)) {
      expect(to.startsWith("/") && !to.startsWith("//")).toBe(true);
      expect(ALIASES[to]).toBeUndefined();
    }
  });
});

describe("Start for ₹1 across sign-in", () => {
  beforeEach(() => sessionStorage.clear());
  it("remembers the plan once", () => {
    savePendingLaunch("trader");
    expect(takePendingLaunch()).toBe("trader");
    expect(takePendingLaunch()).toBeNull();
  });
  it("forgets it after 30 minutes", () => {
    savePendingLaunch("starter", 0);
    expect(takePendingLaunch(31 * 60 * 1000)).toBeNull();
  });
  it("ignores anything that is not a plan", () => {
    sessionStorage.setItem("xora.pendingLaunch", JSON.stringify({ tier: "course", at: Date.now() }));
    expect(takePendingLaunch()).toBeNull();
    sessionStorage.setItem("xora.pendingLaunch", "{bad json");
    expect(takePendingLaunch()).toBeNull();
  });
});
