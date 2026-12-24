import { CaretRight, Plus } from "@phosphor-icons/react";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Avatar } from "../../components/Avatar";
import { Alert, Badge, Button, Input, Label, Modal } from "../../components/ui";
import { PasswordInput } from "../auth/PasswordInput";
import { AdminLayout } from "./AdminLayout";

interface UserRow {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  role: string;
  banned: boolean | null;
  createdAt: string;
}

export function AdminUsersPage({ actorRole }: { actorRole: string }) {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const limit = 25;

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newRole, setNewRole] = useState<"user" | "admin" | "superadmin">("user");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{
    type: "success" | "destructive";
    text: string;
  } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
      });
      if (q.trim()) params.set("q", q.trim());
      if (roleFilter) params.set("role", roleFilter);
      if (statusFilter) params.set("status", statusFilter);
      const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      const data = (await res.json()) as { users: UserRow[]; total: number };
      setUsers(data.users);
      setTotal(data.total);
    } catch {
      setError("Unable to load users.");
    } finally {
      setLoading(false);
    }
  }, [q, roleFilter, statusFilter, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName.trim(),
          email: newEmail.trim(),
          password: newPassword,
          role: newRole,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setStatusMsg({ type: "destructive", text: json.error ?? "Failed to create user." });
        return;
      }
      setCreating(false);
      setNewName("");
      setNewEmail("");
      setNewPassword("");
      setNewRole("user");
      setStatusMsg({ type: "success", text: "User account created." });
      await load();
    } catch {
      setStatusMsg({ type: "destructive", text: "Could not create user." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminLayout
      action={
        <Button type="button" size="sm" onClick={() => setCreating(true)}>
          <Plus size={16} aria-hidden="true" />
          Create user
        </Button>
      }
    >
      <div className="space-y-4">
        {statusMsg && !creating && <Alert variant={statusMsg.type}>{statusMsg.text}</Alert>}
        {error && <Alert variant="destructive">{error}</Alert>}

        <div className="flex flex-col gap-3 sm:flex-row">
          <Input
            type="search"
            aria-label="Search users"
            placeholder="Search by name or email…"
            value={q}
            onChange={(e) => {
              setOffset(0);
              setQ(e.target.value);
            }}
            className="sm:flex-1"
          />
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(e) => {
              setOffset(0);
              setRoleFilter(e.target.value);
            }}
            className="min-h-11 rounded-[var(--radius)] border border-[var(--input)] bg-[var(--background)] px-3 text-sm text-[var(--text)]"
          >
            <option value="">All roles</option>
            <option value="superadmin">Superadmin</option>
            <option value="admin">Admin</option>
            <option value="user">User</option>
          </select>
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => {
              setOffset(0);
              setStatusFilter(e.target.value);
            }}
            className="min-h-11 rounded-[var(--radius)] border border-[var(--input)] bg-[var(--background)] px-3 text-sm text-[var(--text)]"
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="unverified">Unverified email</option>
          </select>
        </div>

        {loading ? (
          <output className="description">Loading users…</output>
        ) : users.length === 0 ? (
          <p className="meta">No users match the current filter.</p>
        ) : (
          <ul className="panel">
            {users.map((u) => (
              <li key={u.id} className="border-t first:border-t-0 border-[var(--hairline)]">
                <Link to={`/admin/users/${u.id}`} className="panel-link">
                  <div className="flex items-center gap-3 min-w-0">
                    <Avatar
                      name={u.name}
                      email={u.email}
                      image={u.image}
                      size="sm"
                      privileged={u.role === "admin" || u.role === "superadmin"}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium text-[var(--text)] truncate">{u.name}</p>
                        {u.role !== "user" && (
                          <Badge variant="secondary">
                            {u.role === "superadmin" ? "Superadmin" : "Admin"}
                          </Badge>
                        )}
                        {u.banned && <Badge variant="destructive">Suspended</Badge>}
                        {!u.emailVerified && <Badge variant="neutral">Unverified</Badge>}
                      </div>
                      <p className="meta truncate">{u.email}</p>
                    </div>
                  </div>
                  <CaretRight
                    size={16}
                    className="text-[var(--muted-foreground)] shrink-0"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}

        {(offset > 0 || offset + limit < total) && (
          <div className="flex items-center justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - limit))}
            >
              Previous
            </Button>
            <span className="meta">
              {offset + 1}–{Math.min(offset + limit, total)} of {total}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={offset + limit >= total}
              onClick={() => setOffset(offset + limit)}
            >
              Next
            </Button>
          </div>
        )}
      </div>

      <Modal
        open={creating}
        onClose={() => {
          if (!saving) setCreating(false);
        }}
        title="Create user"
        description="Provision a new Auth identity directly."
      >
        <form onSubmit={handleCreate} className="space-y-4">
          {statusMsg?.type === "destructive" && (
            <Alert variant="destructive">{statusMsg.text}</Alert>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="adm-new-user-name">Name</Label>
            <Input
              id="adm-new-user-name"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adm-new-user-email">Email</Label>
            <Input
              id="adm-new-user-email"
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="adm-new-user-pw" hint="12–128 characters">
              Temporary password
            </Label>
            <PasswordInput
              id="adm-new-user-pw"
              required
              minLength={12}
              maxLength={128}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          {actorRole === "superadmin" && (
            <div className="space-y-1.5">
              <Label htmlFor="adm-new-user-role">Role</Label>
              <select
                id="adm-new-user-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as "user" | "admin" | "superadmin")}
                className="w-full min-h-11 rounded-[var(--radius)] border border-[var(--input)] bg-[var(--background)] px-3 text-sm text-[var(--text)]"
              >
                <option value="user">User</option>
                <option value="admin">Admin</option>
                <option value="superadmin">Superadmin</option>
              </select>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setCreating(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Creating…" : "Create user"}
            </Button>
          </div>
        </form>
      </Modal>
    </AdminLayout>
  );
}
