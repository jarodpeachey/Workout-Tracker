import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Play, ArrowRight, Sparkles, Dumbbell, ListChecks, Calendar, Timer, TrendingUp, Palette } from "lucide-react";
import logo from "../logo-2.png";
import shotHome from "../assets/landing/home.webp";
import shotExList from "../assets/landing/exlist.webp";
import shotExAdd from "../assets/landing/exadd.webp";
import shotWkList from "../assets/landing/wklist.webp";
import shotWkNew from "../assets/landing/wknew.webp";
import shotMonth from "../assets/landing/month.webp";
import shotWeek from "../assets/landing/week.webp";
import shotDay from "../assets/landing/day.webp";
import shotLive from "../assets/landing/live.webp";
import shotRest from "../assets/landing/rest.webp";
import shotBig3 from "../assets/landing/big3.webp";
import shotExp from "../assets/landing/exp.webp";
import modernLight from "../assets/landing/t-modern-light.webp";
import modernDark from "../assets/landing/t-modern-dark.webp";
import retroLight from "../assets/landing/t-retro-light.webp";
import retroDark from "../assets/landing/t-retro-dark.webp";
import lookOrange from "../assets/landing/look-orange.webp";
import lookBlue from "../assets/landing/look-blue.webp";
import lookPink from "../assets/landing/look-pink.webp";
import lookPurple from "../assets/landing/look-purple.webp";
import lookGreen from "../assets/landing/look-green.webp";
import lookTeal from "../assets/landing/look-teal.webp";
import { PLANS, TRIAL_DAYS } from "../lib/billing";
import { usePageMeta } from "../lib/seo";
import useModernPage from "../lib/useModernPage";

/*
 * Marketing page, always in the Modern design (useModernPage). It follows the
 * visitor's accent and light/dark choice. Hero, the four steps (one per tab),
 * Big 3 progress, themes, pricing, footer. Screenshots come from the fictional
 * demo account (`npm run dev:demo`), never real user data.
 */

// Adds .in to [data-reveal] elements as they scroll into view (once).
const useReveal = () => {
  useEffect(() => {
    const els = [...document.querySelectorAll("[data-reveal]")];
    if (typeof IntersectionObserver === "undefined") {
      els.forEach((e) => e.classList.add("in"));
      return undefined;
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add("in");
            io.unobserve(en.target);
          }
        }),
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
};

// Counts up to `to` once it's on screen.
const useCountUp = (to, ms = 2200) => {
  const ref = useRef(null);
  const [value, setValue] = useState(0);
  useEffect(() => {
    const el = ref.current;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (!el || reduce || typeof IntersectionObserver === "undefined") {
      setValue(to);
      return undefined;
    }
    let raf;
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / ms);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        setValue(to * e);
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [to, ms]);
  return [ref, value];
};

/* ---- Building blocks ----------------------------------------------------- */

const Phone = ({ src, alt, className = "", glow = false, crop = false }) => (
  <div className={`rounded-[30px] border border-gray bg-white p-1.5 ${className}`} style={{ boxShadow: glow ? "var(--glow-strong), var(--card-shadow)" : "var(--card-shadow)" }}>
    <div className={`rounded-[24px] overflow-hidden bg-white ${crop ? "aspect-[390/560]" : ""}`}>
      <img src={src} alt={alt} className={`block w-full ${crop ? "h-full object-cover object-top" : ""}`} loading="lazy" />
    </div>
  </div>
);

// A soft blob of the accent color behind a visual
const Halo = ({ className = "" }) => (
  <div aria-hidden className={`absolute rounded-full blur-3xl opacity-25 pointer-events-none ${className}`} style={{ background: "var(--brand-gradient)" }} />
);

const Kicker = ({ icon: Icon, children, className = "" }) => (
  <p className={`inline-flex items-center gap-2 text-sm font-semibold text-primary ${className}`}>
    {Icon && <Icon className="w-4 h-4" aria-hidden />} {children}
  </p>
);

const Section = ({ id, className = "", children }) => (
  <section id={id} className={`max-w-6xl mx-auto px-5 sm:px-8 scroll-mt-20 ${className}`}>
    {children}
  </section>
);

const Heading = ({ kicker, title, copy, icon }) => (
  <div className="text-center max-w-2xl mx-auto reveal" data-reveal>
    <Kicker icon={icon}>{kicker}</Kicker>
    <h2 className="mt-3 text-3xl md:text-[44px] leading-tight">{title}</h2>
    {copy && <p className="mt-4 text-lg text-gray-dark">{copy}</p>}
  </div>
);

/* ---- The four steps, one per tab ------------------------------------------ */

const STEPS = [
  {
    tab: [Dumbbell, "Exercises"],
    title: "Add an exercise",
    copy: "Pick one from the library or make your own. Enter a weight and choose how you want to do your sets.",
    shots: [
      [shotExList, "Exercises tab: your exercises with their format and weight"],
      [shotExAdd, "Adding Cable Chest Fly: category, equipment, format, weight and rest"],
    ],
  },
  {
    tab: [ListChecks, "Workouts"],
    title: "Build a workout",
    copy: "Give it a name and add exercises. Push, Pull, Legs, or anything you like.",
    shots: [
      [shotWkList, "Workouts tab: Legs, Pull and Push with their exercises"],
      [shotWkNew, "New workout: Push with four exercises"],
    ],
  },
  {
    tab: [Calendar, "Schedule"],
    title: "Put it on your calendar",
    copy: "Pick a day for each workout. See the month, the week or one day. Tap a past day to see how it went.",
    shots: [
      [shotMonth, "Month view with a finished day open: Legs, 13 of 13 sets"],
      [shotWeek, "Week view: Push today, Legs tomorrow"],
      [shotDay, "Day view: today's Push workout, ready to start"],
    ],
  },
  {
    tab: [Timer, "Workout"],
    title: "Work out",
    copy: "Tap Start. Your next set is highlighted with its weight and reps. Tap Set complete, rest, repeat.",
    shots: [
      [shotLive, "A workout under way: set 4 of bench press highlighted"],
      [shotRest, "Rest timer showing the next set: bench press, 195 lbs for 6"],
    ],
  },
];

// The phones for a step, fanned out
const StepShots = ({ shots }) => {
  const three = shots.length === 3;
  return (
    <div className={`relative mx-auto ${three ? "w-[340px] sm:w-[540px] h-[440px] sm:h-[600px]" : "w-[300px] sm:w-[400px] h-[500px] sm:h-[620px]"}`}>
      <Halo className="w-72 h-72 left-1/2 -translate-x-1/2 top-20" />
      {three ? (
        <>
          <Phone src={shots[0][0]} alt={shots[0][1]} className="absolute left-0 top-12 w-[140px] sm:w-[215px] -rotate-3" />
          <Phone src={shots[2][0]} alt={shots[2][1]} className="absolute right-0 top-12 w-[140px] sm:w-[215px] rotate-3" />
          <Phone src={shots[1][0]} alt={shots[1][1]} glow className="absolute left-1/2 -translate-x-1/2 top-0 w-[150px] sm:w-[225px]" />
        </>
      ) : (
        <>
          <Phone src={shots[0][0]} alt={shots[0][1]} className="absolute left-0 top-0 w-[210px] sm:w-[250px]" />
          <Phone src={shots[1][0]} alt={shots[1][1]} glow className="absolute right-0 top-[100px] sm:top-[120px] w-[200px] sm:w-[240px]" />
        </>
      )}
    </div>
  );
};

/* ---- Big 3 ---------------------------------------------------------------- */
const LIFTS = [
  ["Bench", 245, "var(--lift-bench)", "var(--lift-bench-ink, #ffffff)"],
  ["Squat", 335, "var(--lift-squat)", "var(--lift-squat-ink, #ffffff)"],
  ["Deadlift", 405, "var(--lift-deadlift)", "var(--lift-deadlift-ink)"],
];

const Meter = () => {
  const [ref, total] = useCountUp(985);
  let start = 0;
  const segments = LIFTS.map(([name, v, color, ink]) => {
    const fill = Math.max(0, Math.min(v, total - start));
    start += v;
    return { name, v, color, ink, fill };
  });
  return (
    <div ref={ref} className="card glow p-6 md:p-7">
      <p className="leading-none">
        <span className="text-gradient font-display text-6xl md:text-7xl tabular-nums">{Math.round(total)}</span>
        <span className="text-xl md:text-2xl text-gray-dark whitespace-nowrap"> / 1,000 lbs</span>
      </p>
      <div className="relative mt-5 flex h-9 rounded-full overflow-hidden bg-gray-light" role="img" aria-label="Bench 245, squat 335, deadlift 405: 985 of 1,000 pounds">
        {segments.map(({ name, v, color, ink, fill }, i) => (
          <div
            key={name}
            className="relative h-full shrink-0 overflow-hidden"
            style={{ width: `${(fill / 1000) * 100}%`, background: color, boxShadow: i < segments.length - 1 && fill >= v ? "inset -2px 0 0 rgb(var(--c-white))" : undefined }}
          >
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold whitespace-nowrap" style={{ color: ink, opacity: Math.max(0, Math.min(1, (fill / v - 0.7) / 0.3)) }}>
              {v}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-sm text-gray-dark">
        {LIFTS.map(([name, v, color]) => (
          <span key={name} className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: color }} /> {name} {v}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5 text-success font-semibold">
          <TrendingUp className="w-4 h-4" /> 15 to go
        </span>
      </div>
    </div>
  );
};

/* ---- Themes ---------------------------------------------------------------- */
const DESIGNS = [
  [modernLight, "Modern", "light"],
  [modernDark, "Modern", "dark"],
  [retroLight, "Retro", "light"],
  [retroDark, "Retro", "dark"],
];
const COLORS = [
  [lookOrange, "Orange"],
  [lookBlue, "Blue"],
  [lookPink, "Pink"],
  [lookPurple, "Purple"],
  [lookGreen, "Green"],
  [lookTeal, "Teal"],
];

const LandingPage = () => {
  usePageMeta({ title: "Project 1,000 — Strength training without the spreadsheet" });
  useModernPage();
  const navigate = useNavigate();
  const signup = () => navigate("/login?mode=signup");
  useReveal();
  const linkTo = (path) => (e) => {
    e.preventDefault();
    navigate(path);
  };

  return (
    <div className="min-h-screen text-black overflow-x-hidden" style={{ backgroundColor: "var(--page-bg)", backgroundImage: "var(--page-glow)" }}>
      {/* Header */}
      <header className="sticky top-0 z-40 h-16 safe-header bg-white/75 backdrop-blur-md border-b border-gray/60">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between px-5 sm:px-8">
          <a href="/" className="flex items-center gap-2" aria-label="Project 1,000">
            <img src={logo} alt="Project 1,000" className="h-8 logo-tint" />
          </a>
          <nav className="flex items-center gap-2">
            {[
              ["#how", "How it works"],
              ["#progress", "Progress"],
              ["#themes", "Themes"],
              ["#pricing", "Pricing"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="hidden lg:inline text-sm text-gray-dark hover:text-black px-3">
                {label}
              </a>
            ))}
            <button onClick={() => navigate("/demo")} className="btn btn-sm btn-secondary hidden sm:inline-flex">
              Try the demo
            </button>
            <button onClick={() => navigate("/login")} className="btn btn-sm">
              Log in
            </button>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative">
        <div className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-12 md:pt-20 pb-12 md:pb-16 grid lg:grid-cols-[1.1fr_1fr] gap-14 items-center">
          <div className="text-center lg:text-left">
            <div className="reveal" data-reveal>
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-sm font-semibold text-primary">
                <Sparkles className="w-4 h-4" aria-hidden /> No spreadsheets. No complicated apps.
              </span>
            </div>
            <h1 className="reveal mt-6 font-heading font-bold tracking-tight leading-[1.04] text-[44px] sm:text-[58px] lg:text-[66px] text-black" data-reveal style={{ "--delay": "80ms" }}>
              Stop tracking.
              <br />
              <span className="text-gradient">Start lifting.</span>
            </h1>
            <p className="reveal mt-6 text-lg md:text-xl text-gray-dark max-w-lg mx-auto lg:mx-0 leading-relaxed" data-reveal style={{ "--delay": "160ms" }}>
              Add your lifts once. Every workout after that tells you the weight, the reps and when to rest.
            </p>
            <div className="reveal mt-9 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start" data-reveal style={{ "--delay": "240ms" }}>
              <button onClick={signup} className="btn">
                Start free <ArrowRight className="w-4 h-4" />
              </button>
              <button onClick={() => navigate("/demo")} className="btn btn-secondary">
                <Play className="w-4 h-4" /> Try the demo
              </button>
            </div>
            <p className="reveal mt-5 text-sm text-gray-dark" data-reveal style={{ "--delay": "300ms" }}>
              {TRIAL_DAYS} days free, no card needed
            </p>
          </div>

          <div className="reveal relative mx-auto w-[310px] sm:w-[380px] h-[560px] sm:h-[660px]" data-reveal style={{ "--delay": "120ms" }}>
            <Halo className="w-80 h-80 left-4 top-28" />
            <Phone src={shotHome} alt="Project 1,000 home: today's Push workout, the week and the 1,000 lb club total" className="absolute left-0 top-0 w-[230px] sm:w-[270px]" />
            <Phone src={shotLive} alt="A workout under way: the next set highlighted" glow className="absolute right-0 top-[120px] sm:top-[140px] w-[200px] sm:w-[230px]" />
          </div>
        </div>
      </section>

      {/* How it works: one step per tab */}
      <div id="how" className="scroll-mt-16 border-y border-gray/60 bg-white/50">
        <Section className="py-16 md:py-24">
          <Heading kicker="How it works" title="Four steps to your first workout." />
          <ol className="mt-14 md:mt-20 space-y-20 md:space-y-28">
            {STEPS.map(({ tab: [Icon, tabName], title, copy, shots }, i) => (
              <li key={title} className="grid md:grid-cols-2 gap-10 md:gap-16 items-center">
                <div className={`reveal text-center md:text-left ${i % 2 ? "md:order-2" : ""}`} data-reveal>
                  <div className="flex items-center gap-3 justify-center md:justify-start">
                    <span className="w-10 h-10 rounded-full grid place-items-center text-[#fff] font-bold text-lg" style={{ background: "var(--brand-gradient)", boxShadow: "var(--glow)" }}>
                      {i + 1}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-gray bg-white px-3 py-1 text-sm font-semibold">
                      <Icon className="w-4 h-4 text-primary" aria-hidden /> {tabName}
                    </span>
                  </div>
                  <h3 className="mt-5 text-3xl md:text-[40px] leading-tight">{title}</h3>
                  <p className="mt-4 text-lg text-gray-dark leading-relaxed max-w-md mx-auto md:mx-0">{copy}</p>
                </div>
                <div className={`reveal ${i % 2 ? "md:order-1" : ""}`} data-reveal style={{ "--delay": "140ms" }}>
                  <StepShots shots={shots} />
                </div>
              </li>
            ))}
          </ol>
        </Section>
      </div>

      {/* Big 3 progress */}
      <Section id="progress" className="py-16 md:py-24">
        <Heading icon={TrendingUp} kicker="Big 3 progress" title="Bench + squat + deadlift." copy="Add up your best bench, squat and deadlift. Get to 1,000 lbs and you're in the club. Every new max is saved and charted." />
        <div className="mt-12 grid lg:grid-cols-[1.1fr_1fr] gap-10 items-center">
          <div className="reveal" data-reveal>
            <Meter />
          </div>
          <div className="reveal relative mx-auto w-[300px] sm:w-[400px] h-[480px] sm:h-[600px]" data-reveal style={{ "--delay": "120ms" }}>
            <Halo className="w-72 h-72 left-10 top-20" />
            <Phone src={shotBig3} alt="Big 3 page: 985 lb total, up 140 since the start" glow className="absolute left-0 top-0 w-[200px] sm:w-[250px]" />
            <Phone src={shotExp} alt="Bench press 1RM chart: 205 to 245 lbs" className="absolute right-0 top-[100px] sm:top-[120px] w-[190px] sm:w-[230px]" />
          </div>
        </div>
      </Section>

      {/* Themes */}
      <div id="themes" className="scroll-mt-16 border-y border-gray/60 bg-white/50">
        <Section className="py-16 md:py-24">
          <Heading icon={Palette} kicker="Themes" title="Make it look how you want." copy="Two designs, nine colors, light or dark." />
          <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6" role="list" aria-label="Modern and Retro, light and dark">
            {DESIGNS.map(([src, design, mode], i) => (
              <figure key={`${design}-${mode}`} role="listitem" className="reveal" data-reveal style={{ "--delay": `${i * 70}ms` }}>
                <Phone src={src} alt={`Home screen: ${design}, ${mode} mode`} crop className="w-full" />
                <figcaption className="mt-3 text-center">
                  <span className="font-semibold">{design}</span> <span className="text-gray-dark">· {mode}</span>
                </figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-10 -mx-5 sm:mx-0 px-5 sm:px-0 flex sm:grid sm:grid-cols-6 gap-3 overflow-x-auto no-scrollbar snap-x" role="list" aria-label="Some of the colors">
            {COLORS.map(([src, color], i) => (
              <figure key={color} role="listitem" className="reveal shrink-0 w-[110px] sm:w-auto snap-start" data-reveal style={{ "--delay": `${i * 50}ms` }}>
                <Phone src={src} alt={`Home screen in ${color}`} crop className="w-full" />
                <figcaption className="mt-2 text-center text-sm font-semibold">{color}</figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-10 text-center reveal" data-reveal>
            <a href="/demo#looks" onClick={linkTo("/demo#looks")} className="btn btn-secondary">
              Try them in the demo <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </Section>
      </div>

      {/* Pricing */}
      <Section id="pricing" className="py-16 md:py-24">
        <Heading kicker="Pricing" title="Every plan gets everything." copy={`Try it free for ${TRIAL_DAYS} days, no card needed. No ads, nothing locked.`} />
        <div className="mt-10 grid md:grid-cols-3 gap-5 max-w-4xl mx-auto items-stretch" role="list" aria-label="Plans">
          {PLANS.map((plan, i) => (
            <div
              key={plan.id}
              role="listitem"
              aria-label={`${plan.name}: ${plan.price} ${plan.per.replace("/", "per ")}`}
              className={`reveal card !p-0 flex flex-col overflow-hidden ${plan.best ? "!border-primary border-2 glow" : ""}`}
              data-reveal
              style={{ "--delay": `${i * 80}ms` }}
            >
              <div className="p-6">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">{plan.name}</p>
                  {plan.best && (
                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full text-[#fff]" style={{ background: "var(--brand-gradient)" }}>
                      Best value
                    </span>
                  )}
                </div>
                <p className="mt-3">
                  <span className={`font-display text-5xl leading-none ${plan.best ? "text-gradient" : "text-black"}`}>{plan.price}</span>
                  <span className="text-gray-dark"> {plan.per}</span>
                </p>
                <p className="text-sm text-gray-dark mt-2">{plan.note}</p>
              </div>
              <div className="p-6 pt-0 mt-auto">
                <button onClick={signup} className={`btn w-full ${plan.best ? "" : "btn-secondary"}`}>
                  Start free trial
                </button>
              </div>
            </div>
          ))}
        </div>
      </Section>

      {/* Footer */}
      <footer className="border-t border-gray/60">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-6">
          <img src={logo} alt="Project 1,000" className="h-7 logo-tint" />
          <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm">
            <a href="/exercises" onClick={linkTo("/exercises")} className="text-gray-dark hover:text-primary">
              Exercise library
            </a>
            <a href="/demo" onClick={linkTo("/demo")} className="text-gray-dark hover:text-primary">
              Demo
            </a>
            <a href="/privacy" className="text-gray-dark hover:text-primary">
              Privacy
            </a>
            <a href="/terms" className="text-gray-dark hover:text-primary">
              Terms
            </a>
          </nav>
          <p className="text-sm text-gray-dark">©{new Date().getFullYear()} Project 1,000</p>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
