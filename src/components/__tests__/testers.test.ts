import { describe, expect, it, vi } from "vitest";
import { addGroupMember, joinTesters, testersConfig } from "../../../api/lib/testers.mjs";

const ENV = {
  TESTERS_GOOGLE_CLIENT_ID: "123.apps.googleusercontent.com",
  TESTERS_GROUP_EMAIL: "testers@xtinex.com",
  TESTERS_SA_KEY_JSON: '{"client_email":"sa@x.iam.gserviceaccount.com","private_key":"k"}',
};

describe("testers endpoint config", () => {
  it("is off until the client ID, group and key are all set", () => {
    expect(testersConfig({}).enabled).toBe(false);
    expect(testersConfig({ ...ENV, TESTERS_SA_KEY_JSON: "" }).enabled).toBe(false);
    const c = testersConfig(ENV);
    expect(c.enabled).toBe(true);
    expect(c.playUrl).toBe("https://play.google.com/apps/testing/com.xtinex.xora");
    expect(testersConfig({ ...ENV, ANDROID_PACKAGE: "com.x.y" }).storeUrl).toBe("https://play.google.com/store/apps/details?id=com.x.y");
  });
});

describe("Goti Striker's setting names", () => {
  it("reads them so Goti's settings can be copied over unchanged", () => {
    const c = testersConfig({
      GOOGLE_CLIENT_ID: "989.apps.googleusercontent.com",
      GOTI_TESTER_GROUP_EMAIL: "testers@xtinex.com",
      GOOGLE_SERVICE_ACCOUNT_CLIENT_EMAIL: "sa@x.iam.gserviceaccount.com",
      GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY: "-----BEGIN PRIVATE KEY-----\\nabc\\n-----END PRIVATE KEY-----\\n",
      GOOGLE_WORKSPACE_ADMIN_EMAIL: "info@xtinex.com",
    });
    expect(c.enabled).toBe(true);
    expect(c.missing).toEqual([]);
    expect(c.adminSubject).toBe("info@xtinex.com");
    expect(JSON.parse(c.keyJson)).toEqual({ client_email: "sa@x.iam.gserviceaccount.com", private_key: "-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----\n" });
  });
  it("names what is missing, never values", () => {
    expect(testersConfig({ GOOGLE_CLIENT_ID: "x" }).missing).toHaveLength(2);
  });
});

describe("POST /api/testers/join", () => {
  const cfg = testersConfig(ENV);
  const verify = async (c: string) => (c === "good-credential-0123456789" ? { email: "pat@gmail.com", name: "Pat" } : null);

  it("adds a verified account and answers with the Play opt-in page", async () => {
    const add = vi.fn(async () => ({ added: true }));
    const r = await joinTesters({ credential: "good-credential-0123456789" }, cfg, { verify, add });
    expect(add).toHaveBeenCalledWith("pat@gmail.com");
    expect(r).toEqual({ status: 200, body: { success: true, email: "pat@gmail.com", alreadyMember: false, playUrl: cfg.playUrl, storeUrl: cfg.storeUrl } });
  });
  it("reports an account that is already in the group", async () => {
    const r = await joinTesters({ credential: "good-credential-0123456789" }, cfg, { verify, add: async () => ({ added: false }) });
    expect(r.body).toMatchObject({ success: true, alreadyMember: true });
  });
  it("refuses an unverified sign-in without touching the group", async () => {
    const add = vi.fn();
    const r = await joinTesters({ credential: "forged" }, cfg, { verify, add });
    expect(r.status).toBe(401);
    expect(add).not.toHaveBeenCalled();
  });
  it("answers 503 while not configured and 502 when Google refuses", async () => {
    expect((await joinTesters({ credential: "x" }, testersConfig({}))).status).toBe(503);
    const r = await joinTesters({ credential: "good-credential-0123456789" }, cfg, { verify, add: async () => { throw new Error("403"); } });
    expect(r.status).toBe(502);
    expect(r.body.success).toBe(false);
  });
});

describe("Directory API call", () => {
  const getToken = async () => "tok";
  it("posts a MEMBER to the group and treats 409 as already a member", async () => {
    const calls: [string, RequestInit][] = [];
    const ok = (async (u: string, init: RequestInit) => (calls.push([u, init]), new Response("{}", { status: 200 }))) as unknown as typeof fetch;
    expect(await addGroupMember({ groupEmail: "testers@xtinex.com", email: "pat@gmail.com", keyJson: "{}", adminSubject: "" }, ok, getToken)).toEqual({ added: true });
    expect(calls[0][0]).toBe("https://admin.googleapis.com/admin/directory/v1/groups/testers%40xtinex.com/members");
    expect(JSON.parse(String(calls[0][1].body))).toMatchObject({ email: "pat@gmail.com", role: "MEMBER" });
    expect((calls[0][1].headers as Record<string, string>).Authorization).toBe("Bearer tok");
    const dup = (async () => new Response("{}", { status: 409 })) as unknown as typeof fetch;
    expect(await addGroupMember({ groupEmail: "g@x.com", email: "a@b.com", keyJson: "{}", adminSubject: "" }, dup, getToken)).toEqual({ added: false });
    const denied = (async () => new Response("Not Authorized", { status: 403 })) as unknown as typeof fetch;
    await expect(addGroupMember({ groupEmail: "g@x.com", email: "a@b.com", keyJson: "{}", adminSubject: "" }, denied, getToken)).rejects.toThrow(/403/);
  });
});
