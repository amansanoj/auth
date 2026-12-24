import { Link } from "react-router-dom";
import { PageHeader, Timestamp, useAccount } from "../../components/Account";
import { Badge } from "../../components/ui";
import { deviceLabel, eventLabel } from "../../lib/presentation";

interface OverviewData {
  user: {
    id: string;
    name: string;
    email: string;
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
      eventType: string;
      description: string;
      createdAt: string;
      userAgent: string | null;
    }[];
  }>("/api/account/activity?limit=1");
  if (pending || !data) return pending;
  const { user, methods, counts } = data;
  const last = activity.data?.events[0];
  return (
    <div className="space-y-7">
      <PageHeader
        title={user.name}
        description={user.email}
        action={
          <Link to="/profile" className="action-link outline">
            Edit profile
          </Link>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant={user.emailVerified ? "success" : "neutral"}>
          {user.emailVerified ? "Email verified" : "Email unverified"}
        </Badge>
        {!user.emailVerified && (
          <Link to="/verify-email" className="form-link">
            Verify email
          </Link>
        )}
        <span className="meta">
          Member since <Timestamp short value={user.createdAt} />
        </span>
      </div>
      <section>
        <div className="row-head">
          <h2>Sign-in methods</h2>
          <Link className="form-link" to="/security">
            Manage security
          </Link>
        </div>
        <dl className="summary-grid">
          <div>
            <dt>Passkeys</dt>
            <dd>{methods.passkeyCount ? `${methods.passkeyCount} registered` : "None added"}</dd>
          </div>
          <div>
            <dt>Password</dt>
            <dd>{methods.hasPassword ? "Configured" : "Not set"}</dd>
          </div>
          <div>
            <dt>Authenticator</dt>
            <dd>{methods.twoFactorEnabled ? "Enabled" : "Not set up"}</dd>
          </div>
        </dl>
        {!methods.passkeyCount && (
          <p className="meta mt-4">
            Use your device or a security key to sign in without a password.{" "}
            <Link to="/security">Add a passkey</Link>
          </p>
        )}
        {methods.twoFactorEnabled && (
          <p className="meta mt-4">
            Keep a copy of your recovery codes somewhere you can access without your phone.
          </p>
        )}
      </section>
      <section>
        <h2>Account access</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <div>
            <p className="section-label">Sessions · {counts.sessions}</p>
            <p className="mt-1">
              <Link to="/sessions" className="form-link">
                Review signed-in devices
              </Link>
            </p>
          </div>
          <div>
            <p className="section-label">Applications · {counts.applications}</p>
            <p className="mt-1">
              <Link to="/applications" className="form-link">
                View connected applications
              </Link>
            </p>
          </div>
        </div>
      </section>
      <section>
        <div className="row-head">
          <h2>Latest activity</h2>
          <Link className="form-link" to="/activity">
            View activity
          </Link>
        </div>
        {activity.pending ??
          (last ? (
            <div className="mt-3">
              <p className="font-medium text-[var(--text)]">{eventLabel(last)}</p>
              <p className="meta">
                {last.userAgent && `${deviceLabel(last.userAgent)} · `}
                <Timestamp value={last.createdAt} />
              </p>
            </div>
          ) : (
            <p className="meta mt-3">No activity recorded.</p>
          ))}
      </section>
    </div>
  );
}
