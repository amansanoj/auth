import { ShieldCheck } from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button, Input, Label } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { sanitizeInternalRedirect } from "../../lib/redirect";

export function TwoFactorPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const hasOAuthContext = searchParams.has("client_id") && searchParams.has("sig");
  const oauthQuery = searchParams.get("oauth_query");
  const redirectTarget = sanitizeInternalRedirect(searchParams.get("redirect"), "/");

  const [mode, setMode] = useState<"totp" | "recovery">("totp");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = () => {
    if (hasOAuthContext) {
      window.location.href = `/api/auth/oauth2/authorize${window.location.search}`;
      return;
    }
    if (oauthQuery) {
      window.location.href = `/api/auth/oauth2/authorize?${oauthQuery}`;
      return;
    }
    navigate(redirectTarget);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const cleaned = code.trim();
      const res =
        mode === "totp"
          ? await authClient.twoFactor.verifyTotp({ code: cleaned })
          : await authClient.twoFactor.verifyBackupCode({ code: cleaned });

      if (res.error) {
        setError(res.error.message ?? "Invalid verification code.");
        return;
      }
      finish();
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
        {error && <Alert variant="destructive">{error}</Alert>}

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
              required
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder={mode === "totp" ? "000000" : "xxxx-xxxx"}
              className="font-mono tracking-wider"
            />
          </div>

          <Button type="submit" variant="primary" className="w-full" disabled={loading}>
            <ShieldCheck size={16} aria-hidden="true" />
            <span>{loading ? "Verifying..." : "Verify"}</span>
          </Button>
        </form>

        <div className="border-t border-[var(--border)] pt-4 text-center">
          <button
            type="button"
            onClick={() => {
              setMode(mode === "totp" ? "recovery" : "totp");
              setCode("");
              setError(null);
            }}
            className="text-xs font-medium text-[var(--primary)] hover:underline"
          >
            {mode === "totp" ? "Use a recovery code instead" : "Use authenticator app instead"}
          </button>
        </div>
      </div>
    </AuthShell>
  );
}
