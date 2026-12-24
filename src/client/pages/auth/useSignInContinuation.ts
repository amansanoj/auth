import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { authClient } from "../../lib/auth-client";
import { sanitizeInternalRedirect } from "../../lib/redirect";

// Keep the Better Auth session subscribed while the protected route is unmounted.
// Navigate only after the same store used by the route guard confirms the cookie.
export function useSignInContinuation() {
  const session = authClient.useSession();
  const { search } = useLocation();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const finish = useCallback(
    async (method: "password" | "passkey" | "mfa") => {
      setSessionError(null);
      // The passkey plugin signals immediately. For email and MFA we replace
      // the deferred automatic signal with one awaited refresh.
      if (method !== "passkey") await session.refetch();
      setConfirming(true);
    },
    [session.refetch],
  );

  useEffect(() => {
    if (!confirming || session.isPending || session.isRefetching) return;
    if (!session.data?.user || session.error) {
      setConfirming(false);
      setSessionError(
        "We couldn’t confirm your session. Check your connection and allow cookies, then try again.",
      );
      return;
    }
    const params = new URLSearchParams(search);
    const oauth =
      params.has("client_id") && params.has("sig") ? search.slice(1) : params.get("oauth_query");
    if (oauth) {
      window.location.replace(`/api/auth/oauth2/authorize?${oauth}`);
      return;
    }
    navigate(sanitizeInternalRedirect(params.get("redirect")), { replace: true });
  }, [confirming, session, navigate, search]);

  return { finish, confirming, sessionError, session };
}
