import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { DashboardShell } from "./components/Layout";
import { authClient } from "./lib/auth-client";
import { ConsentPage } from "./pages/auth/ConsentPage";
import { ErrorPage } from "./pages/auth/ErrorPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { RegisterPage } from "./pages/auth/RegisterPage";
import { ResetPasswordPage } from "./pages/auth/ResetPasswordPage";
import { SignInPage } from "./pages/auth/SignInPage";
import { TwoFactorPage } from "./pages/auth/TwoFactorPage";
import { VerifyEmailPage } from "./pages/auth/VerifyEmailPage";
import { ActivityPage } from "./pages/dashboard/ActivityPage";
import { AdminPage } from "./pages/dashboard/AdminPage";
import { ApplicationsPage } from "./pages/dashboard/ApplicationsPage";
import { OverviewPage } from "./pages/dashboard/OverviewPage";
import { ProfilePage } from "./pages/dashboard/ProfilePage";
import { SecurityPage } from "./pages/dashboard/SecurityPage";
import { SessionsPage } from "./pages/dashboard/SessionsPage";
import { DocsPage } from "./pages/public/DocsPage";
import { PrivacyPage } from "./pages/public/PrivacyPage";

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
    document.title = TITLES[pathname] ?? "Auth";
    const isPublic = pathname.startsWith("/docs") || pathname === "/privacy";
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

function AuthenticatedApp() {
  const { data: sessionData, isPending, refetch } = authClient.useSession();

  if (isPending) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--background)] text-sm text-[var(--muted-foreground)]">
        Loading session...
      </div>
    );
  }

  if (!sessionData?.user) {
    return <Navigate to="/sign-in" replace />;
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
        <Route path="/*" element={<AuthenticatedApp />} />
      </Routes>
    </BrowserRouter>
  );
}
