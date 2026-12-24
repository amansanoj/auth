import { UserPlus } from "@phosphor-icons/react";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button, Input, Label } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { PasswordInput } from "./PasswordInput";

export function RegisterPage() {
  const [searchParams] = useSearchParams();
  const inviteToken = searchParams.get("invite") ?? "";
  const prefillEmail = searchParams.get("email") ?? "";

  const [name, setName] = useState("");
  const [email, setEmail] = useState(prefillEmail);
  const [password, setPassword] = useState("");
  const [policy, setPolicy] = useState<string | null>(null);
  const [ownerAvailable, setOwnerAvailable] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    fetch("/api/policy")
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json() as Promise<{
          registrationPolicy: string;
          ownerBootstrapAvailable: boolean;
        }>;
      })
      .then((d) => {
        setOwnerAvailable(d.ownerBootstrapAvailable);
        setPolicy(d.registrationPolicy);
      })
      .catch(() => setPolicy("unavailable"));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 12) {
      setError("Password must be at least 12 characters long.");
      return;
    }
    setLoading(true);
    try {
      const res = await authClient.signUp.email(
        {
          name: name.trim(),
          email: email.trim(),
          password,
          callbackURL: `${window.location.origin}/verify-email?continue=1`,
        },
        inviteToken
          ? {
              headers: {
                "x-invite-token": inviteToken,
              },
            }
          : undefined,
      );
      if (res.error) {
        setError(res.error.message ?? "Registration could not be completed.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Unable to complete registration.");
    } finally {
      setLoading(false);
    }
  };

  if (!policy)
    return (
      <AuthShell title="Create account">
        <output>Checking registration…</output>
      </AuthShell>
    );
  if (
    policy === "unavailable" ||
    (policy === "owner_only" && !ownerAvailable) ||
    (policy === "invite_only" && !inviteToken)
  ) {
    return (
      <AuthShell
        title={policy === "invite_only" ? "Invitation required" : "Registration unavailable"}
        subtitle={
          policy === "unavailable"
            ? "We couldn’t check registration. Please try again later."
            : policy === "invite_only"
              ? "Open the link in your invitation to create an account."
              : "Registration is closed. If you already have an account, you can still sign in."
        }
      >
        <Link to="/sign-in" className="action-link">
          Back to sign in
        </Link>
      </AuthShell>
    );
  }
  if (submitted) {
    return (
      <AuthShell title="Verify your email" subtitle="Confirm your email before signing in.">
        <div className="space-y-4">
          <Alert variant="success">Check your inbox and spam folder for a verification link.</Alert>
          <Link to="/sign-in" className="action-link">
            Return to sign in
          </Link>
          <Link to="/verify-email" className="form-link block text-center">
            Resend verification email
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create account"
      subtitle={
        policy === "owner_only"
          ? "Use the email address set for this account."
          : policy === "invite_only"
            ? "Use the email address on your invitation."
            : "Use an email address you can verify."
      }
    >
      <div className="space-y-4">
        {error && <Alert variant="destructive">{error}</Alert>}
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="reg-name">Name</Label>
            <Input
              id="reg-name"
              type="text"
              name="name"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-email">Email</Label>
            <Input
              id="reg-email"
              type="email"
              name="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reg-password" hint="12–128 characters">
              Password
            </Label>
            <PasswordInput
              id="reg-password"
              name="password"
              autoComplete="new-password"
              required
              minLength={12}
              maxLength={128}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Use a long passphrase"
            />
          </div>

          <Button type="submit" variant="primary" className="w-full" disabled={loading}>
            <UserPlus size={16} aria-hidden="true" />
            <span>{loading ? "Creating account…" : "Create account"}</span>
          </Button>
        </form>

        <div className="text-center text-sm text-[var(--muted-foreground)]">
          Already have an account?{" "}
          <Link to="/sign-in" className="form-link">
            Sign in
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
