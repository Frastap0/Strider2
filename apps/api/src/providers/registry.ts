import type { DataSource, ProviderAdapter } from "@strider2/shared";
import { MockProvider } from "./mockProvider.js";
import { GarminProvider } from "./garminProvider.js";
import { FitbitProvider } from "./fitbitProvider.js";
import { GoogleFitProvider } from "./googleFitProvider.js";

const providers: Record<Exclude<DataSource, "manual">, ProviderAdapter> = {
  mock: new MockProvider(),
  garmin: new GarminProvider(),
  fitbit: new FitbitProvider(),
  google_fit: new GoogleFitProvider(),
};

export function getProvider(source: DataSource): ProviderAdapter {
  if (source === "manual") {
    throw new Error("Manual entries don't sync through a provider adapter.");
  }
  return providers[source];
}

export function listProviders(): ProviderAdapter[] {
  return Object.values(providers);
}
