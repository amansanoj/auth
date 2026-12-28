import { Skeleton } from "boneyard-js/react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Alert, Button, Input, Label, Select } from "../../components/ui";
import { AdminLayout } from "./AdminLayout";

interface SettingsResponse {
  settings: {
    registrationPolicy: "closed" | "invite_only" | "public";
    sessionTtlSeconds: number;
    reauthWindowSeconds: number;
    defaultAccessTokenTtl: number;
    requireMfaForAdmins: boolean;
  };
  status: {
    issuer: string;
    emailConfigured: boolean;
    emailSender: string;
    avatarStorageConfigured: boolean;
    environment: string;
  };
}

export function AdminSettingsPage({ actorRole }: { actorRole: string }) {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: "success" | "destructive"; text: string } | null>(
    null,
  );

  const [registrationPolicy, setRegistrationPolicy] = useState<"closed" | "invite_only" | "public">(
    "closed",
  );
  const [sessionHours, setSessionHours] = useState(168);
  const [reauthMinutes, setReauthMinutes] = useState(10);
  const [tokenTtl, setTokenTtl] = useState(900);
  const [requireMfaForAdmins, setRequireMfaForAdmins] = useState(false);

  const isAdmin = actorRole === "admin";

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/settings", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const json = (await res.json()) as SettingsResponse;
      setData(json);
      setRegistrationPolicy(json.settings.registrationPolicy);
      setSessionHours(Math.round(json.settings.sessionTtlSeconds / 3600));
      setReauthMinutes(Math.round(json.settings.reauthWindowSeconds / 60));
      setTokenTtl(json.settings.defaultAccessTokenTtl);
      setRequireMfaForAdmins(json.settings.requireMfaForAdmins);
    } catch {
      setNotice({ type: "destructive", text: "Unable to load platform settings." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!isAdmin) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationPolicy,
          sessionTtlSeconds: sessionHours * 3600,
          reauthWindowSeconds: reauthMinutes * 60,
          defaultAccessTokenTtl: tokenTtl,
          requireMfaForAdmins,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setNotice({ type: "destructive", text: json.error ?? "Failed to update settings." });
        return;
      }
      setNotice({ type: "success", text: "Platform settings saved." });
      await load();
    } catch {
      setNotice({ type: "destructive", text: "Could not save settings." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      title="Settings"
      description="Configure registration policy, session lifetimes, and token defaults."
    >
      <div className="space-y-6">
        {notice && <Alert variant={notice.type}>{notice.text}</Alert>}

        <Skeleton name="admin-settings" loading={loading && !data}>
          {data && (
            <div className="space-y-6">
              {!isAdmin && (
                <Alert variant="info">
                  Settings are read-only for managers. Only an admin can modify platform policies.
                </Alert>
              )}

              <form onSubmit={handleSave} className="max-w-lg space-y-5">
                <div className="space-y-1.5">
                  <Label htmlFor="set-reg-policy">Registration policy</Label>
                  <Select
                    id="set-reg-policy"
                    disabled={!isAdmin || saving}
                    value={registrationPolicy}
                    onChange={(e) =>
                      setRegistrationPolicy(e.target.value as "closed" | "invite_only" | "public")
                    }
                  >
                    <option value="closed">Closed (administrators provision accounts)</option>
                    <option value="invite_only">Invite only (email-bound token required)</option>
                    <option value="public">Public registration (verified email required)</option>
                  </Select>
                  {registrationPolicy === "public" && (
                    <Alert variant="warning">
                      Cloudflare Email Sending on the free plan may restrict delivery to verified
                      destination addresses. Confirm recipient delivery works before keeping public
                      registration open.
                    </Alert>
                  )}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="set-session-hours" hint="1–720 hours">
                      Session lifetime (hours)
                    </Label>
                    <Input
                      id="set-session-hours"
                      type="number"
                      min={1}
                      max={720}
                      disabled={!isAdmin || saving}
                      value={sessionHours}
                      onChange={(e) => setSessionHours(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="set-reauth-mins" hint="1–60 min">
                      Reauth window
                    </Label>
                    <Input
                      id="set-reauth-mins"
                      type="number"
                      min={1}
                      max={60}
                      disabled={!isAdmin || saving}
                      value={reauthMinutes}
                      onChange={(e) => setReauthMinutes(Number(e.target.value))}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="set-token-ttl" hint="60–3600 seconds">
                    Default OAuth access token TTL (seconds)
                  </Label>
                  <Input
                    id="set-token-ttl"
                    type="number"
                    min={60}
                    max={3600}
                    disabled={!isAdmin || saving}
                    value={tokenTtl}
                    onChange={(e) => setTokenTtl(Number(e.target.value))}
                  />
                </div>

                <label className="flex items-center gap-2.5 text-sm text-[var(--text)]">
                  <input
                    type="checkbox"
                    disabled={!isAdmin || saving}
                    checked={requireMfaForAdmins}
                    onChange={(e) => setRequireMfaForAdmins(e.target.checked)}
                  />
                  <span>Require MFA or passkeys for administrator accounts</span>
                </label>

                {isAdmin && (
                  <Button type="submit" disabled={saving}>
                    {saving ? "Saving…" : "Save settings"}
                  </Button>
                )}
              </form>

              <section className="space-y-3">
                <h2>Infrastructure & service status</h2>
                <ul className="panel">
                  <li className="panel-row flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm text-[var(--text)]">Canonical issuer</span>
                    <code className="text-xs text-[var(--muted-foreground)] break-all sm:break-normal">
                      {data.status.issuer}
                    </code>
                  </li>
                  <li className="panel-row flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm text-[var(--text)]">Transactional email</span>
                    <span className="meta break-all sm:break-normal">
                      {data.status.emailConfigured ? data.status.emailSender : "Unavailable"}
                    </span>
                  </li>
                  <li className="panel-row flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm text-[var(--text)]">Avatar storage (R2)</span>
                    <span className="meta">
                      {data.status.avatarStorageConfigured
                        ? "Connected (auth-avatars)"
                        : "Not configured"}
                    </span>
                  </li>
                  <li className="panel-row flex-col items-start gap-0.5 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-sm text-[var(--text)]">Environment</span>
                    <span className="meta">{data.status.environment}</span>
                  </li>
                </ul>
              </section>
            </div>
          )}
        </Skeleton>
      </div>
    </AdminLayout>
  );
}
