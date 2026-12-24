import { useCallback, useEffect, useState } from "react";
import { Timestamp } from "../../components/Account";
import { Alert, Badge, Button, Disclosure, Input } from "../../components/ui";
import { networkLabel } from "../../lib/presentation";
import { AdminLayout } from "./AdminLayout";

interface AuditRow {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  targetLabel: string | null;
  outcome: string;
  ipAddress: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [targetType, setTargetType] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 25;

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        limit: String(limit + 1),
        offset: String(offset),
      });
      if (q.trim()) params.set("q", q.trim());
      if (targetType) params.set("targetType", targetType);
      const res = await fetch(`/api/admin/audit?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { logs: AuditRow[] };
      setLogs(data.logs);
    } catch {
      setError("Unable to load audit log.");
    } finally {
      setLoading(false);
    }
  }, [q, targetType, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  const pageRows = logs.slice(0, limit);
  const hasMore = logs.length > limit;

  return (
    <AdminLayout
      action={
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => window.location.assign("/api/admin/audit/export")}
        >
          Export JSON
        </Button>
      }
    >
      <div className="space-y-4">
        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="flex flex-col gap-3 sm:flex-row">
          <Input
            type="search"
            aria-label="Search audit log"
            placeholder="Search action, actor, or target…"
            value={q}
            onChange={(e) => {
              setOffset(0);
              setQ(e.target.value);
            }}
            className="sm:flex-1"
          />
          <select
            aria-label="Filter by target type"
            value={targetType}
            onChange={(e) => {
              setOffset(0);
              setTargetType(e.target.value);
            }}
            className="min-h-11 rounded-[var(--radius)] border border-[var(--input)] bg-[var(--background)] px-3 text-sm text-[var(--text)]"
          >
            <option value="">All targets</option>
            <option value="user">Users</option>
            <option value="oauth_client">OAuth clients</option>
            <option value="oauth_resource">Protected resources</option>
            <option value="invitation">Invitations</option>
            <option value="platform_setting">Settings</option>
            <option value="audit_log">Audit exports</option>
          </select>
        </div>

        {loading ? (
          <output className="description">Loading audit log…</output>
        ) : pageRows.length === 0 ? (
          <p className="meta">No audit events match the current filter.</p>
        ) : (
          <ul className="panel">
            {pageRows.map((entry) => (
              <li key={entry.id} className="panel-row flex-col items-stretch gap-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <code className="text-xs font-medium text-[var(--text)]">{entry.action}</code>
                    {entry.targetLabel && (
                      <span className="text-sm text-[var(--text)] truncate">
                        {entry.targetLabel}
                      </span>
                    )}
                    {entry.outcome !== "success" && (
                      <Badge variant="destructive">{entry.outcome}</Badge>
                    )}
                  </div>
                  <span className="meta shrink-0">
                    <Timestamp value={entry.createdAt} />
                  </span>
                </div>
                <p className="meta">
                  Actor: {entry.actorEmail ?? "System"}
                  {entry.actorRole ? ` (${entry.actorRole})` : ""}
                </p>
                <Disclosure compact label="Details">
                  <dl className="detail-grid">
                    <dt>Target type</dt>
                    <dd>{entry.targetType}</dd>
                    {entry.targetId && (
                      <div className="contents">
                        <dt>Target ID</dt>
                        <dd>
                          <code>{entry.targetId}</code>
                        </dd>
                      </div>
                    )}
                    <dt>IP address</dt>
                    <dd>
                      <code>{networkLabel(entry.ipAddress)}</code>
                    </dd>
                    {entry.metadata && (
                      <div className="contents">
                        <dt>Metadata</dt>
                        <dd>
                          <code>{JSON.stringify(entry.metadata)}</code>
                        </dd>
                      </div>
                    )}
                  </dl>
                </Disclosure>
              </li>
            ))}
          </ul>
        )}

        {(offset > 0 || hasMore) && (
          <div className="flex justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - limit))}
            >
              Newer events
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={!hasMore}
              onClick={() => setOffset(offset + limit)}
            >
              Older events
            </Button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
