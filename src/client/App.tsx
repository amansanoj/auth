import { Suspense, lazy, useEffect, useRef } from "react";
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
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
  "/admin": "Admin | Auth",
  "/sign-in": "Sign in | Auth",
  "/register": "Register | Auth",
  "/verify-email": "Verify email | Auth",
  "/forgot-password": "Forgot password | Auth",
  "/reset-password": "Reset password | Auth",
  "/two-factor": "Two-factor verification | Auth",
  "/consent": "Authorize application | Auth",
  "/error": "Error | Auth",
  "/docs": "Documentation | Auth",
  "/privacy": "Privacy | Auth",
};

function RouteMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    const docs = pathname === "/docs" || pathname.startsWith("/docs/");
    if (!docs) document.title = TITLES[pathname] ?? "Page not found | Auth";
    const isPublic = docs || pathname === "/privacy";
    let meta = document.querySelector('meta[name="robots"]');
    if (!meta) {
      meta = document.createElement("meta");
      meta.setAttribute("name", "robots");
      document.head.appendChild(meta);
    }
    meta.setAttribute("content", isPublic ? "index, follow" : "noindex, nofollow");
    const main = document.getElementById("main-content");
    if (main) {
      main.focus({ preventScroll: true });
    }
  }, [pathname]);

  return null;
}

function AccountRoute() {
  const { pathname } = useLocation();
  if (!Object.hasOwn(TITLES, pathname)) {
    return (
      <AuthShell title="Page not found" subtitle="Check the address or choose another page.">
        <Link to="/" className="underline">
          Go to your account
        </Link>
      </AuthShell>
    );
  }
  return <AuthenticatedApp />;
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
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)] text-sm text-[var(--muted-foreground)]">
        Checking your session…
      </div>
    );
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
      <Suspense fallback={<output className="p-6 text-sm">Loading…</output>}>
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
