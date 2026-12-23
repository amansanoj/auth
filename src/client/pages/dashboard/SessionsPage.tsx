import { Devices, SignOut, Trash } from "@phosphor-icons/react";
import { useCallback, useEffect, useState } from "react";
import { Alert, Badge, Button, ConfirmButton } from "../../components/ui";

interface SessionItem {
  id: string;
  createdAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

function describeDevice(agent: string | null) {
  if (!agent) return "Unknown device";
  const browser = /Edg/.test(agent)
    ? "Edge"
    : /Firefox|FxiOS/.test(agent)
      ? "Firefox"
      : /Chrome|CriOS/.test(agent)
        ? "Chrome"
        : /Safari/.test(agent)
          ? "Safari"
          : "Browser";
  const system = agent.match(/iPhone|iPad|Android|Windows|Mac OS|Linux/)?.[0];
  return system ? `${browser} on ${system}` : browser;
}

export function SessionsPage() {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);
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
    const response = await fetch(`/api/account/sessions/${id}`, { method: "DELETE" });
    if (!response.ok) throw new Error();
    await loadSessions();
  };

  const revokeOthers = async () => {
    const response = await fetch("/api/account/sessions/revoke-others", { method: "POST" });
    if (!response.ok) throw new Error();
    await loadSessions();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div>
          <h1 className="text-3xl font-bold text-[var(--text)]">Sessions</h1>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Signing out here does not end sessions in connected applications.
          </p>
        </div>
        {sessions.length > 1 && (
          <ConfirmButton
            type="button"
            variant="outline"
            size="sm"
            action="Sign out other sessions"
            description={
              "Only this Auth session will remain signed in. Connected applications manage their own sessions."
            }
            onConfirm={revokeOthers}
          >
            <SignOut size={14} aria-hidden="true" />
            <span>Sign out other sessions</span>
          </ConfirmButton>
        )}
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}
      {loading ? (
        <p className="text-sm text-[var(--muted-foreground)]">Loading sessions…</p>
      ) : (
        <ul className="divide-y divide-[var(--border)]">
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
                      {describeDevice(s.userAgent)}
                    </span>
                    {s.isCurrent && <Badge variant="primary">Current</Badge>}
                  </div>
                  <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">
                    {s.ipAddress ?? "IP unavailable"} · Created{" "}
                    {new Date(s.createdAt).toLocaleString()} · Expires{" "}
                    {new Date(s.expiresAt).toLocaleString()}
                  </p>
                </div>
              </div>
              {!s.isCurrent && (
                <ConfirmButton
                  type="button"
                  variant="ghost"
                  size="sm"
                  action="Sign out this device"
                  description={"This browser will need to sign in again to access Auth."}
                  onConfirm={() => revokeSession(s.id)}
                >
                  <Trash size={14} aria-hidden="true" />
                  <span>Revoke</span>
                </ConfirmButton>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
