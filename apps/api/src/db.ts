/**
 * Minimal persistence layer.
 *
 * v1 deliberately avoids a real database: the whole point of this scaffold
 * is to prove out the ingestion -> load model -> plan -> adaptation
 * architecture with mock data, without asking anyone to stand up Postgres
 * first. State lives in memory and is written through to a JSON file on
 * every mutation so `pnpm dev` survives restarts. Swapping this module for
 * Prisma/Postgres (or SQLite via better-sqlite3) is a drop-in next step —
 * nothing outside this file knows or cares how persistence works.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type {
  Activity,
  AdaptationEvent,
  AthleteProfile,
  Goal,
  ProviderAccount,
  TrainingPlan,
} from "@strider2/shared";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, "..", "data");
const DATA_FILE = path.join(DATA_DIR, "db.json");

/**
 * A stored OAuth2 token set for one connected provider account. Kept
 * separate from `ProviderAccount` (which the frontend can read) — tokens
 * never leave the server.
 */
export interface OAuthTokenRecord {
  providerAccountId: string;
  accessToken: string;
  refreshToken?: string;
  /** Epoch ms. */
  expiresAt: number;
  scope?: string;
}

export interface DbShape {
  athletes: Record<string, AthleteProfile>;
  goals: Record<string, Goal>;
  activities: Record<string, Activity>;
  plans: Record<string, TrainingPlan>;
  providerAccounts: Record<string, ProviderAccount>;
  adaptationEvents: Record<string, AdaptationEvent>;
  oauthTokens: Record<string, OAuthTokenRecord>;
}

function emptyDb(): DbShape {
  return {
    athletes: {},
    goals: {},
    activities: {},
    plans: {},
    providerAccounts: {},
    adaptationEvents: {},
    oauthTokens: {},
  };
}

function load(): DbShape {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf-8");
    return { ...emptyDb(), ...JSON.parse(raw) };
  } catch {
    return emptyDb();
  }
}

export const db: DbShape = load();

export function persist(): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2));
}

export function resetDb(): void {
  for (const key of Object.keys(db) as (keyof DbShape)[]) {
    db[key] = {} as never;
  }
  persist();
}
