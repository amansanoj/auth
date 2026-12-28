import { CaretRight } from "@phosphor-icons/react";
import { Skeleton } from "boneyard-js/react";
import { Link } from "react-router-dom";
import { Timestamp, useAccount } from "../../components/Account";
import { AdminLayout } from "./AdminLayout";

interface AdminOverviewData {
  counts: {
    users: number;
    activeSessions: number;
    clients: number;
    resources: number;
    pendingInvitations: number;
  };
  settings: {
    registrationPolicy: string;
    sessionTtlSeconds: number;
    reauthWindowSeconds: number;
    defaultAccessTokenTtl: number;
    requireMfaForAdmins: boolean;
  };
  status: {
    emailConfigured: boolean;
    avatarStorageConfigured: boolean;
    environment: string;
  };
  recentAudit: {
    id: string;
    action: string;
    actorEmail: string | null;
    targetLabel: string | null;
    createdAt: string;
  }[];
}

export function AdminOverviewPage() {
  const { data, loading, errorAlert } = useAccount<AdminOverviewData>("/api/admin/overview");

  return (
    <AdminLayout
      title="Administration"
      description="Platform overview, service status, and recent audit activity."
    >
      {errorAlert ?? (
        <Skeleton name="admin-overview" loading={loading}>
          {data && (
            <div className="space-y-7">
              <section className="space-y-3">
                <h2 className="w-fit">Platform directory</h2>
                <div className="panel">
                  <Link to="/admin/users" className="panel-link">
                    <div>
                      <p className="text-sm font-medium text-[var(--text)]">Users</p>
                      <p className="meta">
                        {data.counts.users} {data.counts.users === 1 ? "account" : "accounts"},{" "}
                        {data.counts.activeSessions} active{" "}
                        {data.counts.activeSessions === 1 ? "session" : "sessions"}
                      </p>
                    </div>
                    <CaretRight
                      size={16}
                      className="text-[var(--muted-foreground)] shrink-0"
                      aria-hidden="true"
                    />
                  </Link>
                  <div className="border-t border-[var(--hairline)]">
                    <Link to="/admin/clients" className="panel-link">
                      <div>
                        <p className="text-sm font-medium text-[var(--text)]">OAuth clients</p>
                        <p className="meta">
                          {data.counts.clients} {data.counts.clients === 1 ? "client" : "clients"}{" "}
                          registered
                        </p>
                      </div>
                      <CaretRight
                        size={16}
                        className="text-[var(--muted-foreground)] shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                  <div className="border-t border-[var(--hairline)]">
                    <Link to="/admin/resources" className="panel-link">
                      <div>
                        <p className="text-sm font-medium text-[var(--text)]">
                          Protected resources
                        </p>
                        <p className="meta">
                          {data.counts.resources}{" "}
                          {data.counts.resources === 1 ? "resource" : "resources"} configured
                        </p>
                      </div>
                      <CaretRight
                        size={16}
                        className="text-[var(--muted-foreground)] shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                  <div className="border-t border-[var(--hairline)]">
                    <Link to="/admin/invitations" className="panel-link">
                      <div>
                        <p className="text-sm font-medium text-[var(--text)]">Invitations</p>
                        <p className="meta">{data.counts.pendingInvitations} pending</p>
                      </div>
                      <CaretRight
                        size={16}
                        className="text-[var(--muted-foreground)] shrink-0"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </div>
              </section>

              <section className="space-y-3">
                <div className="row-head">
                  <h2>Operational status</h2>
                  <Link to="/admin/settings" className="form-link">
                    Manage settings
                  </Link>
                </div>
                <ul className="panel">
                  <li className="panel-row">
                    <span className="text-sm text-[var(--text)]">Registration policy</span>
                    <span className="meta capitalize">
                      {data.settings.registrationPolicy.replaceAll("_", " ")}
                    </span>
                  </li>
                  <li className="panel-row">
                    <span className="text-sm text-[var(--text)]">Transactional email</span>
                    <span className="meta inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={`status-dot ${data.status.emailConfigured ? "bg-[var(--success)]" : "bg-[var(--warning)]"}`}
                      />
                      {data.status.emailConfigured ? "Configured" : "Unavailable"}
                    </span>
                  </li>
                  <li className="panel-row">
                    <span className="text-sm text-[var(--text)]">Avatar storage (R2)</span>
                    <span className="meta inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={`status-dot ${data.status.avatarStorageConfigured ? "bg-[var(--success)]" : "bg-[var(--warning)]"}`}
                      />
                      {data.status.avatarStorageConfigured ? "Connected" : "Not bound"}
                    </span>
                  </li>
                </ul>
              </section>

              <section className="space-y-3">
                <div className="row-head">
                  <h2>Recent audit events</h2>
                  <Link to="/admin/audit" className="form-link">
                    View audit log
                  </Link>
                </div>
                {data.recentAudit.length > 0 ? (
                  <ul className="panel">
                    {data.recentAudit.map((entry) => (
                      <li key={entry.id} className="panel-row">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text)] truncate">
                            <code className="text-xs">{entry.action}</code>
                            {entry.targetLabel && (
                              <span className="font-normal text-[var(--muted-foreground)]">
                                {" "}
                                {entry.targetLabel}
                              </span>
                            )}
                          </p>
                          <p className="meta truncate">
                            {entry.actorEmail ?? "System"}, <Timestamp value={entry.createdAt} />
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="meta">No administrative audit events recorded yet.</p>
                )}
              </section>
            </div>
          )}
        </Skeleton>
      )}
    </AdminLayout>
  );
}
