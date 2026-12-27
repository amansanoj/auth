import { CaretRight, Devices } from "@phosphor-icons/react";
import { Skeleton } from "boneyard-js/react";
import { useState } from "react";
import { Empty, PageHeader, Timestamp, useAccount } from "../../components/Account";
import { Alert, Badge, Button, ConfirmButton, Modal } from "../../components/ui";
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
  const { data, loading, errorAlert, reload } = useAccount<{ sessions: SessionItem[] }>(
    "/api/account/sessions",
  );
  const [notice, setNotice] = useState("");
  const [selectedSession, setSelectedSession] = useState<SessionItem | null>(null);
  const [revoking, setRevoking] = useState(false);
  const [revokeError, setRevokeError] = useState(false);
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
      {errorAlert ?? (
        <Skeleton name="account-sessions" loading={loading}>
          {data && (
            <div className="space-y-6">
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
                        {current ? "This session" : `Other sessions (${rows.length})`}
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
                        <li key={s.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setRevokeError(false);
                              setSelectedSession(s);
                            }}
                            className="panel-link"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <Devices
                                  size={16}
                                  className="text-[var(--primary)] shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="record-title truncate">
                                  {deviceLabel(s.userAgent)}
                                </span>
                              </div>
                              <p className="meta mt-0.5">
                                Signed in <Timestamp value={s.createdAt} />
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {current && <Badge variant="primary">Current</Badge>}
                              <CaretRight
                                size={14}
                                className="text-[var(--muted-foreground)] shrink-0"
                                aria-hidden="true"
                              />
                            </div>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
              <Modal
                open={Boolean(selectedSession)}
                onClose={() => {
                  if (!revoking) setSelectedSession(null);
                }}
                title={selectedSession ? deviceLabel(selectedSession.userAgent) : ""}
                description={selectedSession?.isCurrent ? "Current session" : "Active session"}
              >
                {selectedSession && (
                  <div className="space-y-4">
                    {revokeError && (
                      <Alert variant="destructive">
                        Couldn't sign out this session. Refresh to check its current status.
                      </Alert>
                    )}
                    <dl className="detail-grid">
                      <dt>Signed in</dt>
                      <dd>
                        <Timestamp value={selectedSession.createdAt} />
                      </dd>
                      <dt>Expires</dt>
                      <dd>
                        <Timestamp value={selectedSession.expiresAt} />
                      </dd>
                      <dt>IP address</dt>
                      <dd>
                        <code>{networkLabel(selectedSession.ipAddress)}</code>
                      </dd>
                      <dt>Browser details</dt>
                      <dd className="meta">{selectedSession.userAgent || "Not reported"}</dd>
                    </dl>
                    <div className="flex flex-wrap justify-end gap-2 pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        disabled={revoking}
                        onClick={() => setSelectedSession(null)}
                      >
                        Close
                      </Button>
                      {!selectedSession.isCurrent && (
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={revoking}
                          onClick={async () => {
                            setRevoking(true);
                            setRevokeError(false);
                            try {
                              await revoke(selectedSession.id);
                              setSelectedSession(null);
                            } catch {
                              setRevokeError(true);
                            } finally {
                              setRevoking(false);
                            }
                          }}
                        >
                          {revoking ? "Signing out…" : "Sign out session"}
                        </Button>
                      )}
                    </div>
                  </div>
                )}
              </Modal>
            </div>
          )}
        </Skeleton>
      )}
    </div>
  );
}
