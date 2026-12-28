import { Skeleton } from "boneyard-js/react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Timestamp } from "../../components/Account";
import {
  Alert,
  Badge,
  Button,
  ConfirmButton,
  CopyButton,
  Input,
  Label,
  Select,
} from "../../components/ui";
import { AdminLayout } from "./AdminLayout";

interface InviteRow {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  usedAt: string | null;
}

export function AdminInvitationsPage({ actorRole }: { actorRole: string }) {
  const [invites, setInvites] = useState<InviteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"user" | "manager" | "admin">("user");
  const [oneTimeUrl, setOneTimeUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<{ type: "success" | "destructive"; text: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/invitations", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { invitations: InviteRow[] };
      setInvites(data.invitations);
    } catch {
      setStatus({ type: "destructive", text: "Unable to load invitations." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch("/api/admin/invitations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), role }),
      });
      const json = (await res.json()) as { error?: string; inviteUrl?: string };
      if (!res.ok) {
        setStatus({ type: "destructive", text: json.error ?? "Failed to create invitation." });
        return;
      }
      setEmail("");
      setOneTimeUrl(json.inviteUrl ?? null);
      await load();
    } catch {
      setStatus({ type: "destructive", text: "Could not create invitation." });
    } finally {
      setSaving(false);
    }
  };

  const revokeInvite = async (id: string) => {
    const res = await fetch(`/api/admin/invitations/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setStatus({ type: "success", text: "Invitation revoked." });
      await load();
    }
  };

  return (
    <AdminLayout
      title="Invitations"
      description="Issue and revoke email-bound registration invitations."
    >
      <div className="space-y-6">
        {status && <Alert variant={status.type}>{status.text}</Alert>}
        <form
          onSubmit={handleCreate}
          className="flex max-w-xl flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="adm-inv-email">Invitee email</Label>
            <Input
              id="adm-inv-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="collaborator@example.com"
            />
          </div>
          {actorRole === "admin" && (
            <div className="space-y-1.5">
              <Label htmlFor="adm-inv-role">Role</Label>
              <Select
                id="adm-inv-role"
                value={role}
                onChange={(e) => setRole(e.target.value as "user" | "manager" | "admin")}
                className="w-auto min-w-32"
              >
                <option value="user">User</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
              </Select>
            </div>
          )}
          <Button type="submit" variant="outline" disabled={saving}>
            Create invitation
          </Button>
        </form>

        {oneTimeUrl && (
          <div className="space-y-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--card)] p-3.5">
            <p className="text-xs font-medium text-[var(--text)]">One-time invitation link</p>
            <p className="break-all font-mono text-xs text-[var(--muted-foreground)]">
              {oneTimeUrl}
            </p>
            <div className="flex flex-wrap gap-2">
              <CopyButton value={oneTimeUrl} label="Copy invite link" />
              <Button type="button" variant="ghost" size="sm" onClick={() => setOneTimeUrl(null)}>
                Hide link
              </Button>
            </div>
          </div>
        )}

        <Skeleton name="admin-invitations" loading={loading}>
          {!loading &&
            (invites.length === 0 ? (
              <p className="meta">No invitations issued.</p>
            ) : (
              <ul className="panel">
                {invites.map((inv) => {
                  const expired = !inv.usedAt && Date.parse(inv.expiresAt) <= Date.now();
                  return (
                    <li key={inv.id} className="panel-row flex-wrap">
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-medium text-[var(--text)] truncate">
                          {inv.email}
                        </p>
                        <p className="meta">
                          Role: {inv.role}, expires <Timestamp value={inv.expiresAt} />
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={inv.usedAt ? "neutral" : expired ? "neutral" : "primary"}>
                          {inv.usedAt ? "Used" : expired ? "Expired" : "Pending"}
                        </Badge>
                        {!inv.usedAt && (
                          <ConfirmButton
                            type="button"
                            variant="ghost"
                            size="sm"
                            action="Revoke invitation"
                            description={`Revoke the invitation for ${inv.email}?`}
                            onConfirm={() => revokeInvite(inv.id)}
                          >
                            Revoke
                          </ConfirmButton>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ))}
        </Skeleton>
      </div>
    </AdminLayout>
  );
}
