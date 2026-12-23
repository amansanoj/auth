import { Check, ShieldCheck, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Badge, Button } from "../../components/ui";
import { authClient } from "../../lib/auth-client";

interface ClientInfo {
  clientId: string;
  name: string | null;
  uri: string | null;
  icon: string | null;
}

const SCOPE_LABELS: Record<string, { category: "Identity" | "Application"; description: string }> =
  {
    openid: { category: "Identity", description: "Verify your unique Auth user identifier" },
    profile: { category: "Identity", description: "Read your display name" },
    email: { category: "Identity", description: "Read your verified email address" },
    offline_access: {
      category: "Identity",
      description: "Maintain access while you are not actively using the application",
    },
    "inventory:read": {
      category: "Application",
      description: "Read electronics component inventory",
    },
    "inventory:write": {
      category: "Application",
      description: "Create and modify electronics component inventory",
    },
    "stock:read": { category: "Application", description: "Read stock levels and movements" },
    "stock:write": {
      category: "Application",
      description: "Adjust stock quantities and movements",
    },
    "projects:read": { category: "Application", description: "Read hardware projects and BOMs" },
    "projects:write": {
      category: "Application",
      description: "Create and update hardware projects",
    },
    "shopping:read": { category: "Application", description: "Read shopping lists" },
    "shopping:write": { category: "Application", description: "Modify shopping lists" },
  };

export function ConsentPage() {
  const location = useLocation();
  const [client, setClient] = useState<ClientInfo | null>(null);
  const [scopes, setScopes] = useState<string[]>([]);
  const [resources, setResources] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!location.search) {
      setError("Missing signed authorization request.");
      setLoading(false);
      return;
    }
    fetch(`/api/oauth/consent-context${location.search}`)
      .then(async (res) => {
        const json = (await res.json()) as {
          error?: string;
          client?: ClientInfo;
          scopes?: string[];
          resources?: string[];
        };
        if (!res.ok || !json.client) {
          throw new Error(json.error ?? "Invalid or expired authorization request.");
        }
        setClient(json.client);
        setScopes(json.scopes ?? []);
        setResources(json.resources ?? []);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Unable to verify authorization request.");
      })
      .finally(() => setLoading(false));
  }, [location.search]);

  const handleDecision = async (accept: boolean) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await authClient.oauth2.consent({ accept });
      if (res.error) {
        setError(res.error.message ?? "Unable to process consent.");
        setSubmitting(false);
        return;
      }
      const data = res.data as { redirect_uri?: string; url?: string } | null;
      const target = data?.redirect_uri ?? data?.url;
      if (target) {
        window.location.href = target;
      }
    } catch {
      setError("Unable to process authorization decision.");
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Authorize application"
      subtitle="Review the permissions requested for your account."
    >
      <div className="space-y-5">
        {loading && (
          <p className="text-sm text-[var(--muted-foreground)]">
            Verifying authorization request...
          </p>
        )}
        {error && <Alert variant="destructive">{error}</Alert>}

        {client && (
          <>
            <div className="flex items-start justify-between gap-3 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--muted)]/50 p-3.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[var(--text)]">
                  {client.name ?? client.clientId}
                </p>
                {client.uri && (
                  <p className="mt-0.5 truncate font-mono text-xs text-[var(--muted-foreground)]">
                    {client.uri}
                  </p>
                )}
              </div>
              <ShieldCheck
                size={20}
                className="shrink-0 text-[var(--primary)]"
                aria-hidden="true"
              />
            </div>

            {resources.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-medium text-[var(--muted-foreground)]">
                  Target resource
                </p>
                {resources.map((resUri) => (
                  <p
                    key={resUri}
                    className="break-all rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] px-3 py-2 font-mono text-xs text-[var(--text)]"
                  >
                    {resUri}
                  </p>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-medium text-[var(--muted-foreground)]">
                Requested permissions
              </p>
              <ul className="divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)]">
                {scopes.map((scope) => {
                  const meta = SCOPE_LABELS[scope] ?? {
                    category: "Application",
                    description: `Access scope: ${scope}`,
                  };
                  return (
                    <li key={scope} className="flex items-start justify-between gap-3 p-3 text-sm">
                      <div>
                        <p className="text-[var(--text)]">{meta.description}</p>
                        <p className="mt-0.5 font-mono text-xs text-[var(--muted-foreground)]">
                          {scope}
                        </p>
                      </div>
                      <Badge variant={meta.category === "Identity" ? "primary" : "secondary"}>
                        {meta.category}
                      </Badge>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => handleDecision(false)}
                disabled={submitting}
              >
                <X size={16} aria-hidden="true" />
                <span>Deny</span>
              </Button>
              <Button
                type="button"
                variant="primary"
                className="flex-1"
                onClick={() => handleDecision(true)}
                disabled={submitting}
              >
                <Check size={16} aria-hidden="true" />
                <span>{submitting ? "Authorizing..." : "Approve"}</span>
              </Button>
            </div>
          </>
        )}
      </div>
    </AuthShell>
  );
}
