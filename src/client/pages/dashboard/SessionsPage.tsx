import { Devices } from "@phosphor-icons/react";
import { useState } from "react";
import { Empty, PageHeader, Timestamp, useAccount } from "../../components/Account";
import { Alert, Badge, ConfirmButton, Disclosure } from "../../components/ui";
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
                <section key={String(current)} className="space-y-3">
                  <div className="row-head">
                    <h2 className="section-label">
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
                  <ul className="panel">
                    {rows.map((s) => (
                      <li key={s.id} className="panel-row items-start">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <Devices
                              size={16}
                              className="text-[var(--primary)] shrink-0"
                              aria-hidden="true"
                            />
                            <h3 className="record-title">{deviceLabel(s.userAgent)}</h3>
                          </div>
                          <p className="meta mt-0.5">
                            Signed in <Timestamp value={s.createdAt} />
                          </p>
                          <Disclosure compact label="Details">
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
                          </Disclosure>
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
