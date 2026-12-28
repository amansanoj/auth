import { CaretRight } from "@phosphor-icons/react";
import { Skeleton } from "boneyard-js/react";
import { Link } from "react-router-dom";
import { Timestamp, useAccount } from "../../components/Account";
import { Avatar } from "../../components/Avatar";
import { ButtonLink } from "../../components/ui";
import { deviceLabel, eventLabel } from "../../lib/presentation";

interface OverviewData {
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
    emailVerified: boolean;
    role: string;
    twoFactorEnabled: boolean;
    createdAt: string;
  };
  methods: {
    hasPassword: boolean;
    passkeyCount: number;
    twoFactorEnabled: boolean;
  };
  counts: {
    sessions: number;
    applications: number;
  };
  reauth: {
    recent: boolean;
    remainingSeconds: number;
  };
}

export function OverviewPage() {
  const { data, loading, errorAlert } = useAccount<OverviewData>("/api/account/overview");
  const activity = useAccount<{
    events: {
      id: string;
      eventType: string;
      description: string;
      createdAt: string;
      userAgent: string | null;
    }[];
  }>("/api/account/activity?limit=3");
  if (errorAlert) return errorAlert;
  const events = activity.data?.events ?? [];
  const privileged = data?.user.role === "admin" || data?.user.role === "manager";
  return (
    <div className="space-y-7">
      <Skeleton name="account-overview" loading={loading}>
        {data && (
          <div className="space-y-7">
            <header className="page-head">
              <div className="flex items-center gap-3.5 min-w-0">
                <Avatar
                  name={data.user.name}
                  email={data.user.email}
                  image={data.user.image}
                  size="md"
                  privileged={privileged}
                />
                <div className="min-w-0">
                  <h1 className="page-title truncate">{data.user.name}</h1>
                  <p className="mt-0.5 text-sm text-[var(--muted-foreground)] truncate">
                    {data.user.email}
                  </p>
                </div>
              </div>
              <ButtonLink to="/profile" variant="outline" size="sm">
                Edit profile
              </ButtonLink>
            </header>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--muted-foreground)]">
              <span className="inline-flex items-center gap-1.5 text-[var(--text)] font-medium">
                <span
                  aria-hidden="true"
                  className={`status-dot ${data.user.emailVerified ? "bg-[var(--success)]" : "bg-[var(--warning)]"}`}
                />
                {data.user.emailVerified ? "Email verified" : "Email unverified"}
              </span>
              {!data.user.emailVerified && (
                <Link to="/verify-email" className="form-link text-xs">
                  Verify email
                </Link>
              )}
              <span>
                Member since <Timestamp short value={data.user.createdAt} />
              </span>
            </div>

            <section className="space-y-3">
              <div className="row-head">
                <h2>Sign-in methods</h2>
                <Link className="form-link" to="/security">
                  Manage security
                </Link>
              </div>
              <div className="panel">
                <Link to="/security" className="panel-link">
                  <div>
                    <p className="text-sm font-medium text-[var(--text)]">Passkeys</p>
                    <p className="meta">
                      {data.methods.passkeyCount
                        ? `${data.methods.passkeyCount} registered`
                        : "None added — use your device or a security key"}
                    </p>
                  </div>
                  <CaretRight
                    size={16}
                    className="text-[var(--muted-foreground)] shrink-0"
                    aria-hidden="true"
                  />
                </Link>
                <div className="border-t border-[var(--hairline)]">
                  <Link to="/security#two-factor" className="panel-link">
                    <div>
                      <p className="text-sm font-medium text-[var(--text)]">Authenticator app</p>
                      <p className="meta">
                        {data.methods.twoFactorEnabled ? "Enabled" : "Not set up"}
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
                  <Link to="/security" className="panel-link">
                    <div>
                      <p className="text-sm font-medium text-[var(--text)]">Password</p>
                      <p className="meta">{data.methods.hasPassword ? "Configured" : "Not set"}</p>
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
              <h2 className="w-fit">Access</h2>
              <div className="panel">
                <Link to="/sessions" className="panel-link">
                  <div>
                    <p className="text-sm font-medium text-[var(--text)]">Sessions</p>
                    <p className="meta">
                      {data.counts.sessions}{" "}
                      {data.counts.sessions === 1 ? "active session" : "active sessions"}
                    </p>
                  </div>
                  <CaretRight
                    size={16}
                    className="text-[var(--muted-foreground)] shrink-0"
                    aria-hidden="true"
                  />
                </Link>
                <div className="border-t border-[var(--hairline)]">
                  <Link to="/applications" className="panel-link">
                    <div>
                      <p className="text-sm font-medium text-[var(--text)]">
                        Connected applications
                      </p>
                      <p className="meta">
                        {data.counts.applications === 0
                          ? "None connected"
                          : `${data.counts.applications} ${data.counts.applications === 1 ? "application" : "applications"}`}
                      </p>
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
          </div>
        )}
      </Skeleton>

      {!loading && (
        <section className="space-y-3">
          <div className="row-head">
            <h2>Recent activity</h2>
            <Link className="form-link" to="/activity">
              View all
            </Link>
          </div>
          {activity.errorAlert ?? (
            <Skeleton name="account-overview-activity" loading={activity.loading}>
              {activity.data &&
                (events.length > 0 ? (
                  <ul className="panel">
                    {events.map((ev) => (
                      <li key={ev.id} className="panel-row">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text)]">{eventLabel(ev)}</p>
                          <p className="meta">
                            {ev.userAgent && `${deviceLabel(ev.userAgent)}, `}
                            <Timestamp value={ev.createdAt} />
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="meta">No activity recorded.</p>
                ))}
            </Skeleton>
          )}
        </section>
      )}
    </div>
  );
}
