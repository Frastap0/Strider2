import { Router } from "express";
import type { ProviderAccount } from "@strider2/shared";
import { db, persist } from "../db.js";
import { buildAuthUrl, exchangeCode, getGoogleHealthConfig } from "../oauth/googleHealth.js";
import { saveGoogleHealthTokens } from "../oauth/tokenStore.js";

const router: Router = Router();

const WEB_APP_URL = process.env.WEB_APP_URL ?? "http://localhost:5173";

/** Step 1: the frontend calls this to get the URL to send the browser to. */
router.get("/google_health/auth-url", (req, res) => {
  const athleteId = typeof req.query.athleteId === "string" ? req.query.athleteId : undefined;
  if (!athleteId || !db.athletes[athleteId]) {
    return res.status(400).json({ error: "Valid athleteId query param is required." });
  }

  const config = getGoogleHealthConfig();
  if (!config) {
    return res.status(400).json({
      error: "GOOGLE_HEALTH_CLIENT_ID / GOOGLE_HEALTH_CLIENT_SECRET are not set on the server (see .env.example).",
    });
  }

  // `state` round-trips the athleteId through Google so the callback knows
  // who to attach the resulting tokens to.
  res.json({ authUrl: buildAuthUrl(config, athleteId) });
});

/** Step 2: Google redirects the browser here after the user consents. */
router.get("/google_health/callback", async (req, res) => {
  const { code, state, error } = req.query as { code?: string; state?: string; error?: string };

  if (error) {
    return res.redirect(`${WEB_APP_URL}/?google_health_error=${encodeURIComponent(error)}`);
  }
  const athleteId = state;
  if (!code || !athleteId || !db.athletes[athleteId]) {
    return res.redirect(`${WEB_APP_URL}/?google_health_error=invalid_callback`);
  }

  const config = getGoogleHealthConfig();
  if (!config) {
    return res.redirect(`${WEB_APP_URL}/?google_health_error=not_configured`);
  }

  try {
    const tokens = await exchangeCode(config, code);

    let account = Object.values(db.providerAccounts).find(
      (a) => a.athleteId === athleteId && a.provider === "google_health"
    );
    if (!account) {
      const id = `pa_${Date.now().toString(36)}`;
      account = {
        id,
        athleteId,
        provider: "google_health",
        connectedAt: new Date().toISOString(),
        status: "connected",
      } satisfies ProviderAccount;
      db.providerAccounts[id] = account;
    } else {
      account.status = "connected";
      account.connectedAt = new Date().toISOString();
    }

    saveGoogleHealthTokens(account.id, tokens);
    persist();

    res.redirect(`${WEB_APP_URL}/?connected=google_health`);
  } catch (err) {
    console.error("Google Health OAuth callback failed:", err);
    res.redirect(`${WEB_APP_URL}/?google_health_error=${encodeURIComponent((err as Error).message)}`);
  }
});

export default router;
