import { EnvelopeSimple } from "@phosphor-icons/react";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button, Input, Label } from "../../components/ui";
import { authClient } from "../../lib/auth-client";

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");

  const [status, setStatus] = useState<"idle" | "verifying" | "verified" | "error">(
    token ? "verifying" : "idle",
  );
  const [message, setMessage] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [resending, setResending] = useState(false);

  useEffect(() => {
    if (!token) return;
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
  }, [token]);

  const handleResend = async (e: FormEvent) => {
    e.preventDefault();
    setResending(true);
    setMessage(null);
    try {
      const res = await authClient.sendVerificationEmail({
        email: email.trim(),
        callbackURL: `${window.location.origin}/verify-email`,
      });
      if (res.error) {
        setMessage(res.error.message ?? "Could not send verification email.");
      } else {
        setMessage("If an unverified account matches that email, a new link has been sent.");
      }
    } finally {
      setResending(false);
    }
  };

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
          <form onSubmit={handleResend} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="verify-email">Resend verification link</Label>
              <Input
                id="verify-email"
                type="email"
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
          </form>
        )}
      </div>
    </AuthShell>
  );
}
