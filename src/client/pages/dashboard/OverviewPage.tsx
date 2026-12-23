import {
  AppWindow,
  CaretRight,
  Devices,
  Fingerprint,
  ShieldCheck,
  User,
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
  if (!data) return <p className="text-sm text-[var(--muted-foreground)]">Loading overview…</p>;

  const rows = [
    {
      to: "/profile",
      icon: User,
      title: "Profile",
      detail: "Change your name or email and download your data",
    },
    {
      to: "/security",
      icon: Fingerprint,
      title: "Passkeys",
      detail: data.methods.passkeyCount
        ? `${data.methods.passkeyCount} registered · Manage your keys`
        : "Add a passkey to sign in with your device",
    },
    {
      to: "/security#two-factor",
      icon: ShieldCheck,
      title: "Two-factor authentication",
      detail: data.methods.twoFactorEnabled
        ? "Enabled · Manage your recovery codes"
        : "Protect password sign-ins with an authenticator app",
    },
    {
      to: "/sessions",
      icon: Devices,
      title: "Sessions",
      detail: `${data.counts.sessions} active · Review signed-in devices`,
    },
    {
      to: "/applications",
      icon: AppWindow,
      title: "Connected applications",
      detail: data.counts.applications
        ? `${data.counts.applications} connected · Review permissions`
        : "No applications have access to your account",
    },
  ];
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-3xl font-bold">{data.user.name}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span>{data.user.email}</span>
          <Badge variant={data.user.emailVerified ? "success" : "neutral"}>
            {data.user.emailVerified ? "Verified" : "Unverified"}
          </Badge>
        </div>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          Account created{" "}
          {new Date(data.user.createdAt).toLocaleDateString(undefined, { dateStyle: "long" })}
        </p>
      </header>
      <ul className="divide-y divide-[var(--border)] border-y border-[var(--border)]">
        {rows.map(({ to, title, detail, icon: Icon }) => (
          <li key={to}>
            <Link
              to={to}
              className="flex items-center gap-4 py-5 px-2 hover:bg-[var(--muted)] focus-visible:bg-[var(--muted)]"
            >
              <Icon size={22} className="shrink-0 text-[var(--primary)]" aria-hidden="true" />
              <span className="flex-1">
                <span className="block font-medium">{title}</span>
                <span className="block text-sm text-[var(--muted-foreground)]">{detail}</span>
              </span>
              <CaretRight aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
