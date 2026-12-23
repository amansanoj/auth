import { DownloadSimple, Trash } from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Button, Input, Label, Modal } from "../../components/ui";
import { authClient } from "../../lib/auth-client";

export function ProfilePage({
  user,
  onUpdated,
}: {
  user: { id: string; name: string; email: string };
  onUpdated: () => void;
}) {
  const navigate = useNavigate();
  const [name, setName] = useState(user.name);
  const [newEmail, setNewEmail] = useState("");
  const [deleteConfirm, setDeleteConfirm] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const [status, setStatus] = useState<{ type: "success" | "destructive"; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const handleNameUpdate = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await authClient.updateUser({ name: name.trim() });
      if (res.error) {
        setStatus({ type: "destructive", text: res.error.message ?? "Failed to update name." });
        return;
      }
      setStatus({ type: "success", text: "Display name updated." });
      onUpdated();
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Check your connection and refresh before trying again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleEmailChange = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await authClient.changeEmail({
        newEmail: newEmail.trim(),
        callbackURL: `${window.location.origin}/profile`,
      });
      if (res.error) {
        setStatus({
          type: "destructive",
          text: res.error.message ?? "Failed to request email change.",
        });
        return;
      }
      setNewEmail("");
      setStatus({
        type: "success",
        text: "Confirmation link sent to your current email address.",
      });
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Check your connection and refresh before trying again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const response = await fetch("/api/account/export", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const file = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = file;
      link.download = "auth-account.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(file), 30000);
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not export your account. Sign in again and retry.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async (e: FormEvent) => {
    e.preventDefault();
    if (deleteConfirm.trim() !== user.email) {
      setStatus({ type: "destructive", text: "Type your email address exactly to confirm." });
      return;
    }
    setBusy(true);
    try {
      const res = await authClient.deleteUser({
        password: deletePassword || undefined,
      });
      if (res.error) {
        setStatus({
          type: "destructive",
          text: res.error.message ?? "Unable to delete account. Recent authentication is required.",
        });
        setDeletePassword("");
        return;
      }
      navigate("/sign-in", { replace: true });
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Check your connection and refresh before trying again.",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="text-3xl font-bold text-[var(--text)]">Profile</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Manage your identity details, primary email, and account data.
        </p>
      </div>

      {status && <Alert variant={status.type}>{status.text}</Alert>}

      <section className="min-w-0">
        <h2 className="text-lg font-semibold text-[var(--text)]">Display name</h2>
        <form
          onSubmit={handleNameUpdate}
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="profile-name">Name</Label>
            <Input
              id="profile-name"
              autoComplete="name"
              maxLength={100}
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={busy || !name.trim() || name.trim() === user.name}>
            Save
          </Button>
        </form>
      </section>

      <section className="min-w-0">
        <h2 className="text-lg font-semibold text-[var(--text)]">Primary email</h2>
        <p className="mt-1 text-xs text-[var(--muted-foreground)]">
          Current: <span className="font-mono text-[var(--text)]">{user.email}</span>
        </p>
        <form
          onSubmit={handleEmailChange}
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="profile-new-email">New email address</Label>
            <Input
              id="profile-new-email"
              type="email"
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="new@example.com"
            />
          </div>
          <Button type="submit" variant="outline" disabled={busy}>
            Request change
          </Button>
        </form>
      </section>

      <section className="min-w-0">
        <h2 className="text-lg font-semibold text-[var(--text)]">Data export</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Download your identity profile, registered passkey metadata, connected applications, and
          security activity as JSON. Secrets and credentials are never included.
        </p>
        <div className="mt-4">
          <Button type="button" variant="outline" disabled={busy} onClick={handleExport}>
            <DownloadSimple size={16} aria-hidden="true" />
            <span>Export account data</span>
          </Button>
        </div>
      </section>

      <section className="rounded-[var(--radius)] border border-[var(--destructive)]/40 bg-[var(--card)] p-5">
        <h2 className="text-lg font-semibold text-[var(--destructive)]">Delete account</h2>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Permanently deletes your Auth identity, passkeys, MFA configuration, sessions, and OAuth
          grants. Data stored independently by relying applications is not automatically deleted.
        </p>
        <div className="mt-4">
          <Button type="button" variant="destructive" onClick={() => setDeleteModalOpen(true)}>
            <Trash size={16} aria-hidden="true" />
            <span>Delete account</span>
          </Button>
        </div>
      </section>

      <Modal
        open={deleteModalOpen}
        onClose={() => {
          setDeletePassword("");
          setDeleteConfirm("");
          setDeleteModalOpen(false);
        }}
        title="Delete Auth account"
        description="This action cannot be undone. Confirm with your email address and password."
      >
        <form onSubmit={handleDeleteAccount} className="space-y-4">
          {status?.type === "destructive" && <Alert variant="destructive">{status.text}</Alert>}
          <div className="space-y-1.5">
            <Label htmlFor="delete-confirm-email">Type {user.email}</Label>
            <Input
              id="delete-confirm-email"
              type="email"
              required
              value={deleteConfirm}
              onChange={(e) => setDeleteConfirm(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="delete-confirm-password">Password (if configured)</Label>
            <Input
              id="delete-confirm-password"
              autoComplete="current-password"
              type="password"
              value={deletePassword}
              onChange={(e) => setDeletePassword(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setDeletePassword("");
                setDeleteConfirm("");
                setDeleteModalOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={busy}>
              Confirm deletion
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
