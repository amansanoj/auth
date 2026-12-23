import { Devices, SignOut, Trash } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button } from "../../components/ui";

interface SessionItem {
  id: string;
  createdAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

export function SessionsPage() {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/account/sessions");
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { sessions: SessionItem[] };
      setSessions(data.sessions);
    } catch {
      setError("Unable to load active sessions.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  const revokeSession = async (id: string) => {
    await fetch(`/api/account/sessions/${id}`, { method: "DELETE" });
    await loadSessions();
  };

  const revokeOthers = async () => {
    await fetch("/api/account/sessions/revoke-others", { method: "POST" });
    await loadSessions();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text)]">Sessions</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Active Auth sessions. Revoking a session does not automatically log out independent
            relying application sessions.
          </p>
        </div>
        {sessions.length > 1 && (
          <Button type="button" variant="outline" size="sm" onClick={revokeOthers}>
            <SignOut size={14} aria-hidden="true" />
            <span>Sign out other sessions</span>
          </Button>
        )}
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}
      {loading ? (
        <p className="text-sm text-[var(--muted-foreground)]">Loading sessions...</p>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)]">
          {sessions.map((s) => (
            <li key={s.id} className="flex flex-wrap items-start justify-between gap-4 p-4">
              <div className="flex items-start gap-3">
                <Devices
                  size={20}
                  className="mt-0.5 shrink-0 text-[var(--primary)]"
                  aria-hidden="true"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-[var(--text)]">
                      {s.userAgent ? s.userAgent.slice(0, 72) : "Browser session"}
                    </span>
                    {s.isCurrent && <Badge variant="primary">Current</Badge>}
                  </div>
                  <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">
                    {s.ipAddress ?? "IP unavailable"} · Created{" "}
                    {new Date(s.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>
              {!s.isCurrent && (
                <Button type="button" variant="ghost" size="sm" onClick={() => revokeSession(s.id)}>
                  <Trash size={14} aria-hidden="true" />
                  <span>Revoke</span>
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
