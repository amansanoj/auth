import { ShieldCheck } from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button, Input, Label } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { useSignInContinuation } from "./useSignInContinuation";

export function TwoFactorPage() {
  const { finish, confirming, sessionError } = useSignInContinuation();
  const [mode, setMode] = useState<"totp" | "recovery">("totp");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (loading || confirming) return;
    setError(null);
    setLoading(true);
    try {
      const cleaned = code.trim();
      const res =
        mode === "totp"
          ? await authClient.twoFactor.verifyTotp({ code: cleaned }, { disableSignal: true })
          : await authClient.twoFactor.verifyBackupCode({ code: cleaned }, { disableSignal: true });

      if (res.error) {
        setError(
          res.error.status === 429
            ? "Too many attempts. Wait before trying again."
            : "We couldn’t verify this code. Check the code or restart sign-in if your challenge expired.",
        );
        return;
      }
      await finish("mfa");
    } catch {
      setError("Verification failed. Check your code and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Two-factor verification"
      subtitle={
        mode === "totp"
          ? "Enter the 6-digit code from your authenticator app."
          : "Enter one of your single-use recovery codes."
      }
    >
      <div className="space-y-4">
        {(error || sessionError) && <Alert variant="destructive">{error ?? sessionError}</Alert>}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="mfa-code">
              {mode === "totp" ? "Authenticator code" : "Recovery code"}
            </Label>
            <Input
              id="mfa-code"
              type="text"
              inputMode={mode === "totp" ? "numeric" : "text"}
              autoComplete="one-time-code"
              pattern={mode === "totp" ? "[0-9]{6}" : undefined}
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              autoCapitalize="none"
              autoCorrect="off"
              disabled={loading || confirming}
              className="font-mono tracking-wider"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            disabled={loading || confirming}
          >
            <ShieldCheck size={16} aria-hidden="true" />
            <span>{loading || confirming ? "Verifying…" : "Verify"}</span>
          </Button>
        </form>

        <div className="text-center">
          <button
            type="button"
            disabled={loading || confirming}
            onClick={() => {
              setMode(mode === "totp" ? "recovery" : "totp");
              setCode("");
              setError(null);
            }}
            className="form-link"
          >
            {mode === "totp" ? "Use a recovery code instead" : "Use authenticator app instead"}
          </button>
          <Link to="/sign-in" replace className="form-link block mt-3">
            Back to sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
