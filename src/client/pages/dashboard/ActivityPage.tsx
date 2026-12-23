import { ClockCounterClockwise } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Alert, Badge } from "../../components/ui";

interface SecurityEventItem {
  id: string;
  eventType: string;
  description: string;
  ipAddress: string | null;
  createdAt: string;
}

export function ActivityPage() {
  const [events, setEvents] = useState<SecurityEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/account/activity")
      .then(async (res) => {
        if (!res.ok) throw new Error();
        return res.json() as Promise<{ events: SecurityEventItem[] }>;
      })
      .then((d) => setEvents(d.events))
      .catch(() => setError("Unable to load security activity."))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="text-2xl font-semibold text-[var(--text)]">Activity</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Recent authentication, credential, and authorization events.
        </p>
      </div>

      {error && <Alert variant="destructive">{error}</Alert>}
      {loading ? (
        <p className="text-sm text-[var(--muted-foreground)]">Loading activity...</p>
      ) : events.length === 0 ? (
        <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-6 text-sm text-[var(--muted-foreground)]">
          No security events recorded yet.
        </div>
      ) : (
        <ul className="divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)]">
          {events.map((ev) => (
            <li key={ev.id} className="flex items-start gap-3 p-4">
              <ClockCounterClockwise
                size={18}
                className="mt-0.5 shrink-0 text-[var(--primary)]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-medium text-[var(--text)]">{ev.description}</p>
                  <Badge variant="neutral">{ev.eventType}</Badge>
                </div>
                <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">
                  {new Date(ev.createdAt).toLocaleString()}
                  {ev.ipAddress ? ` · ${ev.ipAddress}` : ""}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
