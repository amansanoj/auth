import { Fingerprint, Key, PencilSimple, Plus, ShieldCheck, Trash } from "@phosphor-icons/react";
import QRCode from "qrcode";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  Alert,
  Badge,
  Button,
  ConfirmButton,
  CopyButton,
  Input,
  Label,
  Modal,
} from "../../components/ui";
import { authClient } from "../../lib/auth-client";

interface PasskeyItem {
  id: string;
  name: string | null;
  deviceType: string;
  backedUp: boolean;
  createdAt: string | null;
}

export function SecurityPage() {
  const [ready, setReady] = useState(false);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [hasPassword, setHasPassword] = useState(true);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);

  const [newPasskeyName, setNewPasskeyName] = useState("");
  const [renameTarget, setRenameTarget] = useState<PasskeyItem | null>(null);
  const [renameValue, setRenameValue] = useState("");

  // Password change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // TOTP enrollment
  const [totpPassword, setTotpPassword] = useState("");
  const [totpSetup, setTotpSetup] = useState<{
    qrImage: string;
    secret: string;
    backupCodes: string[];
  } | null>(null);
  const [totpVerifyCode, setTotpVerifyCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [regenModalOpen, setRegenModalOpen] = useState(false);
  const [regenPassword, setRegenPassword] = useState("");
  const [disableMfaPassword, setDisableMfaPassword] = useState("");

  const [status, setStatus] = useState<{ type: "success" | "destructive"; text: string } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch("/api/account/overview");
      if (!res.ok) throw new Error();
      const data = (await res.json()) as {
        methods: {
          hasPassword: boolean;
          passkeys: PasskeyItem[];
          twoFactorEnabled: boolean;
        };
      };
      setHasPassword(data.methods.hasPassword);
      setPasskeys(data.methods.passkeys);
      setTwoFactorEnabled(data.methods.twoFactorEnabled);
      setReady(true);
    } catch {
      setStatus({
        type: "destructive",
        text: "Unable to load security settings. Refresh to try again.",
      });
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  useEffect(() => {
    if (ready && window.location.hash === "#two-factor")
      document.getElementById("two-factor")?.scrollIntoView();
  }, [ready]);

  const handleAddPasskey = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await authClient.passkey.addPasskey({
        name: newPasskeyName.trim() || "Passkey",
      });
      if (res?.error) {
        setStatus({ type: "destructive", text: res.error.message ?? "Failed to add passkey." });
        return;
      }
      setNewPasskeyName("");
      setStatus({ type: "success", text: "Passkey registered." });
      await loadState();
    } catch {
      setStatus({ type: "destructive", text: "Passkey registration was cancelled or failed." });
    } finally {
      setBusy(false);
    }
  };

  const handleRenamePasskey = async (e: FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/account/passkeys/${renameTarget.id}/rename`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: renameValue }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setStatus({ type: "destructive", text: json.error ?? "Failed to rename passkey." });
      } else {
        setStatus({ type: "success", text: "Passkey renamed." });
        setRenameTarget(null);
        await loadState();
      }
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Check your connection and refresh before trying again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemovePasskey = async (id: string) => {
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch(`/api/account/passkeys/${id}`, { method: "DELETE" });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setStatus({ type: "destructive", text: json.error ?? "Could not remove passkey." });
        return;
      }
      setStatus({ type: "success", text: "Passkey removed." });
      await loadState();
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Check your connection and refresh before trying again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await authClient.changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions: true,
      });
      if (res.error) {
        setStatus({ type: "destructive", text: res.error.message ?? "Failed to change password." });
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setStatus({ type: "success", text: "Password updated and other sessions signed out." });
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Check your connection and refresh before trying again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleStartTotp = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await authClient.twoFactor.enable({ password: totpPassword });
      if (res.error || !res.data || !("totpURI" in res.data)) {
        setStatus({
          type: "destructive",
          text: res.error?.message ?? "Failed to start MFA enrollment.",
        });
        return;
      }
      const uri = res.data.totpURI;
      const secretMatch = uri.match(/secret=([A-Z2-7]+)/i);
      const qrImage = await QRCode.toDataURL(uri, { margin: 4, width: 180 });
      setTotpSetup({
        qrImage,
        secret: secretMatch ? secretMatch[1] : "",
        backupCodes: res.data.backupCodes ?? [],
      });
      setTotpPassword("");
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Check your connection and refresh before trying again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyTotp = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await authClient.twoFactor.verifyTotp({ code: totpVerifyCode.trim() });
      if (res.error) {
        setStatus({ type: "destructive", text: res.error.message ?? "Invalid TOTP code." });
        return;
      }
      if (totpSetup?.backupCodes.length) {
        setRecoveryCodes(totpSetup.backupCodes);
      }
      setTotpSetup(null);
      setTotpVerifyCode("");
      setStatus({ type: "success", text: "Two-factor authentication enabled." });
      await loadState();
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Check your connection and refresh before trying again.",
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRegenerateCodes = async (e: FormEvent) => {
    e.preventDefault();
    if (!regenPassword) return;
    setBusy(true);
    setStatus(null);
    try {
      const res = await authClient.twoFactor.generateBackupCodes({ password: regenPassword });
      if (res.error || !res.data) {
        setStatus({
          type: "destructive",
          text: res.error?.message ?? "Unable to regenerate recovery codes.",
        });
        return;
      }
      setRecoveryCodes(res.data.backupCodes);
      setRegenPassword("");
      setRegenModalOpen(false);
      setStatus({
        type: "success",
        text: "New recovery codes generated. Previous codes are now invalid.",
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

  const handleDisableMfa = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await authClient.twoFactor.disable({ password: disableMfaPassword });
      if (res.error) {
        setStatus({ type: "destructive", text: res.error.message ?? "Unable to disable MFA." });
        return;
      }
      setDisableMfaPassword("");
      setRecoveryCodes(null);
      setStatus({ type: "success", text: "Two-factor authentication disabled." });
      await loadState();
    } catch {
      setStatus({
        type: "destructive",
        text: "Could not confirm the change. Check your connection and refresh before trying again.",
      });
    } finally {
      setBusy(false);
    }
  };

  if (!ready)
    return status ? (
      <Alert variant={status.type}>{status.text}</Alert>
    ) : (
      <output>Loading security settings…</output>
    );
  return (
    <div className="space-y-8">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="text-3xl font-bold text-[var(--text)]">Security</h1>
        <p className="mt-1 text-sm text-[var(--muted-foreground)]">
          Manage passkeys, hardware security keys, password, and two-factor authentication.
        </p>
      </div>

      {status && <Alert variant={status.type}>{status.text}</Alert>}

      {/* Passkeys */}
      <section className="min-w-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Fingerprint size={20} className="text-[var(--primary)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[var(--text)]">Passkeys & security keys</h2>
          </div>
          <Badge variant="primary">{passkeys.length} registered</Badge>
        </div>

        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          Use your fingerprint, face, device PIN or security key to sign in. Give each passkey a
          name you recognize.
        </p>
        <form
          onSubmit={handleAddPasskey}
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1 space-y-1.5">
            <Label htmlFor="passkey-name">New passkey label</Label>
            <Input
              id="passkey-name"
              type="text"
              value={newPasskeyName}
              onChange={(e) => setNewPasskeyName(e.target.value)}
              placeholder="MacBook Pro or YubiKey 5C"
            />
          </div>
          <Button type="submit" disabled={busy}>
            <Plus size={16} aria-hidden="true" />
            <span>Add passkey</span>
          </Button>
        </form>

        {passkeys.length > 0 && (
          <ul className="mt-4 divide-y divide-[var(--border)] rounded-[var(--radius)] border border-[var(--border)]">
            {passkeys.map((pk) => (
              <li key={pk.id} className="flex flex-wrap items-center justify-between gap-3 p-3.5">
                <div>
                  <p className="text-sm font-medium text-[var(--text)]">
                    {pk.name ?? "Unnamed passkey"}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                    {pk.backedUp ? "Backed up" : "Not backed up"}
                    {pk.createdAt ? ` · Added ${new Date(pk.createdAt).toLocaleDateString()}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setRenameTarget(pk);
                      setRenameValue(pk.name ?? "");
                    }}
                  >
                    <PencilSimple size={14} aria-hidden="true" />
                    <span>Rename</span>
                  </Button>
                  <ConfirmButton
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={busy || (!hasPassword && passkeys.length <= 1)}
                    action="Remove passkey"
                    description={`You will no longer be able to sign in with ${pk.name || "this passkey"}. This does not remove it from your device.`}
                    onConfirm={() => handleRemovePasskey(pk.id)}
                  >
                    <Trash size={14} aria-hidden="true" />
                    <span>Remove</span>
                  </ConfirmButton>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Two-Factor MFA */}
      <section id="two-factor" className="min-w-0 scroll-mt-20">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck size={20} className="text-[var(--primary)]" aria-hidden="true" />
            <h2 className="text-lg font-semibold text-[var(--text)]">Authenticator app (TOTP)</h2>
          </div>
          <Badge variant={twoFactorEnabled ? "success" : "neutral"}>
            {twoFactorEnabled ? "Enabled" : "Disabled"}
          </Badge>
        </div>

        {!twoFactorEnabled && !totpSetup && (
          <form
            onSubmit={handleStartTotp}
            className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="totp-enable-pw">Confirm password to set up TOTP</Label>
              <Input
                id="totp-enable-pw"
                autoComplete="current-password"
                type="password"
                required
                value={totpPassword}
                onChange={(e) => setTotpPassword(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={busy}>
              Set up authenticator
            </Button>
          </form>
        )}

        {totpSetup && (
          <div className="mt-4 space-y-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--background)] p-4">
            <p className="text-sm text-[var(--text)]">
              Scan this QR code with your authenticator app, or enter the secret manually.
            </p>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <img
                src={totpSetup.qrImage}
                width="180"
                height="180"
                alt="Authenticator setup code. The same key is available as text."
              />
              <div className="space-y-2">
                <p className="text-xs font-medium text-[var(--muted-foreground)]">Manual secret</p>
                <p className="break-all font-mono text-xs text-[var(--text)]">{totpSetup.secret}</p>
                <CopyButton value={totpSetup.secret} label="Copy secret" />
              </div>
            </div>

            <form
              onSubmit={handleVerifyTotp}
              className="flex flex-col gap-3 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="totp-verify-code">Verification code</Label>
                <Input
                  id="totp-verify-code"
                  autoComplete="one-time-code"
                  type="text"
                  inputMode="numeric"
                  required
                  value={totpVerifyCode}
                  onChange={(e) => setTotpVerifyCode(e.target.value)}
                  placeholder="000000"
                  className="font-mono"
                />
              </div>
              <Button type="submit" disabled={busy}>
                Verify and enable
              </Button>
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setTotpSetup(null);
                  setTotpVerifyCode("");
                }}
              >
                Cancel
              </Button>
            </form>
          </div>
        )}

        {recoveryCodes && (
          <div className="mt-4 space-y-3 rounded-[var(--radius)] border border-[var(--secondary)]/50 bg-[var(--background)] p-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-[var(--text)]">Single-use recovery codes</p>
              <CopyButton value={recoveryCodes.join("\n")} label="Copy all" />
            </div>
            <p className="text-xs text-[var(--muted-foreground)]">
              Save these codes in a password manager. Each works once and will not be shown again.
            </p>
            <div className="grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-3">
              {recoveryCodes.map((c) => (
                <div
                  key={c}
                  className="rounded border border-[var(--border)] bg-[var(--muted)] px-2.5 py-1.5 text-center text-[var(--text)]"
                >
                  {c}
                </div>
              ))}
            </div>
            <Button type="button" variant="outline" onClick={() => setRecoveryCodes(null)}>
              I saved my codes
            </Button>
          </div>
        )}

        {twoFactorEnabled && (
          <div className="mt-4 space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRegenModalOpen(true)}
              >
                Regenerate recovery codes
              </Button>
            </div>
            <form
              onSubmit={handleDisableMfa}
              className="flex flex-col gap-3 border-t border-[var(--border)] pt-4 sm:flex-row sm:items-end"
            >
              <div className="flex-1 space-y-1.5">
                <Label htmlFor="mfa-disable-pw">Password to disable MFA</Label>
                <Input
                  id="mfa-disable-pw"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={disableMfaPassword}
                  onChange={(e) => setDisableMfaPassword(e.target.value)}
                />
              </div>
              <Button type="submit" variant="destructive" size="sm" disabled={busy}>
                Disable MFA
              </Button>
            </form>
          </div>
        )}
      </section>

      {/* Password */}
      <section className="min-w-0">
        <div className="flex items-center gap-2">
          <Key size={20} className="text-[var(--primary)]" aria-hidden="true" />
          <h2 className="text-lg font-semibold text-[var(--text)]">Change password</h2>
        </div>
        <form onSubmit={handlePasswordChange} className="mt-4 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pw-current">Current password</Label>
              <Input
                id="pw-current"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw-new" hint="12–128 characters">
                New password
              </Label>
              <Input
                id="pw-new"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
          </div>
          <Button type="submit" variant="outline" disabled={busy}>
            Update password
          </Button>
        </form>
      </section>

      <Modal
        open={regenModalOpen}
        onClose={() => {
          setRegenPassword("");
          setRegenModalOpen(false);
        }}
        title="Regenerate recovery codes"
        description="Generating new recovery codes invalidates all unused previous codes."
      >
        <form onSubmit={handleRegenerateCodes} className="space-y-4">
          {status?.type === "destructive" && <Alert variant="destructive">{status.text}</Alert>}
          <div className="space-y-1.5">
            <Label htmlFor="regen-codes-password">Current password</Label>
            <Input
              id="regen-codes-password"
              type="password"
              autoComplete="current-password"
              required
              value={regenPassword}
              onChange={(e) => setRegenPassword(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setRegenPassword("");
                setRegenModalOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Regenerate codes
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(renameTarget)}
        onClose={() => setRenameTarget(null)}
        title="Rename passkey"
      >
        <form onSubmit={handleRenamePasskey} className="space-y-4">
          {status?.type === "destructive" && <Alert variant="destructive">{status.text}</Alert>}
          <div className="space-y-1.5">
            <Label htmlFor="rename-passkey-input">Label</Label>
            <Input
              id="rename-passkey-input"
              type="text"
              required
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy}>
              Save
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
