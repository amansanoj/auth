import { Check, X } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { SCOPE_LABELS } from "../../lib/permissions";

interface ConsentContext {
  client: { clientId: string; name: string | null; uri: string | null };
  scopes: string[];
  resources: string[];
}

export function ConsentPage() {
  const [attempt, setAttempt] = useState(0);
  const { search } = useLocation();
  // A different authorization request must never inherit the old decision UI.
  return (
    <ConsentRequest
      key={`${attempt}:${search}`}
      search={search}
      retry={() => setAttempt((n) => n + 1)}
    />
  );
}

function ConsentRequest({ search, retry }: { search: string; retry: () => void }) {
  const [context, setContext] = useState<ConsentContext | null>(null);
  const [decision, setDecision] = useState<"approve" | "deny" | null>(null);
  const [failure, setFailure] = useState<"invalid" | "unavailable" | "decision" | null>(
    search ? null : "invalid",
  );

  useEffect(() => {
    if (!search) return;
    const controller = new AbortController();
    async function load() {
      const response = await fetch(`/api/oauth/consent-context${search}`, {
        signal: controller.signal,
        cache: "no-store",
      });
      if (controller.signal.aborted) return;
      if (!response.ok) {
        setFailure(response.status >= 500 || response.status === 429 ? "unavailable" : "invalid");
        return;
      }
      const data: ConsentContext = await response.json();
      if (!data.client?.clientId || !Array.isArray(data.scopes) || !Array.isArray(data.resources)) {
        setFailure("invalid");
        return;
      }
      if (!controller.signal.aborted) setContext(data);
    }
    void load().catch(() => {
      if (!controller.signal.aborted) setFailure("unavailable");
    });
    return () => controller.abort();
  }, [search]);

  const handleDecision = async (accept: boolean) => {
    if (decision || !context) return;
    setDecision(accept ? "approve" : "deny");
    try {
      const res = await authClient.oauth2.consent({ accept });
      const target = res.data as { redirect_uri?: string; url?: string } | null;
      const url = target?.redirect_uri ?? target?.url;
      if (res.error || !url) throw new Error();
      window.location.replace(url);
    } catch {
      setFailure("decision");
    }
  };

  if (failure) {
    const retryable = failure === "unavailable";
    return (
      <AuthShell
        title={failure === "decision" ? "Decision unconfirmed" : "Request unavailable"}
        subtitle={
          retryable
            ? "We couldn’t check the request. Check your connection and try again."
            : failure === "decision"
              ? "Return to the application to check whether it connected. You can review and revoke access in Applications."
              : "This request is missing, invalid or expired. Return to the application and start again."
        }
      >
        {retryable ? (
          <Button className="w-full" onClick={retry}>
            Try again
          </Button>
        ) : (
          <Link to={failure === "decision" ? "/applications" : "/"} className="action-link">
            {failure === "decision" ? "Review applications" : "Go to your account"}
          </Link>
        )}
      </AuthShell>
    );
  }
  if (!context)
    return (
      <AuthShell title="Authorize application">
        <output>Checking the request…</output>
      </AuthShell>
    );

  const { client, scopes, resources } = context;
  return (
    <AuthShell title="Authorize application">
      <div className="space-y-5 text-sm [overflow-wrap:anywhere]">
        <div className="space-y-1">
          <p>
            <strong>
              <bdi>{client.name || client.clientId}</bdi>
            </strong>{" "}
            requests access to your account.
          </p>
          {client.uri && (
            <p className="font-mono text-xs text-[var(--muted-foreground)]">
              <bdi>{client.uri}</bdi>
            </p>
          )}
          {client.name && (
            <p className="font-mono text-xs text-[var(--muted-foreground)]">
              Client ID · <bdi>{client.clientId}</bdi>
            </p>
          )}
        </div>
        {resources.length > 0 && (
          <div className="space-y-2">
            <h2 className="font-semibold">Protected resources</h2>
            {resources.map((resource) => (
              <p key={resource} className="font-mono text-xs">
                <bdi>{resource}</bdi>
              </p>
            ))}
          </div>
        )}
        <div>
          <h2 className="font-semibold">Requested permissions</h2>
          <ul className="mt-2 divide-y divide-[var(--border)] border-y border-[var(--border)]">
            {scopes.map((scope) => (
              <li
                key={scope}
                className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 py-3"
              >
                <span className="flex-auto basis-44">
                  {SCOPE_LABELS[scope]?.description ?? "Application-specific permission"}
                </span>
                <code className="text-xs text-[var(--muted-foreground)]">{scope}</code>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-[var(--muted-foreground)]">
          Approving grants the permissions above. You can revoke access later in Applications.
        </p>
        <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => handleDecision(false)}
            disabled={!!decision}
          >
            <X size={16} aria-hidden="true" />
            {decision === "deny" ? "Denying…" : "Deny"}
          </Button>
          <Button type="button" onClick={() => handleDecision(true)} disabled={!!decision}>
            <Check size={16} aria-hidden="true" />
            {decision === "approve" ? "Approving…" : "Approve"}
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
