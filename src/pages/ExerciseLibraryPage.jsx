import React from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, ArrowRight, Play } from "lucide-react";
import logo from "../logo-2.png";
import ExerciseLibrary from "../components/ExerciseLibrary";
import { EXERCISE_LIBRARY } from "../lib/exerciseLibrary";
import { usePageMeta } from "../lib/seo";

/*
 * Every exercise built into the app, by muscle group, plus a note on custom
 * exercises. Public (and linked from the landing page) so people can check
 * their lifts are covered. Signed in, the same list is a tab on the Exercises page.
 */
const ExerciseLibraryPage = () => {
  usePageMeta({
    title: "Exercise library",
    description: `All ${EXERCISE_LIBRARY.length} exercises built into Project 1,000, by muscle group: barbell, dumbbell, cable, machine and bodyweight. Plus add any custom exercise of your own.`,
  });
  const navigate = useNavigate();
  const content = (
    <>
      <div className="text-center mb-8">
        <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-primary font-semibold mb-3">{EXERCISE_LIBRARY.length} built in · plus your own</p>
        <h1 className="text-4xl md:text-5xl font-bold">
          The <span className="text-gradient">exercise library</span>
        </h1>
        <p className="mt-2 text-gray-dark text-lg max-w-2xl mx-auto">
          Each one starts with a sensible format and rest time. Don't see yours? Add it as a custom exercise.
        </p>
      </div>

      {/* Custom exercises */}
      <section className="rounded-xl p-[1.5px] mb-8" style={{ background: "var(--brand-gradient)" }} aria-labelledby="custom-ex">
        <div className="rounded-[11px] bg-white p-5 sm:p-6 flex flex-col sm:flex-row gap-4 sm:items-center">
          <span className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center bg-primary/10 border border-primary/25">
            <Sparkles className="w-5 h-5 text-primary" aria-hidden />
          </span>
          <div className="flex-1">
            <h3 id="custom-ex">Custom exercises</h3>
            <p className="text-sm text-gray-dark mt-1">
              Anything not listed can be added by name, and works just like a built-in one.
            </p>
          </div>
          <button onClick={() => navigate("/login?mode=signup")} className="btn btn-sm shrink-0 inline-flex items-center gap-2">
            Start free <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      <ExerciseLibrary />
    </>
  );

  return (
    <div className="min-h-screen text-black" style={{ backgroundColor: "var(--page-bg)", backgroundImage: "var(--page-glow)", backgroundAttachment: "fixed" }}>
      <header className="sticky top-0 z-40 h-16 safe-header bg-white/70 backdrop-blur-md border-b border-gray/70">
        <div className="max-w-5xl mx-auto h-full flex items-center justify-between px-5">
          <button onClick={() => navigate("/")} aria-label="Project 1,000 home">
            <img src={logo} alt="Project 1,000" className="h-10 logo-tint" />
          </button>
          <div className="flex items-center gap-2">
            <button onClick={() => navigate("/demo")} className="btn btn-sm btn-secondary hidden sm:inline-flex items-center gap-2">
              <Play className="w-4 h-4" /> Try the demo
            </button>
            <button onClick={() => navigate("/login?mode=signup")} className="btn btn-sm">
              Sign up free
            </button>
          </div>
        </div>
      </header>
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 md:py-12">{content}</main>
    </div>
  );
};

export default ExerciseLibraryPage;
