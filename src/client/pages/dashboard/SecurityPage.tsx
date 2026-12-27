import { Plus } from "@phosphor-icons/react";
import { Skeleton } from "boneyard-js/react";
import QRCode from "qrcode";
import { type FormEvent, useCallback, useEffect, useState } from "react";
import { PageHeader, Timestamp } from "../../components/Account";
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
import { PasswordInput } from "../auth/PasswordInput";

interface PasskeyItem {
  id: string;
  name: string | null;
  deviceType: string;
  backedUp: boolean;
  createdAt: string | null;
}

export function SecurityPage() {
  const [panel, setPanel] = useState<"password" | "passkey" | "setup" | "disable" | null>(null);
  const closePanel = () => {
    if (busy) return;
    setPanel(null);
    setTotpPassword("");
    setDisableMfaPassword("");
    setCurrentPassword("");
    setNewPassword("");
    setNewPasskeyName("");
    setStatus(null);
  };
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
      setPanel(null);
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
      setPanel(null);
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
      setPanel(null);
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
      setPanel(null);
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

  if (!ready && status) return <Alert variant={status.type}>{status.text}</Alert>;
  return (
    <div className="space-y-8">
      <PageHeader
        title="Security"
        description="Choose how you sign in and how to recover access."
      />
      <Skeleton name="account-security" loading={!ready}>
        {ready && (
          <div className="space-y-8">
            {status && !panel && !renameTarget && !regenModalOpen && (
              <Alert variant={status.type}>{status.text}</Alert>
            )}
            {/* Passkeys */}
            <section className="min-w-0 space-y-4">
              <div className="row-head">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text)]">Passkeys</h2>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                    Use your fingerprint, face, device PIN or security key to sign in.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setStatus(null);
                    setPanel("passkey");
                  }}
                >
                  <Plus size={16} aria-hidden="true" />
                  Add passkey
                </Button>
              </div>
              {!hasPassword && passkeys.length === 1 && (
                <p className="meta">
                  Add another passkey before removing your only sign-in method.
                </p>
              )}
              <Modal
                open={panel === "passkey"}
                onClose={closePanel}
                title="Add a passkey"
                description="Name the device or security key so you can recognize it later. Your device will ask you to verify your identity."
              >
                {status && <Alert variant={status.type}>{status.text}</Alert>}
                <form onSubmit={handleAddPasskey} className="space-y-4">
                  <Label htmlFor="passkey-name">Passkey name</Label>
                  <Input
                    id="passkey-name"
                    value={newPasskeyName}
                    maxLength={64}
                    required
                    onChange={(e) => setNewPasskeyName(e.target.value)}
                    placeholder="Personal laptop"
                  />
                  <Button type="submit" disabled={busy || !newPasskeyName.trim()}>
                    {busy ? "Waiting for device…" : "Create passkey"}
                  </Button>
                </form>
              </Modal>
              {passkeys.length > 0 ? (
                <ul className="panel">
                  {passkeys.map((pk) => (
                    <li key={pk.id} className="panel-row flex-wrap">
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--text)]">
                          {pk.name ?? "Unnamed passkey"}
                        </p>
                        <p className="meta mt-0.5">
                          {pk.backedUp ? "Backed up" : "Device-bound"}
                          {pk.createdAt && (
                            <>
                              , added <Timestamp value={pk.createdAt} short />
                            </>
                          )}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setStatus(null);
                            setRenameTarget(pk);
                            setRenameValue(pk.name ?? "");
                          }}
                        >
                          Rename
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
                          Remove
                        </ConfirmButton>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="meta">No passkeys registered.</p>
              )}
            </section>

            {/* Two-Factor MFA */}
            <section id="two-factor" className="min-w-0 scroll-mt-20 space-y-4">
              <div className="row-head">
                <div>
                  <div className="flex items-center gap-2.5">
                    <h2 className="text-lg font-semibold text-[var(--text)]">Authenticator app</h2>
                    <Badge variant={twoFactorEnabled ? "success" : "neutral"}>
                      {twoFactorEnabled ? "Enabled" : "Not set up"}
                    </Badge>
                  </div>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                    After entering your password, enter a six-digit code from your authenticator app
                    or a single-use recovery code.
                  </p>
                </div>
                {!twoFactorEnabled && !totpSetup && hasPassword && (
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() => {
                      setPanel("setup");
                      setStatus(null);
                    }}
                  >
                    Set up authenticator
                  </Button>
                )}
              </div>
              {!hasPassword && !twoFactorEnabled && (
                <p className="meta">You need a password to set up an authenticator app.</p>
              )}
              {panel === "setup" && !totpSetup && (
                <Modal
                  title="Set up an authenticator"
                  description="Confirm your current password, then scan a QR code in your authenticator app."
                  open
                  onClose={closePanel}
                >
                  {status && <Alert variant={status.type}>{status.text}</Alert>}
                  <form
                    onSubmit={handleStartTotp}
                    className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
                  >
                    <div className="flex-1 space-y-1.5">
                      <Label htmlFor="totp-enable-pw">Current password</Label>
                      <PasswordInput
                        id="totp-enable-pw"
                        autoComplete="current-password"
                        required
                        value={totpPassword}
                        onChange={(e) => setTotpPassword(e.target.value)}
                      />
                    </div>
                    <Button type="submit" disabled={busy}>
                      Continue
                    </Button>
                  </form>
                </Modal>
              )}

              {totpSetup && (
                <div className="mt-4 space-y-4 rounded-lg border border-fd-border bg-fd-background p-4">
                  <p className="text-sm text-[var(--text)]">
                    Scan the QR code with your authenticator app, or enter the setup key. Then enter
                    the six-digit code below.
                  </p>
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <img
                      src={totpSetup.qrImage}
                      width="180"
                      height="180"
                      alt="Authenticator setup code. The same key is available as text."
                    />
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[var(--muted-foreground)]">
                        Setup key
                      </p>
                      <p className="break-all font-mono text-xs text-[var(--text)]">
                        {totpSetup.secret}
                      </p>
                      <CopyButton value={totpSetup.secret} label="Copy setup key" />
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
                <div className="mt-4 space-y-3 rounded-lg border border-[var(--brand-gold-border)] bg-fd-background p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-[var(--text)]">
                      Single-use recovery codes
                    </p>
                    <CopyButton value={recoveryCodes.join("\n")} label="Copy all" />
                  </div>
                  <p className="text-xs text-[var(--muted-foreground)]">
                    Save these codes in a password manager. Each works once and will not be shown
                    again.
                  </p>
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs sm:grid-cols-3">
                    {recoveryCodes.map((c) => (
                      <div
                        key={c}
                        className="rounded-md border border-fd-border bg-fd-secondary px-2.5 py-1.5 text-center text-fd-foreground"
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
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setStatus(null);
                      setRegenModalOpen(true);
                    }}
                  >
                    Regenerate recovery codes
                  </Button>
                  <Button
                    type="button"
                    variant="destructive-outline"
                    size="sm"
                    onClick={() => {
                      setPanel("disable");
                      setStatus(null);
                    }}
                  >
                    Disable authenticator
                  </Button>
                  <Modal
                    open={panel === "disable"}
                    onClose={closePanel}
                    title="Disable authenticator?"
                    description="Password sign-ins will no longer require a second code. Your current recovery codes will stop working."
                  >
                    {status && <Alert variant={status.type}>{status.text}</Alert>}
                    <form
                      onSubmit={handleDisableMfa}
                      className="flex flex-col gap-3 border-t border-fd-border pt-4 sm:flex-row sm:items-end"
                    >
                      <div className="flex-1 space-y-1.5">
                        <Label htmlFor="mfa-disable-pw">Current password</Label>
                        <PasswordInput
                          id="mfa-disable-pw"
                          autoComplete="current-password"
                          required
                          value={disableMfaPassword}
                          onChange={(e) => setDisableMfaPassword(e.target.value)}
                        />
                      </div>
                      <Button type="submit" variant="destructive" size="sm" disabled={busy}>
                        Disable authenticator
                      </Button>
                    </form>
                  </Modal>
                </div>
              )}
            </section>

            {/* Password */}
            <section className="min-w-0">
              <div className="row-head">
                <div>
                  <h2 className="text-lg font-semibold text-[var(--text)]">Password</h2>
                  <p className="mt-1 text-sm text-[var(--muted-foreground)]">
                    {hasPassword
                      ? "Changing your password signs you out of other Auth sessions."
                      : "This account has no password configured."}
                  </p>
                </div>
                {hasPassword && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setPanel("password");
                      setStatus(null);
                    }}
                  >
                    Change password
                  </Button>
                )}
              </div>
              <Modal
                open={panel === "password"}
                title="Change password"
                description="Use a unique password with at least 12 characters."
                onClose={closePanel}
              >
                {status && <Alert variant={status.type}>{status.text}</Alert>}
                <form onSubmit={handlePasswordChange} className="mt-4 space-y-4">
                  <div className="grid gap-4 ">
                    <div className="space-y-1.5">
                      <Label htmlFor="pw-current">Current password</Label>
                      <PasswordInput
                        id="pw-current"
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
                      <PasswordInput
                        id="pw-new"
                        autoComplete="new-password"
                        required
                        minLength={12}
                        maxLength={128}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                    </div>
                  </div>
                  <Button type="submit" disabled={busy}>
                    Update password
                  </Button>
                </form>
              </Modal>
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
                {status?.type === "destructive" && (
                  <Alert variant="destructive">{status.text}</Alert>
                )}
                <div className="space-y-1.5">
                  <Label htmlFor="regen-codes-password">Current password</Label>
                  <PasswordInput
                    id="regen-codes-password"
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
                {status?.type === "destructive" && (
                  <Alert variant="destructive">{status.text}</Alert>
                )}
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
        )}
      </Skeleton>
    </div>
  );
}
