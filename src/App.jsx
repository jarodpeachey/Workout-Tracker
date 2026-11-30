import React from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { useWorkout } from "./context/WorkoutContext";
import { IS_SANDBOX } from "./utils/supabaseClient";
import AuthForm from "./components/AuthForm";
import LandingPage from "./pages/LandingPage";
import DemoPage from "./pages/DemoPage";
import Header from "./components/Header";
import Navigation from "./components/Navigation";
import ScrollToTop from "./components/ScrollToTop";
import ErrorBoundary from "./components/ErrorBoundary";
import SandboxBanner from "./components/SandboxBanner";
import WorkoutsPage from "./pages/WorkoutsPage";
import ExercisesPage from "./pages/ExercisesPage";
import SchedulePage from "./pages/SchedulePage";
import ProfilePage from "./pages/ProfilePage";
import DashboardPage from "./pages/DashboardPage";
import SettingsPage from "./pages/SettingsPage";
import OnboardingPage from "./pages/OnboardingPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import PaywallPage from "./pages/PaywallPage";
import LegalPage from "./pages/LegalPage";

const Spinner = () => (
  <div className="min-h-screen flex items-center justify-center" role="status" aria-label="Loading">
    <div className="w-10 h-10 rounded-full border-4 border-gray border-t-primary animate-spin" />
  </div>
);

/** Signed-in app: header + bottom nav, with onboarding and paywall gates. */
const AppShell = () => {
  const { globalLoading, globalError, profileData, settings, exercises, workouts, access } = useWorkout();
  const location = useLocation();

  if (!profileData && !globalError) return <Spinner />;
  if (globalError && !profileData) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
        <p>We couldn't load your data. Check your connection and try again.</p>
        <button className="btn" onClick={() => window.location.reload()}>
          Retry
        </button>
      </div>
    );
  }

  const needsOnboarding = profileData && !settings.onboardedAt && exercises.length === 0 && workouts.length === 0;
  if (needsOnboarding && location.pathname !== "/welcome") return <Navigate to="/welcome" replace />;
  if (location.pathname === "/welcome") return <OnboardingPage />;

  const paywalled = !access.hasAccess && !location.pathname.startsWith("/settings");

  return (
    <div className="min-h-screen pb-24">
      <Header />
      <main>
        {paywalled ? (
          <PaywallPage />
        ) : (
          <ErrorBoundary key={location.pathname}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/schedule" element={<SchedulePage />} />
              <Route path="/workouts" element={<WorkoutsPage />} />
              <Route path="/exercises" element={<ExercisesPage />} />
              <Route path="/stats" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/settings/formats" element={<SettingsPage />} />
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ErrorBoundary>
        )}
      </main>
      <Navigation />
    </div>
  );
};

const App = () => {
  const { authUser, authChecked } = useWorkout();

  return (
    <BrowserRouter>
      <ScrollToTop />
      {IS_SANDBOX && <SandboxBanner />}
      <Toaster
        position="top-center"
        toastOptions={{
          style: { background: "#1a1a1a", color: "#f7f7f7", fontSize: "14px", fontWeight: 600 },
          success: { iconTheme: { primary: "#90a959", secondary: "#1a1a1a" } },
        }}
      />
      {!authChecked ? (
        <Spinner />
      ) : (
        <Routes>
          <Route path="/privacy" element={<LegalPage kind="privacy" />} />
          <Route path="/terms" element={<LegalPage kind="terms" />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          {authUser ? (
            <Route path="*" element={<AppShell />} />
          ) : (
            <>
              <Route path="/" element={<LandingPage />} />
              <Route path="/demo" element={<DemoPage />} />
              <Route path="/login" element={<AuthForm />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </>
          )}
        </Routes>
      )}
    </BrowserRouter>
  );
};

export default App;
