import { EnvelopeSimple } from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button, Input, Label } from "../../components/ui";
import { authClient } from "../../lib/auth-client";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await authClient.requestPasswordReset({
        email: email.trim(),
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (res.error) {
        setError(res.error.message ?? "Unable to request password reset.");
        return;
      }
      setSent(true);
    } catch {
      setError("Unable to request password reset.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset password" subtitle="Request a single-use password reset link.">
      <div className="space-y-4">
        {error && <Alert variant="destructive">{error}</Alert>}
        {sent ? (
          <Alert variant="success">
            If an account exists for that email address, a password reset link has been sent.
          </Alert>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">Email</Label>
              <Input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <Button type="submit" variant="primary" className="w-full" disabled={loading}>
              <EnvelopeSimple size={16} aria-hidden="true" />
              <span>{loading ? "Sending..." : "Send reset link"}</span>
            </Button>
          </form>
        )}
        <div className="border-t border-[var(--border)] pt-4 text-center text-xs">
          <Link to="/sign-in" className="font-medium text-[var(--primary)] hover:underline">
            Back to sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
