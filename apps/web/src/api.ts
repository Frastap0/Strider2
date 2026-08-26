import type {
  Activity,
  AdaptationEvent,
  AthleteProfile,
  Goal,
  ProviderAccount,
  TrainingLoadPoint,
  TrainingPlan,
} from "@strider2/shared";

const BASE = "/api";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error ? JSON.stringify(body.error) : `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getAthlete: (id: string) => request<AthleteProfile>(`/athletes/${id}`),
  getGoals: (athleteId: string) => request<Goal[]>(`/athletes/${athleteId}/goals`),
  getProviderCatalog: () => request<{ source: string; configured: boolean }[]>(`/providers/catalog`),
  getProviderAccounts: (athleteId: string) => request<ProviderAccount[]>(`/providers/${athleteId}`),
  connectProvider: (athleteId: string, provider: string) =>
    request<ProviderAccount>(`/providers/${athleteId}/connect`, {
      method: "POST",
      body: JSON.stringify({ provider }),
    }),
  /** google_health connects via OAuth — get the consent URL and redirect the browser to it. */
  getGoogleHealthAuthUrl: (athleteId: string) =>
    request<{ authUrl: string }>(`/oauth/google_health/auth-url?athleteId=${encodeURIComponent(athleteId)}`),
  sync: (athleteId: string) =>
    request<{ newActivities: number; providerErrors: unknown[]; adaptationEvents: AdaptationEvent[]; plan: TrainingPlan | null }>(
      `/sync/${athleteId}`,
      { method: "POST" }
    ),
  getActivities: (athleteId: string) => request<Activity[]>(`/activities/${athleteId}`),
  getPlan: (athleteId: string) => request<TrainingPlan>(`/plan/${athleteId}`),
  generatePlan: (athleteId: string, goalId: string) =>
    request<TrainingPlan>(`/plan/${athleteId}/generate`, {
      method: "POST",
      body: JSON.stringify({ goalId }),
    }),
  getLoad: (athleteId: string) => request<TrainingLoadPoint[]>(`/plan/${athleteId}/load`),
  getAdaptationEvents: (athleteId: string) => request<AdaptationEvent[]>(`/plan/${athleteId}/adaptation-events`),
};
