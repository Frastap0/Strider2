import type { ProviderAccount } from "@strider2/shared";

interface Catalog {
  source: string;
  configured: boolean;
}

interface Props {
  catalog: Catalog[];
  accounts: ProviderAccount[];
  onConnect: (provider: string) => void;
  onSync: () => void;
  syncing: boolean;
}

const PROVIDER_LABEL: Record<string, string> = {
  garmin: "Garmin",
  google_health: "Google Health (Fitbit + Pixel Watch)",
  mock: "Mock (sample data)",
};

export function ProviderConnections({ catalog, accounts, onConnect, onSync, syncing }: Props) {
  return (
    <div className="card">
      <h2>Connected data sources</h2>
      <div className="provider-list">
        {catalog.map((p) => {
          const account = accounts.find((a) => a.provider === p.source && a.status === "connected");
          return (
            <div key={p.source} className="provider-row">
              <span>{PROVIDER_LABEL[p.source] ?? p.source}</span>
              {!p.configured && p.source !== "mock" && (
                <span className="muted small">no live credentials — see docs/ARCHITECTURE.md</span>
              )}
              {account ? (
                <span className="pill pill--connected">Connected</span>
              ) : (
                <button onClick={() => onConnect(p.source)} disabled={!p.configured && p.source !== "mock"}>
                  Connect
                </button>
              )}
            </div>
          );
        })}
      </div>
      <button className="primary" onClick={onSync} disabled={syncing || accounts.length === 0}>
        {syncing ? "Syncing…" : "Sync now"}
      </button>
    </div>
  );
}
