import { ArrowLeft } from "@phosphor-icons/react";
import { Skeleton } from "boneyard-js/react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Timestamp } from "../../components/Account";
import { Avatar } from "../../components/Avatar";
import { Alert, Badge, Button, ConfirmButton, Input, Label, Select } from "../../components/ui";
import { deviceLabel, eventLabel, networkLabel } from "../../lib/presentation";
import { AdminLayout } from "./AdminLayout";

interface UserDetailData {
  user: {
    id: string;
    name: string;
    email: string;
    emailVerified: boolean;
    image: string | null;
    role: string;
    twoFactorEnabled: boolean;
    banned: boolean | null;
    banReason: string | null;
    createdAt: string;
    updatedAt: string;
  };
  methods: {
    hasPassword: boolean;
    passkeys: { id: string; name: string | null; backedUp: boolean; createdAt: string | null }[];
    twoFactorEnabled: boolean;
  };
  sessions: {
    id: string;
    createdAt: string;
    expiresAt: string;
    ipAddress: string | null;
    userAgent: string | null;
  }[];
  grants: {
    id: string;
    clientId: string;
    clientName: string | null;
    scopes: string[];
    createdAt: string | null;
  }[];
  events: {
    id: string;
    eventType: string;
    description: string;
    createdAt: string;
  }[];
}

export function AdminUserDetailPage({
  actorId,
  actorRole,
}: {
  actorId: string;
  actorRole: string;
}) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<UserDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<{ type: "success" | "destructive"; text: string } | null>(
    null,
  );
  const [name, setName] = useState("");
  const [role, setRole] = useState("user");
  const [banReason, setBanReason] = useState("");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const json = (await res.json()) as UserDetailData;
      setData(json);
      setName(json.user.name);
      setRole(json.user.role);
    } catch {
      setError("Unable to load user details.");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const callAction = async (
    path: string,
    method = "POST",
    body?: unknown,
    successText?: string,
  ) => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch(path, {
        method,
        headers: body ? { "Content-Type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNotice({ type: "destructive", text: json.error ?? "Action failed." });
        return false;
      }
      if (successText) setNotice({ type: "success", text: successText });
      await load();
      return true;
    } catch {
      setNotice({ type: "destructive", text: "Request failed." });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;
    await callAction(
      `/api/admin/users/${encodeURIComponent(id)}`,
      "PATCH",
      { name: name.trim(), ...(actorRole === "admin" ? { role } : {}) },
      "User updated.",
    );
  };

  const canManage =
    data && (actorRole === "admin" || (actorRole === "manager" && data.user.role === "user"));

  return (
    <AdminLayout title={data?.user.name ?? "User details"} description={data?.user.email ?? ""}>
      <div className="space-y-6">
        <Link to="/admin/users" className="form-link inline-flex items-center gap-1.5">
          <ArrowLeft size={15} aria-hidden="true" />
          Back to users
        </Link>

        {notice && <Alert variant={notice.type}>{notice.text}</Alert>}
        {error && <Alert variant="destructive">{error}</Alert>}

        <Skeleton name="admin-user-detail" loading={loading && !data && !error}>
          {data && (
            <div className="space-y-6">
              <div className="panel">
                <div className="panel-row flex-wrap">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <Avatar
                      name={data.user.name}
                      email={data.user.email}
                      image={data.user.image}
                      size="lg"
                      privileged={data.user.role !== "user"}
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={data.user.role !== "user" ? "secondary" : "neutral"}>
                          {data.user.role}
                        </Badge>
                        <Badge variant={data.user.emailVerified ? "success" : "neutral"}>
                          {data.user.emailVerified ? "Email verified" : "Email unverified"}
                        </Badge>
                        {data.user.banned && <Badge variant="destructive">Suspended</Badge>}
                      </div>
                      <p className="font-mono text-xs text-[var(--muted-foreground)] break-all">
                        ID: {data.user.id}
                      </p>
                      <p className="meta">
                        Created <Timestamp value={data.user.createdAt} short />
                      </p>
                    </div>
                  </div>
                  {canManage && data.user.image && (
                    <ConfirmButton
                      type="button"
                      variant="outline"
                      size="sm"
                      action="Remove avatar"
                      description="Delete this user's profile picture from Auth storage?"
                      onConfirm={async () => {
                        await callAction(
                          `/api/admin/users/${encodeURIComponent(data.user.id)}/avatar`,
                          "DELETE",
                          undefined,
                          "Profile picture removed.",
                        );
                      }}
                    >
                      Remove picture
                    </ConfirmButton>
                  )}
                </div>
              </div>

              {canManage && (
                <section className="space-y-4">
                  <h2>Profile & role</h2>
                  <form onSubmit={handleSaveProfile} className="max-w-md space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="adm-usr-name">Display name</Label>
                      <Input
                        id="adm-usr-name"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                    {actorRole === "admin" && (
                      <div className="space-y-1.5">
                        <Label htmlFor="adm-usr-role">Role</Label>
                        <Select
                          id="adm-usr-role"
                          value={role}
                          onChange={(e) => setRole(e.target.value)}
                        >
                          <option value="user">User</option>
                          <option value="manager">Manager</option>
                          <option value="admin">Admin</option>
                        </Select>
                      </div>
                    )}
                    <Button type="submit" size="sm" disabled={saving}>
                      Save changes
                    </Button>
                  </form>
                </section>
              )}

              <section className="space-y-3">
                <h2>Authentication methods</h2>
                <ul className="panel">
                  <li className="panel-row">
                    <span className="text-sm text-[var(--text)]">Password</span>
                    <span className="meta">
                      {data.methods.hasPassword ? "Configured" : "Not set"}
                    </span>
                  </li>
                  <li className="panel-row">
                    <span className="text-sm text-[var(--text)]">Passkeys</span>
                    <div className="flex items-center gap-2">
                      <span className="meta">{data.methods.passkeys.length} registered</span>
                      {canManage &&
                        data.methods.passkeys.length > 0 &&
                        data.methods.hasPassword && (
                          <ConfirmButton
                            type="button"
                            variant="outline"
                            size="sm"
                            action="Revoke all passkeys"
                            description="Remove all registered passkeys for this user?"
                            onConfirm={async () => {
                              await callAction(
                                `/api/admin/users/${encodeURIComponent(data.user.id)}/revoke-passkeys`,
                                "POST",
                                undefined,
                                "All passkeys revoked.",
                              );
                            }}
                          >
                            Revoke all
                          </ConfirmButton>
                        )}
                    </div>
                  </li>
                  <li className="panel-row">
                    <span className="text-sm text-[var(--text)]">Authenticator MFA</span>
                    <div className="flex items-center gap-2">
                      <span className="meta">
                        {data.methods.twoFactorEnabled ? "Enabled" : "Disabled"}
                      </span>
                      {canManage && data.methods.twoFactorEnabled && (
                        <ConfirmButton
                          type="button"
                          variant="outline"
                          size="sm"
                          action="Reset MFA"
                          description="Disable authenticator MFA and clear recovery codes for this user?"
                          onConfirm={async () => {
                            await callAction(
                              `/api/admin/users/${encodeURIComponent(data.user.id)}/reset-mfa`,
                              "POST",
                              undefined,
                              "Authenticator MFA reset.",
                            );
                          }}
                        >
                          Reset MFA
                        </ConfirmButton>
                      )}
                    </div>
                  </li>
                </ul>
                {canManage && (
                  <div className="flex flex-wrap gap-2">
                    {!data.user.emailVerified && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={saving}
                        onClick={() =>
                          void callAction(
                            `/api/admin/users/${encodeURIComponent(data.user.id)}/send-verification`,
                            "POST",
                            undefined,
                            "Verification email sent.",
                          )
                        }
                      >
                        Send verification email
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={saving}
                      onClick={() =>
                        void callAction(
                          `/api/admin/users/${encodeURIComponent(data.user.id)}/send-password-reset`,
                          "POST",
                          undefined,
                          "Password reset email sent.",
                        )
                      }
                    >
                      Send password reset
                    </Button>
                  </div>
                )}
              </section>

              <section className="space-y-3">
                <div className="row-head">
                  <h2>Active sessions ({data.sessions.length})</h2>
                  {canManage && data.sessions.length > 0 && (
                    <ConfirmButton
                      type="button"
                      variant="outline"
                      size="sm"
                      action="Revoke all sessions"
                      description="Sign this user out of all active Auth sessions?"
                      onConfirm={async () => {
                        await callAction(
                          `/api/admin/users/${encodeURIComponent(data.user.id)}/revoke-sessions`,
                          "POST",
                          undefined,
                          "All sessions revoked.",
                        );
                      }}
                    >
                      Revoke all
                    </ConfirmButton>
                  )}
                </div>
                {data.sessions.length === 0 ? (
                  <p className="meta">No active sessions.</p>
                ) : (
                  <ul className="panel">
                    {data.sessions.map((s) => (
                      <li key={s.id} className="panel-row">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text)]">
                            {deviceLabel(s.userAgent)}
                          </p>
                          <p className="meta">
                            {networkLabel(s.ipAddress)}, signed in <Timestamp value={s.createdAt} />
                          </p>
                        </div>
                        {canManage && (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={saving}
                            onClick={() =>
                              void callAction(
                                `/api/admin/users/${encodeURIComponent(data.user.id)}/sessions/${encodeURIComponent(s.id)}`,
                                "DELETE",
                                undefined,
                                "Session revoked.",
                              )
                            }
                          >
                            Revoke
                          </Button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-3">
                <h2>Connected applications ({data.grants.length})</h2>
                {data.grants.length === 0 ? (
                  <p className="meta">No application authorizations.</p>
                ) : (
                  <ul className="panel">
                    {data.grants.map((g) => (
                      <li key={g.id} className="panel-row">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text)]">
                            {g.clientName ?? g.clientId}
                          </p>
                          <p className="meta font-mono truncate">{g.scopes.join(" ")}</p>
                        </div>
                        {canManage && (
                          <ConfirmButton
                            type="button"
                            variant="outline"
                            size="sm"
                            action="Revoke grant"
                            description={`Revoke ${g.clientName ?? g.clientId} access for this user?`}
                            onConfirm={async () => {
                              await callAction(
                                `/api/admin/users/${encodeURIComponent(data.user.id)}/grants/${encodeURIComponent(g.clientId)}`,
                                "DELETE",
                                undefined,
                                "Application grant revoked.",
                              );
                            }}
                          >
                            Revoke
                          </ConfirmButton>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section className="space-y-3">
                <h2>Recent security activity</h2>
                {data.events.length === 0 ? (
                  <p className="meta">No recent security events.</p>
                ) : (
                  <ul className="panel">
                    {data.events.slice(0, 10).map((ev) => (
                      <li key={ev.id} className="panel-row">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--text)]">{eventLabel(ev)}</p>
                          <p className="meta">
                            <Timestamp value={ev.createdAt} />
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {canManage && data.user.id !== actorId && (
                <section className="space-y-4">
                  <h2>Account status & lifecycle</h2>
                  <div className="panel">
                    <div className="panel-row flex-wrap">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-[var(--text)]">
                          {data.user.banned ? "Restore suspended account" : "Suspend account"}
                        </p>
                        <p className="meta">
                          {data.user.banned
                            ? `Currently suspended${data.user.banReason ? `: ${data.user.banReason}` : "."}`
                            : "Blocks sign-in and revokes all active sessions."}
                        </p>
                        {!data.user.banned && (
                          <Input
                            className="mt-2 max-w-sm"
                            placeholder="Reason (optional)"
                            value={banReason}
                            onChange={(e) => setBanReason(e.target.value)}
                          />
                        )}
                      </div>
                      {data.user.banned ? (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={saving}
                          onClick={() =>
                            void callAction(
                              `/api/admin/users/${encodeURIComponent(data.user.id)}/restore`,
                              "POST",
                              undefined,
                              "Account restored.",
                            )
                          }
                        >
                          Restore
                        </Button>
                      ) : (
                        <ConfirmButton
                          type="button"
                          variant="destructive-outline"
                          size="sm"
                          action="Suspend account"
                          description={`Suspend ${data.user.email} and end all active sessions?`}
                          onConfirm={async () => {
                            await callAction(
                              `/api/admin/users/${encodeURIComponent(data.user.id)}/suspend`,
                              "POST",
                              { reason: banReason.trim() || undefined },
                              "Account suspended.",
                            );
                          }}
                        >
                          Suspend
                        </ConfirmButton>
                      )}
                    </div>
                    <div className="panel-row flex-wrap">
                      <div>
                        <p className="text-sm font-medium text-[var(--text)]">Export user data</p>
                        <p className="meta">
                          Download profile, passkeys, grants, and security events.
                        </p>
                      </div>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          window.location.assign(
                            `/api/admin/users/${encodeURIComponent(data.user.id)}/export`,
                          );
                        }}
                      >
                        Export JSON
                      </Button>
                    </div>
                    <div className="panel-row flex-wrap">
                      <div>
                        <p className="text-sm font-medium text-[var(--destructive)]">
                          Delete account
                        </p>
                        <p className="meta">
                          Permanently removes this user, credentials, and sessions.
                        </p>
                      </div>
                      <ConfirmButton
                        type="button"
                        variant="destructive-outline"
                        size="sm"
                        action="Delete user"
                        description={`Permanently delete ${data.user.email}? This cannot be undone.`}
                        onConfirm={async () => {
                          const ok = await callAction(
                            `/api/admin/users/${encodeURIComponent(data.user.id)}`,
                            "DELETE",
                          );
                          if (ok) navigate("/admin/users", { replace: true });
                        }}
                      >
                        Delete user
                      </ConfirmButton>
                    </div>
                  </div>
                </section>
              )}
            </div>
          )}
        </Skeleton>
      </div>
    </AdminLayout>
  );
}
