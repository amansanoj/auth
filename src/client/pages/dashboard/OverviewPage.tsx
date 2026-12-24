import { CaretRight } from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { Timestamp, useAccount } from "../../components/Account";
import { Avatar } from "../../components/Avatar";
import { Badge } from "../../components/ui";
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
  const { data, pending } = useAccount<OverviewData>("/api/account/overview");
  const activity = useAccount<{
    events: {
      id: string;
      eventType: string;
      description: string;
      createdAt: string;
      userAgent: string | null;
    }[];
  }>("/api/account/activity?limit=3");
  if (pending || !data) return pending;
  const { user, methods, counts } = data;
  const events = activity.data?.events ?? [];
  const privileged = user.role === "admin" || user.role === "superadmin";
  return (
    <div className="space-y-7">
      <header className="page-head">
        <div className="flex items-center gap-3.5 min-w-0">
          <Avatar
            name={user.name}
            email={user.email}
            image={user.image}
            size="md"
            privileged={privileged}
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="page-title truncate">{user.name}</h1>
              {privileged && (
                <Badge variant="secondary">
                  {user.role === "superadmin" ? "Superadmin" : "Admin"}
                </Badge>
              )}
            </div>
            <p className="mt-0.5 text-sm text-[var(--muted-foreground)] truncate">{user.email}</p>
          </div>
        </div>
        <Link to="/profile" className="action-link outline">
          Edit profile
        </Link>
      </header>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--muted-foreground)]">
        <span className="inline-flex items-center gap-1.5 text-[var(--text)] font-medium">
          <span
            aria-hidden="true"
            className={`status-dot ${user.emailVerified ? "bg-[var(--success)]" : "bg-[var(--warning)]"}`}
          />
          {user.emailVerified ? "Email verified" : "Email unverified"}
        </span>
        {!user.emailVerified && (
          <Link to="/verify-email" className="form-link text-xs">
            Verify email
          </Link>
        )}
        <span>
          Member since <Timestamp short value={user.createdAt} />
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
                {methods.passkeyCount
                  ? `${methods.passkeyCount} registered`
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
                <p className="meta">{methods.twoFactorEnabled ? "Enabled" : "Not set up"}</p>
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
                <p className="meta">{methods.hasPassword ? "Configured" : "Not set"}</p>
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
        <h2>Access</h2>
        <div className="panel">
          <Link to="/sessions" className="panel-link">
            <div>
              <p className="text-sm font-medium text-[var(--text)]">Sessions</p>
              <p className="meta">
                {counts.sessions} {counts.sessions === 1 ? "active session" : "active sessions"}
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
                <p className="text-sm font-medium text-[var(--text)]">Connected applications</p>
                <p className="meta">
                  {counts.applications === 0
                    ? "None connected"
                    : `${counts.applications} ${counts.applications === 1 ? "application" : "applications"}`}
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

      <section className="space-y-3">
        <div className="row-head">
          <h2>Recent activity</h2>
          <Link className="form-link" to="/activity">
            View all
          </Link>
        </div>
        {activity.pending ??
          (events.length > 0 ? (
            <ul className="panel">
              {events.map((ev) => (
                <li key={ev.id} className="panel-row">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--text)]">{eventLabel(ev)}</p>
                    <p className="meta">
                      {ev.userAgent && `${deviceLabel(ev.userAgent)} · `}
                      <Timestamp value={ev.createdAt} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="meta">No activity recorded.</p>
          ))}
      </section>
    </div>
  );
}
