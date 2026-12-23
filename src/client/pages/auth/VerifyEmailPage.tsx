import { EnvelopeSimple } from "@phosphor-icons/react";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button, Input, Label } from "../../components/ui";
import { authClient } from "../../lib/auth-client";

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const invalid = searchParams.has("error");
  const [status, setStatus] = useState<"idle" | "verifying" | "verified" | "error">(
    invalid ? "error" : token ? "verifying" : "idle",
  );
  const [message, setMessage] = useState<string | null>(
    invalid ? "This verification link is invalid or expired. Request a new one below." : null,
  );
  const [email, setEmail] = useState("");
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token || invalid) return;
    authClient
      .verifyEmail({ query: { token } })
      .then((res) => {
        if (res.error) {
          setStatus("error");
          setMessage(res.error.message ?? "Verification link is invalid or expired.");
        } else {
          setStatus("verified");
          setMessage("Your email address has been verified.");
        }
      })
      .catch(() => {
        setStatus("error");
        setMessage("Unable to verify email address.");
      });
  }, [token, invalid]);

  const handleResend = async (e: FormEvent) => {
    e.preventDefault();
    if (resending) return;
    setResending(true);
    setMessage(null);
    try {
      const res = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: `${window.location.origin}/verify-email?continue=1`,
      });
      if (res.error) {
        setStatus("error");
        setMessage(res.error.message ?? "Could not send verification email.");
      } else {
        setStatus("idle");
        setMessage("If an unverified account matches that email, a new link has been sent.");
      }
    } catch {
      setStatus("error");
      setMessage("Unable to send a link. Check your connection and try again.");
    } finally {
      setResending(false);
    }
  };

  if (!token && !invalid && searchParams.has("continue")) {
    return (
      <AuthShell title="Continue to Auth" subtitle="Sign in to access your account.">
        <Link to="/sign-in" className="underline">
          Continue to sign in
        </Link>
      </AuthShell>
    );
  }
  return (
    <AuthShell title="Email verification" subtitle="Confirm ownership of your email address.">
      <div className="space-y-4">
        {status === "verifying" && <Alert variant="info">Verifying your email address...</Alert>}
        {status === "verified" && <Alert variant="success">{message}</Alert>}
        {status === "error" && <Alert variant="destructive">{message}</Alert>}
        {status === "idle" && message && <Alert variant="info">{message}</Alert>}

        {status === "verified" ? (
          <Link
            to="/sign-in"
            className="inline-flex min-h-11 w-full items-center justify-center rounded-[var(--radius)] bg-[var(--primary)] text-sm font-medium text-[var(--primary-foreground)] hover:opacity-90"
          >
            Continue to sign in
          </Link>
        ) : (
          status !== "verifying" && (
            <form onSubmit={handleResend} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="verify-email">Resend verification link</Label>
                <Input
                  id="verify-email"
                  type="email"
                  name="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <Button type="submit" variant="outline" className="w-full" disabled={resending}>
                <EnvelopeSimple size={16} aria-hidden="true" />
                <span>{resending ? "Sending..." : "Send verification email"}</span>
              </Button>
              <Link to="/sign-in" className="block text-center text-sm underline">
                Back to sign in
              </Link>
            </form>
          )
        )}
      </div>
    </AuthShell>
  );
}
