import { Skeleton } from "boneyard-js/react";
import { type FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PageHeader, useAccount } from "../../components/Account";
import { AvatarUploader } from "../../components/AvatarUploader";
import { Alert, Button, Input, Label, Modal } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { PasswordInput } from "../auth/PasswordInput";

export function ProfilePage({
  user,
  onUpdated,
}: {
  user: { id: string; name: string; email: string; image?: string | null; role?: string };
  onUpdated: () => void;
}) {
  const navigate = useNavigate();
  const { data, loading, errorAlert, reload } = useAccount<{
    methods: { hasPassword: boolean };
    user: { emailVerified: boolean; image?: string | null; role?: string };
  }>("/api/account/overview");
  const [changingEmail, setChangingEmail] = useState(false);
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
      setName(name.trim());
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
      setChangingEmail(false);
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
      <PageHeader title="Profile" description="Manage your personal details and account data." />
      {status && !deleteModalOpen && <Alert variant={status.type}>{status.text}</Alert>}
      {errorAlert}
      <Skeleton name="account-profile" loading={loading && !errorAlert}>
        <div className="space-y-8">
          <AvatarUploader
            name={user.name}
            email={user.email}
            image={data?.user.image ?? user.image}
            privileged={user.role === "admin" || user.role === "manager"}
            onChanged={() => {
              reload();
              onUpdated();
            }}
          />
          <section className="min-w-0">
            <h2 className="text-lg font-semibold text-[var(--text)]">Display name</h2>
            <form
              onSubmit={handleNameUpdate}
              className="mt-3 flex max-w-md flex-col gap-3 sm:flex-row sm:items-end"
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
              <Button
                type="submit"
                className="self-start sm:self-end"
                disabled={busy || !name.trim() || name.trim() === user.name}
              >
                Save name
              </Button>
              {name.trim() !== user.name && (
                <Button
                  variant="ghost"
                  type="button"
                  disabled={busy}
                  onClick={() => setName(user.name)}
                >
                  Discard
                </Button>
              )}
            </form>
          </section>

          <section className="min-w-0 space-y-3">
            <h2 className="text-lg font-semibold text-[var(--text)]">Primary email</h2>
            <div className="panel">
              <div className="panel-row flex-col items-start gap-3 sm:flex-row sm:items-center">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[var(--text)] break-all sm:truncate">
                    {user.email}
                  </p>
                  {data && (
                    <p className="meta mt-0.5 inline-flex items-center gap-1.5">
                      <span
                        aria-hidden="true"
                        className={`status-dot ${data.user.emailVerified ? "bg-[var(--success)]" : "bg-[var(--warning)]"}`}
                      />
                      {data.user.emailVerified ? "Verified" : "Verification pending"}
                    </p>
                  )}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  type="button"
                  className="shrink-0 whitespace-nowrap"
                  aria-expanded={changingEmail}
                  onClick={() => {
                    setChangingEmail(!changingEmail);
                    setNewEmail("");
                    setStatus(null);
                  }}
                >
                  {changingEmail ? "Cancel" : "Change email"}
                </Button>
              </div>
            </div>
            {changingEmail && (
              <div className="max-w-md pt-1">
                <p className="meta">
                  Confirm the change in your current inbox, then verify your new address.
                </p>
                <form
                  onSubmit={handleEmailChange}
                  className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end"
                >
                  <div className="flex-1 space-y-1.5">
                    <Label htmlFor="profile-new-email">New email address</Label>
                    <Input
                      id="profile-new-email"
                      type="email"
                      autoComplete="email"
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
              </div>
            )}
          </section>

          <section className="min-w-0">
            <div className="row-head">
              <div>
                <h2 className="text-lg font-semibold text-[var(--text)]">Data export</h2>
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                  Download your identity profile, registered passkey metadata, connected
                  applications, and security activity as JSON. Secrets and credentials are never
                  included.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={handleExport}
              >
                Export account data
              </Button>
            </div>
          </section>

          <section className="min-w-0">
            <div className="row-head">
              <div>
                <h2 className="text-lg font-semibold text-[var(--destructive)]">Delete account</h2>
                <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                  Permanently deletes your Auth identity, passkeys, MFA configuration, sessions, and
                  OAuth grants. Data stored independently by relying applications is not
                  automatically deleted.
                </p>
              </div>
              <Button
                type="button"
                variant="destructive-outline"
                size="sm"
                disabled={!data || busy}
                onClick={() => {
                  setStatus(null);
                  setDeleteModalOpen(true);
                }}
              >
                Delete account
              </Button>
            </div>
          </section>

          <Modal
            open={deleteModalOpen}
            onClose={() => {
              if (busy) return;
              setDeletePassword("");
              setDeleteConfirm("");
              setDeleteModalOpen(false);
            }}
            title="Delete Auth account"
            description="You’ll lose your Auth identity, credentials and sessions. This can’t be undone."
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
              {data?.methods.hasPassword && (
                <div className="space-y-1.5">
                  <Label htmlFor="delete-confirm-password">Current password</Label>
                  <PasswordInput
                    required
                    id="delete-confirm-password"
                    autoComplete="current-password"
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                  />
                </div>
              )}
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
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={
                    busy ||
                    !data ||
                    deleteConfirm !== user.email ||
                    (data.methods.hasPassword && !deletePassword)
                  }
                >
                  Confirm deletion
                </Button>
              </div>
            </form>
          </Modal>
        </div>
      </Skeleton>
    </div>
  );
}
