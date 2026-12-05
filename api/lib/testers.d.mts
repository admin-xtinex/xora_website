export type TestersConfig = {
  googleClientId: string;
  groupEmail: string;
  keyJson: string;
  adminSubject: string;
  playUrl: string;
  storeUrl: string;
  enabled: boolean;
  missing: string[];
};
export function testersConfig(env?: Record<string, string | undefined>): TestersConfig;
export function verifyGoogleCredential(credential: unknown, clientId: string, client?: unknown): Promise<{ email: string; name: string } | null>;
export function serviceAccountToken(keyJson: string, adminSubject?: string): Promise<string>;
export function addGroupMember(
  opts: { groupEmail: string; email: string; keyJson: string; adminSubject?: string },
  fetchImpl?: typeof fetch,
  getToken?: (keyJson: string, adminSubject?: string) => Promise<string>,
): Promise<{ added: boolean }>;
export function joinTesters(
  body: unknown,
  cfg?: TestersConfig,
  deps?: { verify?: (credential: string) => Promise<{ email: string; name?: string } | null>; add?: (email: string) => Promise<{ added: boolean }> },
): Promise<{ status: number; body: Record<string, unknown> & { success: boolean }; error?: unknown }>;
