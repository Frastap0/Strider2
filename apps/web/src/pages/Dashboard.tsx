import { useCallback, useEffect, useState } from "react";
import type {
  AdaptationEvent,
  AthleteProfile,
  Goal,
  ProviderAccount,
  TrainingLoadPoint,
  TrainingPlan,
} from "@strider2/shared";
import { api } from "../api.js";
import { TrainingLoadChart } from "../components/TrainingLoadChart.js";
import { WeekPlan } from "../components/WeekPlan.js";
import { ProviderConnections } from "../components/ProviderConnections.js";
import { AdaptationFeed } from "../components/AdaptationFeed.js";

const ATHLETE_ID = "athlete_demo";

export function Dashboard() {
  const [athlete, setAthlete] = useState<AthleteProfile | null>(null);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [catalog, setCatalog] = useState<{ source: string; configured: boolean }[]>([]);
  const [accounts, setAccounts] = useState<ProviderAccount[]>([]);
  const [plan, setPlan] = useState<TrainingPlan | null>(null);
  const [load, setLoad] = useState<TrainingLoadPoint[]>([]);
  const [events, setEvents] = useState<AdaptationEvent[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [a, g, cat, acc, l, ev] = await Promise.all([
        api.getAthlete(ATHLETE_ID),
        api.getGoals(ATHLETE_ID),
        api.getProviderCatalog(),
        api.getProviderAccounts(ATHLETE_ID),
        api.getLoad(ATHLETE_ID),
        api.getAdaptationEvents(ATHLETE_ID),
      ]);
      setAthlete(a);
      setGoals(g);
      setCatalog(cat);
      setAccounts(acc);
      setLoad(l);
      setEvents(ev);
      try {
        setPlan(await api.getPlan(ATHLETE_ID));
      } catch {
        setPlan(null);
      }
      setError(null);
    } catch (err) {
      setError(
        `${(err as Error).message}. Have you run the seed script? (pnpm seed, from the repo root)`
      );
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Pick up the redirect back from the Google Health OAuth callback.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const connected = params.get("connected");
    const oauthError = params.get("google_health_error");
    if (connected) setNotice(`Connected ${connected.replace("_", " ")}.`);
    if (oauthError) setError(`Google Health connection failed: ${oauthError}`);
    if (connected || oauthError) {
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  const handleConnect = async (provider: string) => {
    if (provider === "google_health") {
      const { authUrl } = await api.getGoogleHealthAuthUrl(ATHLETE_ID);
      window.location.href = authUrl; // full-page redirect through Google's consent screen
      return;
    }
    await api.connectProvider(ATHLETE_ID, provider);
    await refresh();
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await api.sync(ATHLETE_ID);
      await refresh();
    } finally {
      setSyncing(false);
    }
  };

  const handleGeneratePlan = async (goalId: string) => {
    await api.generatePlan(ATHLETE_ID, goalId);
    await refresh();
  };

  if (error) {
    return (
      <div className="empty-state">
        <p>{error}</p>
      </div>
    );
  }

  if (!athlete) {
    return <div className="empty-state">Loading…</div>;
  }

  return (
    <div className="dashboard">
      <header>
        <h1>Strider2</h1>
        <p className="muted">
          {athlete.name} · {athlete.sports.join(", ")}
        </p>
      </header>

      {notice && (
        <div className="card notice">
          {notice} <button onClick={() => setNotice(null)}>Dismiss</button>
        </div>
      )}

      <section className="card">
        <h2>Training load</h2>
        <TrainingLoadChart points={load} />
      </section>

      <div className="grid-2">
        <ProviderConnections
          catalog={catalog}
          accounts={accounts}
          onConnect={handleConnect}
          onSync={handleSync}
          syncing={syncing}
        />
        <div className="card">
          <h2>Goals</h2>
          {goals.length === 0 ? (
            <p className="muted">No goals yet.</p>
          ) : (
            <ul className="goal-list">
              {goals.map((g) => (
                <li key={g.id}>
                  <div>
                    <strong>{g.eventName}</strong> <span className="muted small">({g.priority}-race)</span>
                    <div className="muted small">{g.eventDate} · {g.targetDescription}</div>
                  </div>
                  <button onClick={() => handleGeneratePlan(g.id)}>{plan?.goalId === g.id ? "Regenerate plan" : "Generate plan"}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <section>
        <h2>Plan</h2>
        {!plan ? (
          <p className="muted">No plan yet — generate one from a goal above.</p>
        ) : (
          <div className="week-list">
            {plan.weeks.map((w) => (
              <WeekPlan key={w.weekStart} week={w} />
            ))}
          </div>
        )}
      </section>

      <AdaptationFeed events={events} />
    </div>
  );
}
