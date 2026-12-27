import { Key } from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert, Button, ButtonLink, Label } from "../../components/ui";
import { authClient } from "../../lib/auth-client";
import { PasswordInput } from "./PasswordInput";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";

  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token || searchParams.has("error")) {
    return (
      <AuthShell
        title="Reset link unavailable"
        subtitle="This link is missing, invalid or expired."
      >
        <ButtonLink to="/forgot-password" className="w-full">
          Request a new reset link
        </ButtonLink>
      </AuthShell>
    );
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 12) {
      setError("Password must be at least 12 characters long.");
      return;
    }
    setLoading(true);
    try {
      const res = await authClient.resetPassword({
        newPassword: password,
        token,
      });
      if (res.error) {
        setError(
          res.error.code === "INVALID_TOKEN"
            ? "This reset link is invalid or expired."
            : "We couldn’t change your password. Try again or request a new link.",
        );
        return;
      }
      setDone(true);
    } catch {
      setError("Unable to reset password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={done ? "Password changed" : "Choose a new password"}
      subtitle={
        done
          ? "Sign in again on your devices with your new password."
          : "This will sign you out on all devices. Your two-factor settings won’t change."
      }
    >
      <div className="space-y-4">
        {error && (
          <Alert variant="destructive">
            {error}{" "}
            <Link to="/forgot-password" className="form-link">
              Request a new link
            </Link>
          </Alert>
        )}
        {done ? (
          <div className="space-y-4">
            <Alert variant="success">Your password has been updated.</Alert>
            <ButtonLink to="/sign-in" className="w-full">
              Sign in
            </ButtonLink>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="reset-password" hint="12–128 characters">
                New password
              </Label>
              <PasswordInput
                id="reset-password"
                name="new-password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter a strong passphrase"
              />
            </div>
            <Button type="submit" variant="primary" className="w-full" disabled={loading}>
              <Key size={16} aria-hidden="true" />
              <span>{loading ? "Updating…" : "Update password"}</span>
            </Button>
          </form>
        )}
      </div>
    </AuthShell>
  );
}
