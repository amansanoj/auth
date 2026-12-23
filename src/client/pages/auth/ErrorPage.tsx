import { Link, useSearchParams } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { Alert } from "../../components/ui";

export function ErrorPage() {
  const [searchParams] = useSearchParams();
  const message =
    searchParams.get("error") === "access_denied"
      ? "Access was declined. You can close this page or sign in again."
      : "The request may have expired. Return to the application and start again.";

  return (
    <AuthShell title="Authentication error" subtitle="The request could not be completed.">
      <div className="space-y-4">
        <Alert variant="destructive">{message}</Alert>
        <Link
          to="/sign-in"
          className="inline-flex min-h-11 w-full items-center justify-center rounded-[var(--radius)] bg-[var(--primary)] text-sm font-medium text-[var(--primary-foreground)] hover:opacity-90"
        >
          Return to sign in
        </Link>
      </div>
    </AuthShell>
  );
}
