import type { DataSource, ProviderAdapter } from "@strider2/shared";
import { MockProvider } from "./mockProvider.js";
import { GarminProvider } from "./garminProvider.js";
import { GoogleHealthProvider } from "./googleHealthProvider.js";

const providers: Record<Exclude<DataSource, "manual">, ProviderAdapter> = {
  mock: new MockProvider(),
  garmin: new GarminProvider(),
  google_health: new GoogleHealthProvider(),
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
