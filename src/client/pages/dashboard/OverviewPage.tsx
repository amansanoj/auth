import {
  AppWindow,
  CheckCircle,
  Devices,
  Fingerprint,
  ShieldCheck,
  Warning,
} from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Alert, Badge } from "../../components/ui";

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
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/account/overview")
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed to load overview");
        return res.json() as Promise<OverviewData>;
      })
      .then(setData)
      .catch(() => setError("Unable to load account overview."));
  }, []);

  if (error) return <Alert variant="destructive">{error}</Alert>;
  if (!data) return <p className="text-sm text-[var(--muted-foreground)]">Loading overview...</p>;

  return (
    <div className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold text-[var(--text)]">{data.user.name}</h1>
          <div className="flex items-center gap-2">
            {data.user.role === "admin" && <Badge variant="secondary">Owner</Badge>}
            <Badge variant={data.user.emailVerified ? "success" : "destructive"}>
              {data.user.emailVerified ? "Email verified" : "Unverified"}
            </Badge>
          </div>
        </div>
        <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">{data.user.email}</p>
      </div>

      {!data.methods.twoFactorEnabled && data.methods.passkeyCount === 0 && (
        <Alert variant="warning">
          Add a passkey or enable two-factor authentication in{" "}
          <Link to="/security" className="font-medium underline">
            Security
          </Link>{" "}
          to protect your account.
        </Alert>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Link
          to="/security"
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-4 transition-colors hover:bg-[var(--muted)]/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--text)]">Passkeys</span>
            <Fingerprint size={18} className="text-[var(--primary)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[var(--text)]">
            {data.methods.passkeyCount}
          </p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            Registered hardware keys and platform passkeys
          </p>
        </Link>

        <Link
          to="/security"
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-4 transition-colors hover:bg-[var(--muted)]/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--text)]">Two-factor MFA</span>
            {data.methods.twoFactorEnabled ? (
              <CheckCircle size={18} className="text-[var(--success)]" aria-hidden="true" />
            ) : (
              <Warning size={18} className="text-[var(--warning)]" aria-hidden="true" />
            )}
          </div>
          <p className="mt-2 text-2xl font-semibold text-[var(--text)]">
            {data.methods.twoFactorEnabled ? "Enabled" : "Off"}
          </p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            Authenticator app (TOTP) and recovery codes
          </p>
        </Link>

        <Link
          to="/sessions"
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-4 transition-colors hover:bg-[var(--muted)]/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--text)]">Active sessions</span>
            <Devices size={18} className="text-[var(--primary)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[var(--text)]">{data.counts.sessions}</p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            Signed-in browsers and devices
          </p>
        </Link>

        <Link
          to="/applications"
          className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-4 transition-colors hover:bg-[var(--muted)]/50"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-[var(--text)]">Connected apps</span>
            <AppWindow size={18} className="text-[var(--primary)]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-[var(--text)]">
            {data.counts.applications}
          </p>
          <p className="mt-1 text-xs text-[var(--muted-foreground)]">
            Authorized OAuth & MCP applications
          </p>
        </Link>
      </div>

      <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-4">
        <div className="flex items-center gap-2 text-sm font-medium text-[var(--text)]">
          <ShieldCheck size={18} className="text-[var(--primary)]" aria-hidden="true" />
          <span>Identity identifier</span>
        </div>
        <p className="mt-1.5 font-mono text-xs text-[var(--muted-foreground)]">{data.user.id}</p>
        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
          Opaque subject identifier shared with authorized ecosystem applications.
        </p>
      </div>
    </div>
  );
}
