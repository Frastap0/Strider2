import { Router } from "express";
import { z } from "zod";
import type { DataSource, ProviderAccount } from "@strider2/shared";
import { db, persist } from "../db.js";
import { listProviders } from "../providers/registry.js";

const router: Router = Router();

const SOURCES: DataSource[] = ["garmin", "fitbit", "google_fit", "mock"];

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
 * Connect a provider account. For `mock`, this "just works" (no OAuth needed).
 * For a real provider, this is the point where a client would instead be
 * redirected through that provider's OAuth consent screen; wiring a real
 * `authUrl` here is the natural next step once credentials exist.
 */
router.post("/:athleteId/connect", (req, res) => {
  const athlete = db.athletes[req.params.athleteId];
  if (!athlete) return res.status(404).json({ error: "Athlete not found" });

  const parsed = connectSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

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
  persist();
  res.json(account);
});

export default router;
