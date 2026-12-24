import { useState } from "react";
import { Link } from "react-router-dom";
import { Empty, PageHeader, Timestamp, useAccount } from "../../components/Account";
import { Alert, ConfirmButton, Disclosure } from "../../components/ui";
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
  const { data, pending, reload } = useAccount<{ grants: GrantItem[] }>("/api/account/grants");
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
      {pending ??
        (data && (
          <>
            {notice && <Alert variant="success">{notice}</Alert>}
            {data.grants.length === 0 ? (
              <Empty title="No applications connected">
                When you approve an application, you can review its permissions or revoke access
                here. <Link to="/docs/sessions-and-tokens">How application access works</Link>
              </Empty>
            ) : (
              <div>
                <p className="section-label">Connected applications · {data.grants.length}</p>
                {data.grants.map((g) => (
                  <section key={g.id} className="mt-5 space-y-4">
                    <div className="row-head">
                      <div>
                        <h2>{g.clientName || g.clientId}</h2>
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
                    <ul className="space-y-2 text-sm">
                      {g.scopes.map((scope) => (
                        <li key={scope} className="flex flex-wrap justify-between gap-2">
                          <span>
                            {SCOPE_LABELS[scope]?.description ?? "Application permission"}
                          </span>
                          <code className="meta">{scope}</code>
                        </li>
                      ))}
                    </ul>
                    {!g.scopes.length && <p className="meta">No permissions listed.</p>}
                    <Disclosure label="Application details">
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
                  </section>
                ))}
              </div>
            )}
          </>
        ))}
    </div>
  );
}
