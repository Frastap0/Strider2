import { Router } from "express";
import { z } from "zod";
import type { DataSource, ProviderAccount } from "@strider2/shared";
import { db, persist } from "../db.js";
import { listProviders } from "../providers/registry.js";
import { clearTokens } from "../oauth/tokenStore.js";

const router: Router = Router();

const SOURCES: DataSource[] = ["garmin", "google_health", "mock"];

/** What provider adapters exist and whether each is live-configured (has real credentials). */
router.get("/catalog", (_req, res) => {
  res.json(
    listProviders().map((p) => ({ source: p.source, configured: p.isConfigured() }))
  );
});

router.get("/:athleteId", (req, res) => {
  const accounts = Object.values(db.providerAccounts).filter((a) => a.athleteId === req.params.athleteId);
  res.json(accounts);
});

const connectSchema = z.object({
  provider: z.enum(SOURCES as [DataSource, ...DataSource[]]),
});

/**
 * Connect a provider account directly — for `mock` (no auth needed) and, for
 * now, `garmin` (still a placeholder pending its OAuth1.0a implementation).
 * `google_health` has a real OAuth2 flow (see routes/oauth.ts) and isn't
 * connectable this way — it needs a real access token, not just a row in the
 * table.
 */
router.post("/:athleteId/connect", (req, res) => {
  const athlete = db.athletes[req.params.athleteId];
  if (!athlete) return res.status(404).json({ error: "Athlete not found" });

  const parsed = connectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  if (parsed.data.provider === "google_health") {
    return res.status(400).json({
      error: "google_health connects via OAuth — call GET /api/oauth/google_health/auth-url and redirect the browser there instead.",
    });
  }

  const id = `pa_${Date.now().toString(36)}`;
  const account: ProviderAccount = {
    id,
    athleteId: athlete.id,
    provider: parsed.data.provider,
    connectedAt: new Date().toISOString(),
    status: "connected",
  };
  db.providerAccounts[id] = account;
  persist();
  res.status(201).json(account);
});

router.post("/:athleteId/:accountId/disconnect", (req, res) => {
  const account = db.providerAccounts[req.params.accountId];
  if (!account || account.athleteId !== req.params.athleteId) {
    return res.status(404).json({ error: "Provider account not found" });
  }
  account.status = "disconnected";
  if (account.provider === "google_health") {
    clearTokens(account.id);
  }
  persist();
  res.json(account);
});

export default router;
