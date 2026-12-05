// @vitest-environment jsdom
// Where people end up: after signing in, from "Get Started", on protected pages and on old addresses.
import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ enabled: true, ready: true, user: null as null | { uid: string; email: string; name: string; emailVerified: boolean }, isAdmin: false }));
vi.mock("@/auth/AuthProvider", () => ({
  useAuth: () => ({ ...auth, api: async () => ({ getIdToken: async () => "t" }) }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  isAdminUser: () => false,
}));

import { AuthPage, RequireAuth } from "@/auth/AuthPage";
import { Header } from "@/components/Header";
import { App } from "@/App";

const here = () => location.pathname + location.search;
const signIn = () => (auth.user = { uid: "u1", email: "a@b.c", name: "A", emailVerified: true });

beforeEach(() => {
  auth.user = null;
  sessionStorage.clear();
  window.scrollTo = () => {};
});
afterEach(cleanup);

describe("Get Started (header and mobile menu)", () => {
  it("opens sign-up for visitors, not the course", () => {
    history.replaceState(null, "", "/");
    const { container } = render(<Header />);
    const ctas = [...container.querySelectorAll("a.btn")].filter((a) => /Get Started/.test(a.textContent || ""));
    expect(ctas.length).toBeGreaterThan(0);
    for (const a of ctas) expect(a.getAttribute("href")).toBe("/signup");
  });
  it("opens the dashboard for signed-in people", () => {
    signIn();
    history.replaceState(null, "", "/");
    const { container } = render(<Header />);
    const ctas = [...container.querySelectorAll("a.btn")].filter((a) => /My Dashboard/.test(a.textContent || ""));
    expect(ctas.length).toBeGreaterThan(0);
    for (const a of ctas) expect(a.getAttribute("href")).toBe("/dashboard");
  });
});

describe("after signing in", () => {
  const cases: [string, string][] = [
    ["/signin", "/dashboard"],
    ["/signup", "/dashboard"],
    ["/signin?next=%2Fpricing", "/pricing"],
    ["/signin?next=%2Flearn%2Ffutures-edge", "/learn/futures-edge"],
    ["/signin?next=%2F%2Fevil.example", "/dashboard"],
    ["/signin?next=https%3A%2F%2Fevil.example", "/dashboard"],
    ["/signup?next=%2Fsignin", "/dashboard"],
  ];
  for (const [from, to] of cases) {
    it(`${from} → ${to}`, async () => {
      signIn();
      history.replaceState(null, "", from);
      render(<AuthPage initial={from.startsWith("/signup") ? "signup" : "signin"} />);
      await waitFor(() => expect(here()).toBe(to));
    });
  }
  it("stays on the form while signed out", () => {
    history.replaceState(null, "", "/signin?next=%2Fpricing");
    render(<AuthPage initial="signin" />);
    expect(here()).toBe("/signin?next=%2Fpricing");
  });
});

describe("pages that need an account", () => {
  it("send visitors to sign in and bring them back", async () => {
    history.replaceState(null, "", "/learn/futures-edge");
    render(<RequireAuth path="/learn/futures-edge"><p>course</p></RequireAuth>);
    await waitFor(() => expect(here()).toBe("/signin?next=%2Flearn%2Ffutures-edge"));
  });
});

describe("old and guessed addresses", () => {
  for (const [from, to] of [["/login", "/signin"], ["/register?next=%2Fpricing", "/signup?next=%2Fpricing"], ["/plans", "/pricing"]] as const) {
    it(`${from} → ${to}`, async () => {
      history.replaceState(null, "", from);
      render(<App />);
      await waitFor(() => expect(here()).toBe(to));
    });
  }
});
