import { Suspense, lazy, useEffect, useLayoutEffect, useRef } from "react";
import {
  BrowserRouter,
  Link,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from "react-router-dom";
import { AuthShell, DashboardShell } from "./components/Layout";
import { Alert, Button } from "./components/ui";
import { authClient } from "./lib/auth-client";
import { ConsentPage } from "./pages/auth/ConsentPage";
import { ErrorPage } from "./pages/auth/ErrorPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage";
import { SignInPage } from "./pages/auth/SignInPage";
import { TwoFactorPage } from "./pages/auth/TwoFactorPage";
import { VerifyEmailPage } from "./pages/auth/VerifyEmailPage";
const ActivityPage = lazy(() =>
  import("./pages/dashboard/ActivityPage").then((m) => ({ default: m.ActivityPage })),
);
const AdminPage = lazy(() =>
  import("./pages/dashboard/AdminPage").then((m) => ({ default: m.AdminPage })),
);
const ApplicationsPage = lazy(() =>
  import("./pages/dashboard/ApplicationsPage").then((m) => ({ default: m.ApplicationsPage })),
);
const OverviewPage = lazy(() =>
  import("./pages/dashboard/OverviewPage").then((m) => ({ default: m.OverviewPage })),
);
const ProfilePage = lazy(() =>
  import("./pages/dashboard/ProfilePage").then((m) => ({ default: m.ProfilePage })),
);
const SecurityPage = lazy(() =>
  import("./pages/dashboard/SecurityPage").then((m) => ({ default: m.SecurityPage })),
);
const SessionsPage = lazy(() =>
  import("./pages/dashboard/SessionsPage").then((m) => ({ default: m.SessionsPage })),
);
const DocsPage = lazy(() =>
  import("./pages/public/DocsPage").then((m) => ({ default: m.DocsPage })),
);
const PrivacyPage = lazy(() =>
  import("./pages/public/PrivacyPage").then((m) => ({ default: m.PrivacyPage })),
);

const TITLES: Record<string, string> = {
  "/": "Overview | Auth",
  "/profile": "Profile | Auth",
  "/security": "Security | Auth",
  "/sessions": "Sessions | Auth",
  "/applications": "Applications | Auth",
  "/activity": "Activity | Auth",
  "/admin": "Administration | Auth",
  "/sign-in": "Sign in | Auth",
  "/register": "Create account | Auth",
  "/verify-email": "Verify email | Auth",
  "/forgot-password": "Forgot password | Auth",
  "/reset-password": "Reset password | Auth",
  "/two-factor": "Two-factor verification | Auth",
  "/consent": "Authorize application | Auth",
  "/error": "Authentication error | Auth",
  "/docs": "Documentation | Auth",
  "/privacy": "Privacy | Auth",
};

function RouteMetadata() {
  const location = useLocation();
  const { pathname } = location;
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (location.hash) return;
    if (navigation !== "POP") window.scrollTo({ top: 0, behavior: "instant" });
    document.getElementById("main-content")?.focus({ preventScroll: true });
  }, [location, navigation]);

  useEffect(() => {
    if (pathname === "/docs" || pathname.startsWith("/docs/")) return;
    const known = Object.hasOwn(TITLES, pathname);
    document.title = known ? TITLES[pathname] : "Page not found | Auth";
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "robots");
      document.head.appendChild(meta);
    }
    meta.setAttribute(
      "content",
      pathname === "/privacy" ? "index, follow" : known ? "noindex, nofollow" : "noindex, follow",
    );
  }, [pathname]);

  return null;
}

function AccountRoute() {
  const { pathname } = useLocation();
  if (!Object.hasOwn(TITLES, pathname)) {
    return (
      <AuthShell title="Page not found" subtitle="Check the address or choose another page.">
        <div className="grid gap-3">
          <Link to="/" className="action-link">
            Back to overview
          </Link>
          <Link to="/docs" className="action-link outline">
            Browse documentation
          </Link>
        </div>
      </AuthShell>
    );
  }
  return <AuthenticatedApp />;
}

function LoadingPage({ title }: { title: string }) {
  return (
    <AuthShell title={title}>
      <progress aria-label={title} className="block h-1 w-full accent-[var(--primary)]" />
    </AuthShell>
  );
}

function AuthenticatedApp() {
  const { data: sessionData, isPending, error, refetch } = authClient.useSession();
  const location = useLocation();
  const wasAuthenticated = useRef(false);
  useEffect(() => {
    if (sessionData?.user) wasAuthenticated.current = true;
  }, [sessionData]);
  if (error && error.status !== 401) {
    return (
      <AuthShell title="Session unavailable">
        <Alert variant="destructive">
          We couldn’t check your session. Check your connection and try again.
        </Alert>
        <Button className="mt-4 w-full" onClick={() => void refetch()}>
          Try again
        </Button>
      </AuthShell>
    );
  }

  if (isPending) {
    return <LoadingPage title="Checking your session" />;
  }

  if (!sessionData?.user) {
    const query = new URLSearchParams();
    if (location.pathname !== "/" || location.search || location.hash) {
      query.set("redirect", location.pathname + location.search + location.hash);
    }
    return (
      <Navigate
        to={{ pathname: "/sign-in", search: query.toString() }}
        state={{ expired: wasAuthenticated.current }}
        replace
      />
    );
  }

  const user = sessionData.user as {
    id: string;
    name: string;
    email: string;
    role?: string;
  };

  return (
    <DashboardShell user={user}>
      <Routes>
        <Route path="/" element={<OverviewPage />} />
        <Route
          path="/profile"
          element={<ProfilePage user={user} onUpdated={() => void refetch()} />}
        />
        <Route path="/security" element={<SecurityPage />} />
        <Route path="/sessions" element={<SessionsPage />} />
        <Route path="/applications" element={<ApplicationsPage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route
          path="/admin"
          element={user.role === "admin" ? <AdminPage /> : <Navigate to="/" replace />}
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </DashboardShell>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingPage title="Loading page" />}>
        <RouteMetadata />
        <Routes>
          <Route path="/sign-in" element={<SignInPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/two-factor" element={<TwoFactorPage />} />
          <Route path="/consent" element={<ConsentPage />} />
          <Route path="/error" element={<ErrorPage />} />
          <Route path="/docs" element={<DocsPage />} />
          <Route path="/docs/:slug" element={<DocsPage />} />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/*" element={<AccountRoute />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
