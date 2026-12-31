export type GoogleIdentity = {
  sub: string;
  email: string;
  name?: string;
};

export function googleAuthEnabled() {
  return process.env.GOOGLE_AUTH_ENABLED === 'true' && Boolean(process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID);
}

export async function verifyGoogleCredential(credential: string): Promise<GoogleIdentity | null> {
  const response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) return null;
  const payload = await response.json() as Record<string, unknown>;
  const expiresAt = Number(payload.exp);
  if (
    payload.aud !== process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ||
    !['accounts.google.com', 'https://accounts.google.com'].includes(String(payload.iss)) ||
    !payload.sub ||
    !payload.email ||
    !['true', true].includes(payload.email_verified as boolean | string) ||
    !Number.isFinite(expiresAt) ||
    expiresAt <= Math.floor(Date.now() / 1000)
  ) return null;

  return {
    sub: String(payload.sub),
    email: String(payload.email).toLowerCase().trim(),
    name: typeof payload.name === 'string' ? payload.name.trim() : undefined,
  };
}
