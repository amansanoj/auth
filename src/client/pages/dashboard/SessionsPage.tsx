import { Devices } from "@phosphor-icons/react";
import { useState } from "react";
import { Empty, PageHeader, Timestamp, useAccount } from "../../components/Account";
import { Alert, Badge, ConfirmButton } from "../../components/ui";
import { deviceLabel, networkLabel } from "../../lib/presentation";

interface SessionItem {
  id: string;
  createdAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  isCurrent: boolean;
}

export function SessionsPage() {
  const { data, pending, reload } = useAccount<{ sessions: SessionItem[] }>(
    "/api/account/sessions",
  );
  const [notice, setNotice] = useState("");
  const others = data?.sessions.filter((s) => !s.isCurrent) ?? [];
  async function revoke(id?: string) {
    const response = await fetch(
      id
        ? `/api/account/sessions/${encodeURIComponent(id)}`
        : "/api/account/sessions/revoke-others",
      { method: id ? "DELETE" : "POST" },
    );
    if (!response.ok) throw new Error();
    setNotice(id ? "Signed out of that session." : "Signed out of all other Auth sessions.");
    reload();
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Sessions"
        description="Review where you’re signed in. Signing out of Auth won’t end independent sessions in connected applications."
      />
      {pending ??
        (data && (
          <>
            {notice && <Alert variant="success">{notice}</Alert>}
            {data.sessions.length === 0 ? (
              <Empty title="No sessions to show">Refresh to check your sign-in status.</Empty>
            ) : null}
            {[true, false].map((current) => {
              const rows = current ? data.sessions.filter((s) => s.isCurrent) : others;
              if (!rows.length) return null;
              return (
                <section key={String(current)}>
                  <div className="row-head">
                    <h2 className="index-label">
                      {current ? "This session" : `Other sessions · ${rows.length}`}
                    </h2>
                    {!current && rows.length > 1 && (
                      <ConfirmButton
                        action="Sign out other sessions"
                        description="Only this Auth session will stay signed in. You’ll need to sign in again in other browsers."
                        onConfirm={() => revoke()}
                        variant="outline"
                        size="sm"
                        type="button"
                      >
                        Sign out other sessions
                      </ConfirmButton>
                    )}
                  </div>
                  <ul>
                    {rows.map((s) => (
                      <li key={s.id} className="record">
                        <div className="min-w-0">
                          <div className="flex gap-2 items-center">
                            <Devices size={20} aria-hidden="true" />
                            <h3 className="record-title">{deviceLabel(s.userAgent)}</h3>
                          </div>
                          <p className="meta mt-1">
                            Signed in <Timestamp value={s.createdAt} />
                          </p>
                          <details className="mt-1">
                            <summary>Session details</summary>
                            <dl className="detail-grid">
                              <dt>IP address</dt>
                              <dd>
                                <code>{networkLabel(s.ipAddress)}</code>
                              </dd>
                              <dt>Expires</dt>
                              <dd>
                                <Timestamp value={s.expiresAt} />
                              </dd>
                              <dt>Browser details</dt>
                              <dd className="meta">{s.userAgent || "Not reported"}</dd>
                            </dl>
                          </details>
                        </div>
                        {current ? (
                          <Badge variant="primary">Current</Badge>
                        ) : (
                          <ConfirmButton
                            variant="outline"
                            size="sm"
                            type="button"
                            action="Sign out session"
                            description={`Sign out ${deviceLabel(s.userAgent)} at ${networkLabel(s.ipAddress)}? That browser will need to sign in again.`}
                            onConfirm={() => revoke(s.id)}
                          >
                            Sign out
                          </ConfirmButton>
                        )}
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </>
        ))}
    </div>
  );
}
