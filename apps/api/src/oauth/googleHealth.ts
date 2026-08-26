/**
 * Google Health API OAuth2 client.
 *
 * This is standard Google OAuth2 (authorization-code grant), the same
 * mechanics as any "Sign in with Google" / Google Cloud API integration —
 * high confidence this is correct as written. What's newer and less
 * documented is the Google Health API itself (see googleHealthProvider.ts),
 * so that's where to look first if something doesn't behave as expected.
 *
 * Setup (see README.md for the full walkthrough):
 *   1. Create a Google Cloud project, enable the Google Health API.
 *   2. OAuth consent screen: "Testing" publishing status is enough for
 *      personal use (avoids Google's full verification/security review,
 *      which is only required for public-facing apps) — add your own
 *      Google account as a test user, and add the scope below under
 *      "Add or remove scopes" (restricted scopes don't show by default).
 *   3. Create an OAuth 2.0 Client ID, type "Web application", with
 *      GOOGLE_HEALTH_REDIRECT_URI (below) as an authorized redirect URI.
 *      http://localhost redirect URIs are fine for personal/dev use — no
 *      public URL needed, unlike Garmin's webhook model.
 *   4. Set GOOGLE_HEALTH_CLIENT_ID / GOOGLE_HEALTH_CLIENT_SECRET in
 *      apps/api/.env (see .env.example).
 */

const AUTH_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";

/**
 * Activity/fitness scope for the Google Health API. If you need heart rate,
 * sleep, etc. beyond activity sessions, add the matching scopes here (see
 * https://developers.google.com/health/data-types) and re-consent.
 */
export const GOOGLE_HEALTH_SCOPES = [
  "https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly",
];

export interface GoogleOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function getGoogleHealthConfig(): GoogleOAuthConfig | null {
  const clientId = process.env.GOOGLE_HEALTH_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_HEALTH_CLIENT_SECRET;
  if (!clientId || !clientSecret) return null;
  const redirectUri =
    process.env.GOOGLE_HEALTH_REDIRECT_URI ?? `http://localhost:${process.env.PORT ?? 4000}/api/oauth/google_health/callback`;
  return { clientId, clientSecret, redirectUri };
}

export function buildAuthUrl(config: GoogleOAuthConfig, state: string): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: GOOGLE_HEALTH_SCOPES.join(" "),
    access_type: "offline", // request a refresh token
    prompt: "consent", // force the consent screen so we reliably get a refresh token
    state,
  });
  return `${AUTH_ENDPOINT}?${params.toString()}`;
}

export interface GoogleTokenResponse {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope: string;
  token_type: string;
}

async function postToken(config: GoogleOAuthConfig, body: Record<string, string>): Promise<GoogleTokenResponse> {
  const res = await fetch(TOKEN_ENDPOINT, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(body).toString(),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Google token endpoint returned ${res.status}: ${text}`);
  }
  return res.json() as Promise<GoogleTokenResponse>;
}

export function exchangeCode(config: GoogleOAuthConfig, code: string): Promise<GoogleTokenResponse> {
  return postToken(config, {
    code,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code",
  });
}

export function refreshAccessToken(config: GoogleOAuthConfig, refreshToken: string): Promise<GoogleTokenResponse> {
  return postToken(config, {
    refresh_token: refreshToken,
    client_id: config.clientId,
    client_secret: config.clientSecret,
    grant_type: "refresh_token",
  });
}
