import React, { Suspense, lazy } from "react";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import { useWorkout } from "./context/WorkoutContext";
import { IS_SANDBOX } from "./utils/supabaseClient";
import AuthForm from "./components/AuthForm";
import LandingPage from "./pages/LandingPage";
import DemoPage from "./pages/DemoPage";
import Header from "./components/Header";
import DatabaseNotice from "./components/DatabaseNotice";
import Navigation from "./components/Navigation";
import { useActiveWorkout, useWorkoutBarShown } from "./components/ActiveWorkoutBar";
import PausedWorkoutCard from "./components/PausedWorkoutCard";
import ScrollToTop from "./components/ScrollToTop";
import { TourProvider } from "./components/tour/TourProvider";
import ErrorBoundary from "./components/ErrorBoundary";
import SandboxBanner from "./components/SandboxBanner";
import WorkoutsPage from "./pages/WorkoutsPage";
import ExercisesPage from "./pages/ExercisesPage";
import SchedulePage from "./pages/SchedulePage";
import ProfilePage from "./pages/ProfilePage";
import { ExerciseProgressPage, Big3Page, SetsPage, TimePage, HistoryPage } from "./pages/progress";
import DashboardPage from "./pages/DashboardPage";
import SettingsPage from "./pages/SettingsPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import PaywallPage from "./pages/PaywallPage";
import LegalPage from "./pages/LegalPage";
import OneRMHistoryPage from "./pages/OneRMHistoryPage";
import ExerciseLibraryPage from "./pages/ExerciseLibraryPage";
import { IS_NATIVE } from "./lib/platform";
import ThemeStudioPage from "./pages/ThemeStudioPage";

// Local-only theme dashboard (src/dev/, git-ignored): only on the dev server, only if the file exists
const devPages = import.meta.env.DEV ? import.meta.glob("./dev/ThemeDashboard.jsx") : {};
const ThemeDashboard = devPages["./dev/ThemeDashboard.jsx"] ? lazy(devPages["./dev/ThemeDashboard.jsx"]) : null;

const Spinner = () => (
  <div className="min-h-screen flex items-center justify-center" role="status" aria-label="Loading">
    <div className="w-10 h-10 rounded-full border-4 border-gray border-t-primary animate-spin" />
  </div>
);

/** Signed-in app: header + bottom nav, with onboarding and paywall gates. */
const AppShell = () => {
  const { globalError, profileData, access } = useWorkout();
  const location = useLocation();
  const active = useActiveWorkout(); // today's workout if it's under way (bar above the bottom nav)
  const barShown = useWorkoutBarShown(active);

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

  // New accounts get the getting-started walkthrough on the dashboard
  if (location.pathname === "/welcome") return <Navigate to="/" replace />;

  const paywalled = !access.hasAccess && !location.pathname.startsWith("/settings");

  return (
    <TourProvider>
    <div className={`min-h-screen ${barShown ? "pb-52" : "pb-24"} retro:lg:pb-10 retro:lg:pl-[var(--sidebar-w,240px)]`}>
      <Header />
      <DatabaseNotice compact />
      <main>
        {paywalled ? (
          <PaywallPage />
        ) : (
          <div key={location.pathname} className="rise-in">
          <ErrorBoundary key={location.pathname}>
            <Routes>
              <Route path="/" element={<DashboardPage />} />
              <Route path="/schedule" element={<SchedulePage />} />
              <Route path="/workouts" element={<WorkoutsPage />} />
              <Route path="/exercises" element={<ExercisesPage />} />
              <Route path="/exercises/library" element={<Navigate to="/exercises?tab=library" replace />} />
              <Route path="/stats" element={<ProfilePage />} />
              <Route path="/stats/exercise" element={<ExerciseProgressPage />} />
              <Route path="/stats/big3" element={<Big3Page />} />
              <Route path="/stats/sets" element={<SetsPage />} />
              <Route path="/stats/time" element={<TimePage />} />
              <Route path="/stats/history" element={<HistoryPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/settings/formats" element={<SettingsPage />} />
              <Route path="/settings/1rm-history" element={<OneRMHistoryPage />} />
              <Route path="/admin/theme" element={<ThemeStudioPage />} />
              <Route path="/login" element={<Navigate to="/" replace />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </ErrorBoundary>
          </div>
        )}
      </main>
      <Navigation active={active} />
      {!paywalled && <PausedWorkoutCard active={active} />}
    </div>
    </TourProvider>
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
          style: { background: "rgb(var(--c-white))", color: "rgb(var(--c-black))", border: "1px solid rgb(var(--c-gray))", boxShadow: "var(--card-shadow)", fontSize: "14px", fontWeight: 600 },
          success: { iconTheme: { primary: "rgb(var(--c-secondary))", secondary: "rgb(var(--c-white))" } },
        }}
      />
      {!authChecked ? (
        <Spinner />
      ) : (
        <Routes>
          <Route path="/privacy" element={<LegalPage kind="privacy" />} />
          <Route path="/terms" element={<LegalPage kind="terms" />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          {ThemeDashboard && (
            <Route
              path="/dev/theme"
              element={
                <Suspense fallback={<Spinner />}>
                  <ThemeDashboard />
                </Suspense>
              }
            />
          )}
          {authUser ? (
            <Route path="*" element={<AppShell />} />
          ) : (
            <>
              {/* The app opens straight to sign in; the marketing page is for the web */}
              <Route path="/" element={IS_NATIVE ? <AuthForm /> : <LandingPage />} />
              <Route path="/demo" element={<DemoPage />} />
              <Route path="/exercises" element={<ExerciseLibraryPage />} />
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
