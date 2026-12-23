import { AppWindow, Trash } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Button, ConfirmButton } from "../../components/ui";
import { SCOPE_LABELS } from "../../lib/permissions";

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
    setError(null);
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
    const response = await fetch(`/api/account/grants/${encodeURIComponent(clientId)}`, {
      method: "DELETE",
    });
    if (!response.ok) throw new Error();
    await loadGrants();
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="text-3xl font-bold text-[var(--text)]">Applications</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Review which applications can access your account.
        </p>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}
      {loading ? (
        <p className="text-sm text-[var(--muted-foreground)]">Loading applications…</p>
      ) : error ? null : grants.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-6 text-sm text-[var(--muted-foreground)]">
          No connected applications authorized yet.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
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
                  {g.createdAt && (
                    <p className="text-sm text-[var(--muted-foreground)]">
                      Authorized {new Date(g.createdAt).toLocaleDateString()}
                    </p>
                  )}
                  {g.resources?.map((resource) => (
                    <p key={resource} className="font-mono text-xs">
                      {resource}
                    </p>
                  ))}
                  {g.clientUri && (
                    <p className="mt-0.5 font-mono text-xs text-[var(--muted-foreground)]">
                      {g.clientUri}
                    </p>
                  )}
                  <ul className="mt-3 space-y-2 text-sm">
                    {g.scopes.map((scope) => (
                      <li key={scope}>
                        {SCOPE_LABELS[scope]?.description ?? "Application permission"}{" "}
                        <code className="text-xs text-[var(--muted-foreground)]">{scope}</code>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <ConfirmButton
                type="button"
                variant="outline"
                size="sm"
                action="Revoke access"
                description={`Disconnect ${g.clientName ?? g.clientId}? Existing access tokens may still work until they expire.`}
                onConfirm={() => revokeGrant(g.clientId)}
              >
                <Trash size={14} aria-hidden="true" />
                <span>Revoke</span>
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
