import { AppWindow, CaretRight, Fingerprint, Key, SignIn, UserCircle } from "@phosphor-icons/react";
import { Skeleton } from "boneyard-js/react";
import { useState } from "react";
import { Empty, PageHeader, Timestamp, useAccount } from "../../components/Account";
import { Button, Modal } from "../../components/ui";
import { dateLabel, deviceLabel, eventLabel, networkLabel } from "../../lib/presentation";

interface EventItem {
  id: string;
  eventType: string;
  description: string;
  ipAddress: string | null;
  userAgent: string | null;
  metadata?: Record<string, unknown> | null;
  createdAt: string;
}

function eventIcon(type: string) {
  if (type.includes("passkey")) return Fingerprint;
  if (/password|factor|mfa/.test(type)) return Key;
  if (/oauth|client/.test(type)) return AppWindow;
  if (/session|sign/.test(type)) return SignIn;
  return UserCircle;
}

export function ActivityPage() {
  const [offset, setOffset] = useState(0);
  const [selectedEvent, setSelectedEvent] = useState<EventItem | null>(null);
  const { data, loading, errorAlert } = useAccount<{ events: EventItem[] }>(
    `/api/account/activity?offset=${offset}&limit=21`,
  );
  const groups = new Map<string, EventItem[]>();
  for (const event of data?.events.slice(0, 20) ?? []) {
    const date = dateLabel(event.createdAt, false);
    const list = groups.get(date) ?? [];
    list.push(event);
    groups.set(date, list);
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Activity"
        description="Review sign-ins and changes to your account. If you don’t recognize an event, check your active sessions."
      />
      {errorAlert ?? (
        <Skeleton name="account-activity" loading={loading}>
          {data && (
            <div className="space-y-6">
              {!data.events.length && (
                <Empty title="No activity to show">
                  Sign-ins and account changes will appear here.
                </Empty>
              )}
              {Array.from(groups, ([date, events]) => (
                <section className="space-y-2.5" key={date}>
                  <h2 className="section-label">{date}</h2>
                  <ul className="panel">
                    {events.map((ev) => {
                      const Icon = eventIcon(ev.eventType);
                      return (
                        <li key={ev.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedEvent(ev)}
                            className="panel-link"
                          >
                            <div className="flex min-w-0 flex-1 items-center gap-3">
                              <Icon
                                size={16}
                                className="shrink-0 text-[var(--primary)]"
                                aria-hidden="true"
                              />
                              <span className="record-title truncate">
                                {eventLabel(ev)}
                                {ev.userAgent && (
                                  <span className="font-normal text-[var(--muted-foreground)]">
                                    {" "}
                                    ({deviceLabel(ev.userAgent)})
                                  </span>
                                )}
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              <time className="meta" dateTime={ev.createdAt}>
                                {new Date(ev.createdAt).toLocaleTimeString(undefined, {
                                  hour: "numeric",
                                  minute: "2-digit",
                                })}
                              </time>
                              <CaretRight
                                size={14}
                                className="text-[var(--muted-foreground)] shrink-0"
                                aria-hidden="true"
                              />
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              {(offset > 0 || data.events.length > 20) && (
                <div className="mt-4 flex justify-between">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={offset === 0}
                    onClick={() => setOffset(offset - 20)}
                  >
                    Newer events
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={data.events.length <= 20}
                    onClick={() => setOffset(offset + 20)}
                  >
                    Older events
                  </Button>
                </div>
              )}
              <Modal
                open={Boolean(selectedEvent)}
                onClose={() => setSelectedEvent(null)}
                title={selectedEvent ? eventLabel(selectedEvent) : ""}
                description={
                  selectedEvent?.userAgent ? deviceLabel(selectedEvent.userAgent) : undefined
                }
              >
                {selectedEvent && (
                  <div className="space-y-4">
                    <dl className="detail-grid">
                      <dt>Time</dt>
                      <dd>
                        <Timestamp value={selectedEvent.createdAt} />
                      </dd>
                      <dt>IP address</dt>
                      <dd>
                        <code>{networkLabel(selectedEvent.ipAddress)}</code>
                      </dd>
                      <dt>Event</dt>
                      <dd>{selectedEvent.description}</dd>
                      {typeof selectedEvent.metadata?.clientId === "string" && (
                        <>
                          <dt>Client ID</dt>
                          <dd>
                            <code>{selectedEvent.metadata.clientId}</code>
                          </dd>
                        </>
                      )}
                      {selectedEvent.userAgent && (
                        <>
                          <dt>Browser details</dt>
                          <dd className="meta">{selectedEvent.userAgent}</dd>
                        </>
                      )}
                    </dl>
                    <div className="flex justify-end pt-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setSelectedEvent(null)}
                      >
                        Close
                      </Button>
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
