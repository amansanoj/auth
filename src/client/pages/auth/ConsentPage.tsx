import { Skeleton } from "boneyard-js/react";
import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Badge, Button, ButtonLink } from "../../components/ui";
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
          <ButtonLink to={failure === "decision" ? "/applications" : "/"} className="w-full">
            {failure === "decision" ? "Review applications" : "Go to your account"}
          </ButtonLink>
        )}
      </AuthShell>
    );
  }
  if (!context) {
    return (
      <AuthShell title="Authorize application">
        <Skeleton name="oauth-consent" loading>
          {null}
        </Skeleton>
      </AuthShell>
    );
  }

  const { client, scopes, resources } = context;
  const identityScopes = scopes.filter(
    (s) => (SCOPE_LABELS[s]?.category ?? "Application") === "Identity",
  );
  const appScopes = scopes.filter(
    (s) => (SCOPE_LABELS[s]?.category ?? "Application") === "Application",
  );

  const renderScopeRow = (scope: string) => {
    const isWrite = scope.endsWith(":write");
    return (
      <li key={scope} className="py-2.5">
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-sm text-[var(--text)]">
            {SCOPE_LABELS[scope]?.description ?? "Application-specific permission"}
          </span>
          {isWrite && <Badge variant="secondary">Write</Badge>}
        </div>
        <code className="block mt-0.5 text-xs text-[var(--muted-foreground)]">{scope}</code>
      </li>
    );
  };

  return (
    <AuthShell title="Authorize application">
      <Skeleton name="oauth-consent" loading={false}>
        <div className="space-y-5 text-sm [overflow-wrap:anywhere]">
          <div className="border-b border-[var(--hairline)] pb-4 space-y-1">
            <p className="text-sm text-[var(--text)]">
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
                Client ID: <bdi>{client.clientId}</bdi>
              </p>
            )}
          </div>
          {resources.length > 0 && (
            <div className="space-y-2">
              <h2 className="section-label">Protected resources</h2>
              <ul className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
                {resources.map((resource) => (
                  <li key={resource} className="py-2.5 font-mono text-xs text-[var(--text)]">
                    <bdi>{resource}</bdi>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {identityScopes.length > 0 && (
            <div className="space-y-2">
              <h2 className="section-label">Account identity</h2>
              <ul className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
                {identityScopes.map(renderScopeRow)}
              </ul>
            </div>
          )}
          {appScopes.length > 0 && (
            <div className="space-y-2">
              <h2 className="section-label">Application permissions</h2>
              <ul className="divide-y divide-[var(--hairline)] border-y border-[var(--hairline)]">
                {appScopes.map(renderScopeRow)}
              </ul>
            </div>
          )}
          <p className="text-xs text-[var(--muted-foreground)]">
            Approving grants the permissions above. You can revoke access later in Applications.
          </p>
          <div className="grid grid-cols-1 gap-3 min-[380px]:grid-cols-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDecision(false)}
              disabled={!!decision}
            >
              {decision === "deny" ? "Denying…" : "Deny"}
            </Button>
            <Button type="button" onClick={() => handleDecision(true)} disabled={!!decision}>
              {decision === "approve" ? "Approving…" : "Approve"}
            </Button>
          </div>
        </div>
      </Skeleton>
    </AuthShell>
  );
}
