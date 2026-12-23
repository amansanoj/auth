import { Fingerprint, SignIn } from "@phosphor-icons/react";
import { WebAuthnAbortService } from "@simplewebauthn/browser";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button, Input, Label } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { PasswordInput } from "./PasswordInput";
import { useSignInContinuation } from "./useSignInContinuation";

export function SignInPage() {
  const { search, state } = useLocation();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);
  const [policy, setPolicy] = useState<string>("owner_only");
  const [ownerBootstrapAvailable, setOwnerBootstrapAvailable] = useState(false);
  const [ownerVerificationPending, setOwnerVerificationPending] = useState(false);

  const { finish, confirming, sessionError } = useSignInContinuation();
  const submitting = useRef(false);
  const busy = loading || passkeyLoading || confirming;
  const message = error ?? sessionError;

  useEffect(() => {
    fetch("/api/policy")
      .then(
        (r) =>
          r.json() as Promise<{
            registrationPolicy?: string;
            ownerBootstrapAvailable?: boolean;
            ownerVerificationPending?: boolean;
          }>,
      )
      .then((d) => {
        if (d.registrationPolicy) setPolicy(d.registrationPolicy);
        setOwnerBootstrapAvailable(Boolean(d.ownerBootstrapAvailable));
        setOwnerVerificationPending(Boolean(d.ownerVerificationPending));
      })
      .catch(() => {});
  }, []);

  // Start mediation only when the user enters the autofill field. Explicit
  // sign-in owns the ceremony once selected, even if options were still loading.
  const conditional = useRef<AbortController | null>(null);
  const cancelConditional = () => {
    if (!conditional.current) return;
    conditional.current.abort();
    conditional.current = null;
    WebAuthnAbortService.cancelCeremony();
  };
  useEffect(
    () => () => {
      if (conditional.current) {
        conditional.current.abort();
        WebAuthnAbortService.cancelCeremony();
      }
    },
    [],
  );
  const onEmailFocus = async () => {
    if (conditional.current || submitting.current || !window.PublicKeyCredential) return;
    const controller = new AbortController();
    conditional.current = controller;
    let verifying = false;
    try {
      if (
        !(await PublicKeyCredential.isConditionalMediationAvailable?.()) ||
        controller.signal.aborted
      )
        return;
      const result = await authClient.signIn.passkey({
        autoFill: true,
        fetchOptions: {
          signal: controller.signal,
          onRequest: () => {
            if (!controller.signal.aborted) {
              verifying = true;
              submitting.current = true;
              setPasskeyLoading(true);
            }
          },
        },
      });
      if (!controller.signal.aborted && result.data) await finish("passkey");
    } catch {
      // Autofill is optional. Keep both explicit methods available.
    } finally {
      if (conditional.current === controller) conditional.current = null;
      if (verifying) {
        submitting.current = false;
        setPasskeyLoading(false);
      }
    }
  };

  const handlePasskeySignIn = async () => {
    if (submitting.current || confirming) return;
    cancelConditional();
    submitting.current = true;
    setError(null);
    setNeedsVerification(false);
    setPasskeyLoading(true);
    try {
      const res = await authClient.signIn.passkey();
      if (res?.error) {
        setError(res.error.message ?? "Passkey authentication failed.");
        return;
      }
      await finish("passkey");
    } catch {
      setError("Passkey authentication was cancelled or failed.");
    } finally {
      submitting.current = false;
      setPasskeyLoading(false);
    }
  };

  const handlePasswordSignIn = async (e: FormEvent) => {
    e.preventDefault();
    if (submitting.current || confirming) return;
    cancelConditional();
    submitting.current = true;
    setError(null);
    setNeedsVerification(false);
    setLoading(true);
    try {
      const res = await authClient.signIn.email(
        {
          email: email.trim(),
          password,
        },
        { disableSignal: true },
      );
      if (res.error) {
        setNeedsVerification(res.error.code === "EMAIL_NOT_VERIFIED");
        setError(res.error.message ?? "Invalid email or password.");
        return;
      }
      const data = res.data as { twoFactorRedirect?: boolean } | null;
      if (data?.twoFactorRedirect) {
        navigate(`/two-factor${search}`, { replace: true });
        return;
      }
      await finish("password");
    } catch {
      setError("Unable to sign in right now. Please try again.");
    } finally {
      submitting.current = false;
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Sign in">
      <div className="space-y-5">
        {state?.expired && !message && <Alert>Your session ended. Sign in to continue.</Alert>}
        {message && (
          <div id="signin-error">
            <Alert variant="destructive">
              <span>{message}</span>
              {needsVerification && (
                <>
                  {" "}
                  <Link to="/verify-email" className="font-medium underline">
                    Resend verification email
                  </Link>
                </>
              )}
            </Alert>
          </div>
        )}

        <Button
          type="button"
          variant="primary"
          className="w-full"
          onClick={handlePasskeySignIn}
          disabled={busy}
        >
          <Fingerprint size={18} aria-hidden="true" />
          <span>{passkeyLoading ? "Waiting for passkey…" : "Sign in with passkey"}</span>
        </Button>

        <div className="border-t border-[var(--border)] pt-5">
          <form onSubmit={handlePasswordSignIn} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="signin-email">Email</Label>
              <Input
                id="signin-email"
                onFocus={onEmailFocus}
                type="email"
                name="email"
                autoComplete="username webauthn"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "signin-error" : undefined}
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
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                id="signin-password"
                name="password"
                autoComplete="current-password"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? "signin-error" : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            <Button type="submit" variant="outline" className="w-full" disabled={busy}>
              <SignIn size={16} aria-hidden="true" />
              <span>{loading ? "Signing in…" : "Sign in with password"}</span>
            </Button>
          </form>
        </div>

        {confirming && <output className="text-sm">Confirming your session…</output>}
        {(policy === "public" || ownerBootstrapAvailable || ownerVerificationPending) && (
          <div className="border-t border-[var(--border)] pt-4 text-center text-sm">
            <Link
              to={ownerVerificationPending ? "/verify-email" : "/register"}
              className="font-medium text-[var(--primary)] hover:underline"
            >
              {ownerVerificationPending ? "Resend verification email" : "Create account"}
            </Link>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
