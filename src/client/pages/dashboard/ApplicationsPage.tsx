import { Skeleton } from "boneyard-js/react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Empty, PageHeader, Timestamp, useAccount } from "../../components/Account";
import { Alert, Badge, ConfirmButton, Disclosure } from "../../components/ui";
import { SCOPE_LABELS } from "../../lib/permissions";

interface GrantItem {
  id: string;
  clientId: string;
  clientName: string | null;
  clientUri: string | null;
  scopes: string[];
  resources: string[];
  createdAt: string | null;
}

export function ApplicationsPage() {
  const { data, loading, errorAlert, reload } = useAccount<{ grants: GrantItem[] }>(
    "/api/account/grants",
  );
  const [notice, setNotice] = useState("");
  async function revoke(id: string) {
    const response = await fetch(`/api/account/grants/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!response.ok) throw new Error();
    setNotice("Access revoked. Existing access tokens can still work until they expire.");
    reload();
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Applications"
        description="Manage the permissions you’ve granted through Auth."
      />
      {errorAlert ?? (
        <Skeleton name="account-applications" loading={loading}>
          {data && (
            <div className="space-y-4">
              {notice && <Alert variant="success">{notice}</Alert>}
              {data.grants.length === 0 ? (
                <Empty title="No applications connected">
                  When you approve an application, you can review its permissions or revoke access
                  here. <Link to="/docs/sessions-and-tokens">How application access works</Link>
                </Empty>
              ) : (
                <div className="space-y-4">
                  <p className="section-label">Connected applications ({data.grants.length})</p>
                  {data.grants.map((g) => (
                    <section key={g.id} className="panel">
                      <div className="panel-row">
                        <div className="min-w-0">
                          <h2 className="text-base font-semibold text-[var(--text)]">
                            {g.clientName || g.clientId}
                          </h2>
                          {g.createdAt && (
                            <p className="meta">
                              Authorized <Timestamp value={g.createdAt} short />
                            </p>
                          )}
                        </div>
                        <ConfirmButton
                          variant="outline"
                          type="button"
                          size="sm"
                          action="Revoke access"
                          description={`Disconnect ${g.clientName || g.clientId}? Previously issued access tokens can work until they expire. This won’t sign you out of the application or erase data it already holds.`}
                          onConfirm={() => revoke(g.clientId)}
                        >
                          Revoke
                        </ConfirmButton>
                      </div>
                      {g.scopes.length > 0 ? (
                        <ul className="border-t border-[var(--hairline)] divide-y divide-[var(--hairline)]">
                          {g.scopes.map((scope) => (
                            <li key={scope} className="px-4 py-2.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm text-[var(--text)]">
                                  {SCOPE_LABELS[scope]?.description ?? "Application permission"}
                                </span>
                                {scope.endsWith(":write") && (
                                  <Badge variant="secondary">Write</Badge>
                                )}
                              </div>
                              <code className="block mt-0.5 text-xs text-[var(--muted-foreground)]">
                                {scope}
                              </code>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="meta border-t border-[var(--hairline)] px-4 py-3">
                          No permissions listed.
                        </p>
                      )}
                      <div className="border-t border-[var(--hairline)] px-4 py-2.5">
                        <Disclosure compact label="Application details">
                          <dl className="detail-grid">
                            <dt>Client ID</dt>
                            <dd>
                              <code>{g.clientId}</code>
                            </dd>
                            {g.clientUri && (
                              <>
                                <dt>Website</dt>
                                <dd>{g.clientUri}</dd>
                              </>
                            )}
                            {g.resources.map((uri) => (
                              <div className="contents" key={uri}>
                                <dt>Resource</dt>
                                <dd>{uri}</dd>
                              </div>
                            ))}
                          </dl>
                        </Disclosure>
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}
        </Skeleton>
      )}
    </div>
  );
}
