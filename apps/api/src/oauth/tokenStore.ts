import { db, persist, type OAuthTokenRecord } from "../db.js";
import { getGoogleHealthConfig, refreshAccessToken, type GoogleTokenResponse } from "./googleHealth.js";

const EXPIRY_BUFFER_MS = 60_000; // refresh a minute before actual expiry

export function saveGoogleHealthTokens(providerAccountId: string, tokens: GoogleTokenResponse): void {
  const existing = db.oauthTokens[providerAccountId];
  const record: OAuthTokenRecord = {
    providerAccountId,
    accessToken: tokens.access_token,
    // Google only returns a refresh_token on first consent (with prompt=consent
    // it should always be sent, but fall back to any previously stored one).
    refreshToken: tokens.refresh_token ?? existing?.refreshToken,
    expiresAt: Date.now() + tokens.expires_in * 1000,
    scope: tokens.scope,
  };
  db.oauthTokens[providerAccountId] = record;
  persist();
}

export function clearTokens(providerAccountId: string): void {
  delete db.oauthTokens[providerAccountId];
  persist();
}

/** Returns a currently-valid access token for this provider account, refreshing if needed. */
export async function getValidGoogleHealthAccessToken(providerAccountId: string): Promise<string> {
  const record = db.oauthTokens[providerAccountId];
  if (!record) {
    throw new Error(
      "No stored Google Health tokens for this account — reconnect it via the provider connect flow."
    );
  }

  if (Date.now() < record.expiresAt - EXPIRY_BUFFER_MS) {
    return record.accessToken;
  }

  if (!record.refreshToken) {
    throw new Error("Google Health access token expired and no refresh token was stored — reconnect the account.");
  }

  const config = getGoogleHealthConfig();
  if (!config) {
    throw new Error("GOOGLE_HEALTH_CLIENT_ID / GOOGLE_HEALTH_CLIENT_SECRET are not set.");
  }

  const refreshed = await refreshAccessToken(config, record.refreshToken);
  saveGoogleHealthTokens(providerAccountId, refreshed);
  return refreshed.access_token;
}
