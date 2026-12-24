import { Link, useSearchParams } from "react-router-dom";
import { AuthShell } from "../../components/Layout";

export function ErrorPage() {
  const [params] = useSearchParams();
  const declined = params.get("error") === "access_denied";
  return (
    <AuthShell
      title={declined ? "Access declined" : "Request unavailable"}
      subtitle={
        declined
          ? "You can close this page or return to the application that requested access."
          : "This request may have expired. Return to the application and start again."
      }
    >
      <Link to="/sign-in" className="action-link">
        Back to sign in
      </Link>
    </AuthShell>
  );
}
