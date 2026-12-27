import { useSearchParams } from "react-router-dom";
import { AuthShell } from "../../components/Layout";
import { ButtonLink } from "../../components/ui";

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
      <ButtonLink to="/sign-in" className="w-full">
        Back to sign in
      </ButtonLink>
    </AuthShell>
  );
}
