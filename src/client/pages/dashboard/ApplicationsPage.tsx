import { AppWindow, Trash } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button } from "../../components/ui";

interface GrantItem {
  id: string;
  clientId: string;
  clientName: string | null;
  clientUri: string | null;
  scopes: string[];
  resources: string[] | null;
  createdAt: string | null;
}

export function ApplicationsPage() {
  const [grants, setGrants] = useState<GrantItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadGrants = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/account/grants");
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { grants: GrantItem[] };
      setGrants(data.grants);
    } catch {
      setError("Unable to load connected applications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGrants();
  }, [loadGrants]);

  const revokeGrant = async (clientId: string) => {
    await fetch(`/api/account/grants/${encodeURIComponent(clientId)}`, { method: "DELETE" });
    await loadGrants();
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="text-2xl font-semibold text-[var(--text)]">Applications</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Applications and MCP clients you have authorized. Revoking access invalidates refresh
          tokens immediately; short-lived JWT access tokens expire naturally.
        </p>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}
      {loading ? (
        <p className="text-sm text-[var(--muted-foreground)]">Loading applications...</p>
      ) : grants.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-6 text-sm text-[var(--muted-foreground)]">
          No connected applications authorized yet.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)]">
          {grants.map((g) => (
            <li key={g.id} className="flex flex-wrap items-start justify-between gap-4 p-4">
              <div className="flex items-start gap-3">
                <AppWindow
                  size={20}
                  className="mt-0.5 shrink-0 text-[var(--primary)]"
                  aria-hidden="true"
                />
                <div>
                  <p className="text-sm font-semibold text-[var(--text)]">
                    {g.clientName ?? g.clientId}
                  </p>
                  {g.clientUri && (
                    <p className="mt-0.5 font-mono text-xs text-[var(--muted-foreground)]">
                      {g.clientUri}
                    </p>
                  )}
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(g.scopes ?? []).map((s) => (
                      <Badge key={s} variant="neutral">
                        {s}
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => revokeGrant(g.clientId)}
              >
                <Trash size={14} aria-hidden="true" />
                <span>Revoke</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
