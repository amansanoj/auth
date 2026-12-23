import { Fingerprint, SignIn } from "@phosphor-icons/react";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button, Input, Label } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { sanitizeInternalRedirect } from "../../lib/redirect";

export function SignInPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [policy, setPolicy] = useState<string>("owner_only");

  // Preserve OAuth authorize continuation if present
  const oauthQuery = searchParams.get("oauth_query");
  const redirectTarget = sanitizeInternalRedirect(searchParams.get("redirect"), "/");

  useEffect(() => {
    fetch("/api/policy")
      .then((r) => r.json() as Promise<{ registrationPolicy?: string }>)
      .then((d) => {
        if (d.registrationPolicy) setPolicy(d.registrationPolicy);
      })
      .catch(() => {});
  }, []);

  // Conditional mediation (passkey autofill) when supported by browser
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.PublicKeyCredential &&
      typeof PublicKeyCredential.isConditionalMediationAvailable === "function"
    ) {
      PublicKeyCredential.isConditionalMediationAvailable()
        .then((available) => {
          if (available) {
            void authClient.signIn.passkey({ autoFill: true });
          }
        })
        .catch(() => {});
    }
  }, []);

  const finishSignIn = () => {
    if (oauthQuery) {
      window.location.href = `/api/auth/oauth2/authorize?${oauthQuery}`;
      return;
    }
    navigate(redirectTarget);
  };

  const handlePasskeySignIn = async () => {
    setError(null);
    setPasskeyLoading(true);
    try {
      const res = await authClient.signIn.passkey();
      if (res?.error) {
        setError(res.error.message ?? "Passkey authentication failed.");
        return;
      }
      finishSignIn();
    } catch {
      setError("Passkey authentication was cancelled or failed.");
    } finally {
      setPasskeyLoading(false);
    }
  };

  const handlePasswordSignIn = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authClient.signIn.email({
        email: email.trim(),
        password,
      });
      if (res.error) {
        setError(res.error.message ?? "Invalid email or password.");
        return;
      }
      const data = res.data as { twoFactorRedirect?: boolean } | null;
      if (data?.twoFactorRedirect) {
        const nextQuery = new URLSearchParams();
        if (oauthQuery) nextQuery.set("oauth_query", oauthQuery);
        if (redirectTarget !== "/") nextQuery.set("redirect", redirectTarget);
        const suffix = nextQuery.toString();
        navigate(suffix ? `/two-factor?${suffix}` : "/two-factor");
        return;
      }
      finishSignIn();
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Sign in" subtitle="Authenticate with your passkey or email credentials.">
      <div className="space-y-5">
        {error && <Alert variant="destructive">{error}</Alert>}

        <Button
          type="button"
          variant="primary"
          className="w-full"
          onClick={handlePasskeySignIn}
          disabled={passkeyLoading || loading}
        >
          <Fingerprint size={18} aria-hidden="true" />
          <span>{passkeyLoading ? "Waiting for passkey..." : "Sign in with passkey"}</span>
        </Button>

        <div className="border-t border-[var(--border)] pt-5">
          <form onSubmit={handlePasswordSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="signin-email">Email</Label>
              <Input
                id="signin-email"
                type="email"
                name="email"
                autoComplete="username webauthn"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label htmlFor="signin-password">Password</Label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-[var(--primary)] hover:underline"
                >
                  Forgot password
                </Link>
              </div>
              <Input
                id="signin-password"
                type="password"
                name="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
              />
            </div>

            <Button
              type="submit"
              variant="outline"
              className="w-full"
              disabled={loading || passkeyLoading}
            >
              <SignIn size={16} aria-hidden="true" />
              <span>{loading ? "Signing in..." : "Sign in with password"}</span>
            </Button>
          </form>
        </div>

        <div className="border-t border-[var(--border)] pt-4 text-center text-xs text-[var(--muted-foreground)]">
          {policy === "owner_only" ? (
            <span>
              Registration is restricted.{" "}
              <Link to="/register" className="font-medium text-[var(--primary)] hover:underline">
                Owner bootstrap
              </Link>
            </span>
          ) : (
            <span>
              Need an account?{" "}
              <Link to="/register" className="font-medium text-[var(--primary)] hover:underline">
                Register
              </Link>
            </span>
          )}
        </div>
      </div>
    </AuthShell>
  );
}
