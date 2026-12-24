import { AppWindow, Fingerprint, Key, SignIn, UserCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { Empty, PageHeader, Timestamp, useAccount } from "../../components/Account";
import { Button, Disclosure } from "../../components/ui";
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
  const { data, pending } = useAccount<{ events: EventItem[] }>(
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
      {pending ??
        (data && (
          <>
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
                      <li key={ev.id} className="panel-row items-start">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <Icon
                            size={16}
                            className="mt-1 shrink-0 text-[var(--primary)]"
                            aria-hidden="true"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                              <h3 className="record-title">
                                {eventLabel(ev)}
                                {ev.userAgent && (
                                  <span className="font-normal text-[var(--muted-foreground)]">
                                    {" "}
                                    · {deviceLabel(ev.userAgent)}
                                  </span>
                                )}
                              </h3>
                              <time className="meta shrink-0" dateTime={ev.createdAt}>
                                {new Date(ev.createdAt).toLocaleTimeString(undefined, {
                                  hour: "numeric",
                                  minute: "2-digit",
                                })}
                              </time>
                            </div>
                            <Disclosure compact label="Details">
                              <dl className="detail-grid">
                                <dt>Time</dt>
                                <dd>
                                  <Timestamp value={ev.createdAt} />
                                </dd>
                                <dt>IP address</dt>
                                <dd>
                                  <code>{networkLabel(ev.ipAddress)}</code>
                                </dd>
                                <dt>Event</dt>
                                <dd>{ev.description}</dd>
                                {typeof ev.metadata?.clientId === "string" && (
                                  <>
                                    <dt>Client ID</dt>
                                    <dd>
                                      <code>{ev.metadata.clientId}</code>
                                    </dd>
                                  </>
                                )}
                                {ev.userAgent && (
                                  <>
                                    <dt>Browser details</dt>
                                    <dd>{ev.userAgent}</dd>
                                  </>
                                )}
                              </dl>
                            </Disclosure>
                          </div>
                        </div>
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
          </>
        ))}
    </div>
  );
}
