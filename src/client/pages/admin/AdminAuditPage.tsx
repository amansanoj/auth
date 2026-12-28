import { CaretRight } from "@phosphor-icons/react";
import { Skeleton } from "boneyard-js/react";
import { useCallback, useEffect, useState } from "react";
import { Timestamp } from "../../components/Account";
import { Alert, Badge, Button, Input, Modal, Select } from "../../components/ui";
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
  const [selectedEntry, setSelectedEntry] = useState<AuditRow | null>(null);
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
      title="Audit log"
      description="Review immutable records of administrative actions."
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
          <Select
            aria-label="Filter by target type"
            value={targetType}
            onChange={(e) => {
              setOffset(0);
              setTargetType(e.target.value);
            }}
            className="sm:w-48"
          >
            <option value="">All targets</option>
            <option value="user">Users</option>
            <option value="oauth_client">OAuth clients</option>
            <option value="oauth_resource">Protected resources</option>
            <option value="invitation">Invitations</option>
            <option value="platform_setting">Settings</option>
            <option value="audit_log">Audit exports</option>
          </Select>
        </div>

        <Skeleton name="admin-audit" loading={loading && !error}>
          {!loading &&
            (pageRows.length === 0 ? (
              <p className="meta">No audit events match the current filter.</p>
            ) : (
              <ul className="panel">
                {pageRows.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedEntry(entry)}
                      className="panel-link"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <code className="text-xs font-medium text-[var(--text)] break-words">
                            {entry.action}
                          </code>
                          {entry.targetLabel && (
                            <span className="text-sm text-[var(--text)] truncate">
                              {entry.targetLabel}
                            </span>
                          )}
                          {entry.outcome !== "success" && (
                            <Badge variant="destructive">{entry.outcome}</Badge>
                          )}
                        </div>
                        <p className="meta truncate">
                          Actor: {entry.actorEmail ?? "System"}
                          {entry.actorRole ? ` (${entry.actorRole})` : ""}
                        </p>
                        <p className="meta sm:hidden">
                          <Timestamp value={entry.createdAt} />
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="meta hidden sm:inline">
                          <Timestamp value={entry.createdAt} />
                        </span>
                        <CaretRight
                          size={14}
                          className="text-[var(--muted-foreground)] shrink-0"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
        </Skeleton>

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

        <Modal
          open={Boolean(selectedEntry)}
          onClose={() => setSelectedEntry(null)}
          title={selectedEntry?.action ?? ""}
          description={selectedEntry?.targetLabel ?? undefined}
        >
          {selectedEntry && (
            <div className="space-y-4">
              <dl className="detail-grid">
                <dt>Time</dt>
                <dd>
                  <Timestamp value={selectedEntry.createdAt} />
                </dd>
                <dt>Actor</dt>
                <dd>
                  {selectedEntry.actorEmail ?? "System"}
                  {selectedEntry.actorRole ? ` (${selectedEntry.actorRole})` : ""}
                </dd>
                <dt>Outcome</dt>
                <dd>{selectedEntry.outcome}</dd>
                <dt>Target type</dt>
                <dd>{selectedEntry.targetType}</dd>
                {selectedEntry.targetId && (
                  <>
                    <dt>Target ID</dt>
                    <dd>
                      <code>{selectedEntry.targetId}</code>
                    </dd>
                  </>
                )}
                <dt>IP address</dt>
                <dd>
                  <code>{networkLabel(selectedEntry.ipAddress)}</code>
                </dd>
                {selectedEntry.metadata && (
                  <>
                    <dt>Metadata</dt>
                    <dd>
                      <code>{JSON.stringify(selectedEntry.metadata)}</code>
                    </dd>
                  </>
                )}
              </dl>
              <div className="flex justify-end pt-2">
                <Button type="button" variant="outline" onClick={() => setSelectedEntry(null)}>
                  Close
                </Button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </AdminLayout>
  );
}
