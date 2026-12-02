import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Play, Timer, GripVertical, PieChart, CalendarDays, Trophy, TrendingUp, Calculator, Cloud, Dumbbell, Sparkles, ArrowRight } from "lucide-react";
import logo from "../logo-2.png";
import shotLive from "../assets/landing/live.webp";
import shotRest from "../assets/landing/rest.webp";
import shotDaily from "../assets/landing/daily.webp";
import shotDashboard from "../assets/landing/dashboard.webp";
import shotWeekly from "../assets/landing/weekly.webp";
import shotSets from "../assets/landing/sets-by-muscle.webp";
import shotBig3 from "../assets/landing/big3.webp";
import shotDesktop from "../assets/landing/desktop-dashboard.webp";
import { PRICE_LABEL, TRIAL_DAYS } from "../lib/billing";
import { usePageMeta } from "../lib/seo";

/*
 * Marketing page. Built on the app's theme tokens (blue → cyan → green brand
 * gradient, glow, card surfaces), so it follows the visitor's appearance
 * setting — dark by default. Screenshots come from a fictional demo account
 * (`npm run dev:demo`, scripts/make-demo-seed.mjs), never real user data.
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
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
};

// Counts up to `to` once it's on screen. Returns the exact (unrounded) value
// every frame, so anything drawn from it (the number, the bar) moves in lockstep.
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
        // ease-in-out: a gentle start, steady middle, soft landing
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

// Phone frame. Pass "absolute …" in className to place it; otherwise it sits in the flow.
const Phone = ({ src, alt, className = "", style }) => (
  <div className={`${className.includes("absolute") ? "" : "relative"} rounded-[2.6rem] p-[7px] bg-gradient-to-b from-gray to-gray-light border border-gray shadow-2xl ${className}`} style={style}>
    <div className="rounded-[2.15rem] overflow-hidden bg-white">
      <img src={src} alt={alt} className="block w-full" loading="lazy" />
    </div>
  </div>
);

const Eyebrow = ({ icon: Icon, children }) => (
  <p className="inline-flex items-center gap-2 text-[11px] uppercase tracking-[0.22em] text-primary font-semibold mb-3">
    <Icon className="w-4 h-4" /> {children}
  </p>
);

const Bullets = ({ items }) => (
  <ul className="mt-6 space-y-3">
    {items.map((t) => (
      <li key={t} className="flex gap-3 text-[15px]">
        <span className="mt-0.5 w-5 h-5 shrink-0 rounded-full flex items-center justify-center text-on-accent" style={{ background: "var(--brand-gradient)" }}>
          <Check className="w-3 h-3" strokeWidth={3} />
        </span>
        <span className="text-gray-dark">{t}</span>
      </li>
    ))}
  </ul>
);

const LIFTS = [
  ["Bench", 245, "var(--lift-bench)", "var(--lift-bench-ink, #ffffff)"],
  ["Squat", 335, "var(--lift-squat)", "var(--lift-squat-ink, #ffffff)"],
  ["Deadlift", 405, "var(--lift-deadlift)", "var(--lift-deadlift-ink)"],
];

/** The road to 1,000: three lift segments that grow in, with a counting total. */
const Meter = () => {
  const [ref, total] = useCountUp(985); // unrounded, 0 → 985
  // The bar fills left to right as the total climbs (bench, then squat, then
  // deadlift), so the filled length always equals the number shown.
  let start = 0;
  const segments = LIFTS.map(([name, v, color, ink]) => {
    const fill = Math.max(0, Math.min(v, total - start));
    start += v;
    return { name, v, color, ink, fill };
  });
  return (
    <div ref={ref} className="card glow p-6 md:p-8" data-reveal>
      <div className="flex items-end justify-between gap-4 flex-wrap mb-5">
        <div>
          <p className="text-sm text-gray-dark">Bench + Squat + Deadlift</p>
          <p className="font-display text-6xl md:text-7xl leading-none mt-1">
            <span className="text-gradient tabular-nums">{Math.round(total)}</span>
            <span className="text-2xl md:text-3xl text-gray-dark font-body"> / 1,000 lbs</span>
          </p>
        </div>
        <p className="text-sm font-semibold text-secondary inline-flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4" /> 15 lbs to go
        </p>
      </div>
      <div className="relative flex h-12 rounded-lg overflow-hidden bg-gray-light" role="img" aria-label="Bench 245, squat 335, deadlift 405: 985 of 1,000 pounds">
        {segments.map(({ name, v, color, ink, fill }, i) => (
          <div
            key={name}
            className="relative h-full shrink-0 overflow-hidden"
            // no CSS transition: width comes straight from the same per-frame value as the number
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
      </div>
    </div>
  );
};

const SHOWCASE = [
  {
    eyebrow: [Timer, "Live workout"],
    title: "One set at a time. Eyes up, not on your phone.",
    copy: "Live mode scrolls your workout like lyrics: the set you're on is big and bright, the rest fade away. Tap Done and a full-screen rest timer takes over — and it knows a heavy triple from a warm-up.",
    bullets: ["Rest timers for warm-up, light, medium and heavy sets", "A buzz for the last 3 seconds, so your music keeps playing", "“Up next” so you can load the bar while you rest"],
    visual: (
      <div className="relative mx-auto w-[260px] sm:w-[290px] h-[600px] sm:h-[640px]">
        <Phone src={shotLive} alt="Live workout: the current set shown large" className="absolute left-0 top-0 w-[230px] sm:w-[250px] lp-float" />
        <Phone src={shotRest} alt="Full-screen rest timer with what's up next" className="absolute right-[-30px] top-[110px] w-[200px] sm:w-[220px] lp-float" style={{ "--tilt": "4deg", "--float-delay": "-3s" }} />
      </div>
    ),
  },
  {
    eyebrow: [GripVertical, "Your day"],
    title: "Every set calculated. Every exercise in your order.",
    copy: "Your day opens on the lift you're on. Finished exercises turn green and lock to the top; drag the rest into whatever order the gym allows today.",
    bullets: ["Weights worked out from your 1RM or 6RM — no maths at the rack", "Drag to reorder, tap to expand, deload with one switch", "Plate calculator on every weight"],
    visual: <Phone src={shotDaily} alt="Day view with a completed exercise and one in progress" className="mx-auto w-[260px] sm:w-[290px] lp-float" style={{ "--tilt": "-2deg" }} />,
  },
  {
    eyebrow: [PieChart, "Progress"],
    title: "See the work add up.",
    copy: "Every 1RM is charted the day you hit it. Your Big 3 total climbs toward 1,000, and your sets break down by muscle group so you know where the work is going.",
    bullets: ["1RM history for every lift (add past maxes, too)", "Sets by muscle group: week, month, year or all time", "Big 3 total with progress since day one"],
    visual: (
      <div className="relative mx-auto max-w-[460px] grid grid-cols-2 gap-4 items-start">
        <img src={shotSets} alt="Sets by muscle group chart" loading="lazy" className="rounded-2xl border border-gray shadow-2xl lp-float" />
        <img src={shotBig3} alt="1,000 lb club card with Bench, Squat and Deadlift" loading="lazy" className="rounded-2xl border border-gray shadow-2xl mt-10 lp-float" style={{ "--float-delay": "-2.5s" }} />
      </div>
    ),
  },
  {
    eyebrow: [CalendarDays, "Plan"],
    title: "A week you can actually stick to.",
    copy: "Put workouts on your days and the week fills in: green when you showed up, red when you didn't. Five weeks back and five ahead, one tap to change any day.",
    bullets: ["Repeat a week, or start from a ready-made program", "Time estimates for every workout", "1RM test days when you're ready to go for it"],
    visual: <Phone src={shotWeekly} alt="Weekly schedule with a finished day and today's workout" className="mx-auto w-[260px] sm:w-[290px] lp-float" style={{ "--tilt": "2deg" }} />,
  },
];

const MORE = [
  [Calculator, "Formats that fit you", "Reverse Pyramid, UFpwrLifter, 3x sets — or build your own with percentages."],
  [Dumbbell, "80+ exercise library", "Search, pick, and it's set up with the right format and rest."],
  [Trophy, "1RM test days", "Warm-ups ramp you up, then pick your jump and go for the PR."],
  [Cloud, "On every device", "Your data synced and safe, at the rack or at home."],
];

const LandingPage = () => {
  usePageMeta({ title: "Project 1,000 — Strength Training Tracker" });
  const navigate = useNavigate();
  const signup = () => navigate("/login?mode=signup");
  useReveal();

  return (
    <div className="min-h-screen text-black overflow-x-hidden" style={{ backgroundColor: "var(--page-bg)" }}>
      {/* Header */}
      <header className="sticky top-0 z-40 h-16 safe-header bg-white/70 backdrop-blur-md border-b border-gray/70">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between px-5">
          <img src={logo} alt="Project 1,000" className="h-10 logo-tint" />
          <nav className="flex items-center gap-2">
            <a href="#features" className="hidden md:inline text-sm text-gray-dark hover:text-black px-3">
              Features
            </a>
            <a href="#pricing" className="hidden md:inline text-sm text-gray-dark hover:text-black px-3">
              Pricing
            </a>
            <a href="/exercises" onClick={(e) => { e.preventDefault(); navigate("/exercises"); }} className="hidden md:inline text-sm text-gray-dark hover:text-black px-3">
              Exercises
            </a>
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
        <div aria-hidden className="absolute inset-0 lp-grid pointer-events-none" />
        <div aria-hidden className="lp-blob absolute -top-32 -left-32 w-[520px] h-[520px] rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgb(59 130 246 / 0.28), transparent 65%)" }} />
        <div aria-hidden className="lp-blob absolute top-40 -right-40 w-[560px] h-[560px] rounded-full pointer-events-none" style={{ background: "radial-gradient(circle, rgb(16 185 129 / 0.22), transparent 65%)", animationDelay: "-8s" }} />

        <div className="relative max-w-6xl mx-auto px-6 pt-14 md:pt-24 pb-16 grid lg:grid-cols-[1.1fr_1fr] gap-14 items-center">
          <div className="text-center lg:text-left">
            <p className="reveal inline-flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-gray-dark border border-gray rounded-full px-3 py-1 bg-white/60 mb-6" data-reveal>
              <Sparkles className="w-3.5 h-3.5 text-secondary" /> The no-BS strength app
            </p>
            <h1 className="reveal font-display uppercase tracking-wide leading-[0.86] text-[76px] sm:text-[104px] lg:text-[118px]" data-reveal style={{ "--delay": "80ms" }}>
              <span className="text-gradient" style={{ filter: "drop-shadow(0 0 30px rgb(34 211 238 / 0.35))" }}>
                Project
                <br />
                1,000
              </span>
            </h1>
            <p className="reveal mt-6 text-xl md:text-2xl text-gray-dark max-w-xl mx-auto lg:mx-0" data-reveal style={{ "--delay": "160ms" }}>
              Every set calculated from your maxes. Every PR tracked. Your road to the <span className="text-black font-semibold">1,000 Pound Club</span>.
            </p>
            <div className="reveal mt-9 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start" data-reveal style={{ "--delay": "240ms" }}>
              <button onClick={signup} className="btn btn-lg px-8 inline-flex items-center justify-center gap-2">
                Start free <ArrowRight className="w-4 h-4" />
              </button>
              <button onClick={() => navigate("/demo")} className="btn btn-lg btn-secondary px-8 inline-flex items-center justify-center gap-2">
                <Play className="w-4 h-4" /> Try the program demo
              </button>
            </div>
            <p className="reveal mt-4 text-sm text-gray-dark" data-reveal style={{ "--delay": "300ms" }}>
              {TRIAL_DAYS}-day free trial · no card needed to start
            </p>
          </div>

          {/* Hero visual: the app in your hand */}
          <div className="relative mx-auto w-[280px] sm:w-[320px] h-[600px] sm:h-[660px]">
            <div aria-hidden className="absolute inset-8 rounded-full blur-3xl" style={{ background: "var(--brand-gradient)", opacity: 0.35 }} />
            <Phone src={shotDashboard} alt="Project 1,000 home screen: today's workout and the 1,000 lb club total" className="absolute left-0 top-0 w-[250px] sm:w-[280px] lp-float" style={{ "--tilt": "-3deg" }} />
            <div className="absolute -right-4 sm:-right-10 top-[300px] sm:top-[330px] card glow px-4 py-3 w-[190px] lp-float" style={{ "--float-delay": "-2s", "--tilt": "2deg" }}>
              <p className="text-[11px] uppercase tracking-[0.16em] text-gray-dark">Since day one</p>
              <p className="text-2xl font-semibold text-secondary inline-flex items-center gap-1.5">
                <TrendingUp className="w-5 h-5" /> +140 lbs
              </p>
              <p className="text-xs text-gray-dark">on the Big 3 total</p>
            </div>
            <div className="absolute -left-6 sm:-left-12 top-[120px] card px-4 py-3 w-[170px] lp-float" style={{ "--float-delay": "-4.5s", "--tilt": "-2deg" }}>
              <p className="text-[11px] uppercase tracking-[0.16em] text-gray-dark">Heavy rest</p>
              <p className="text-2xl font-semibold tabular-nums">4:52</p>
              <div className="h-1.5 rounded-full bg-gray-light mt-1.5 overflow-hidden">
                <div className="h-full w-[92%] rounded-full" style={{ background: "var(--brand-gradient)" }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* The road to 1,000 */}
      <section className="relative max-w-4xl mx-auto px-6 py-10 md:py-16">
        <div className="text-center mb-8 reveal" data-reveal>
          <h2 className="text-3xl md:text-4xl font-bold">What's the 1,000 Pound Club?</h2>
          <p className="mt-3 text-lg text-gray-dark max-w-2xl mx-auto">
            Add up your one-rep maxes in the bench press, squat and deadlift. Hit 1,000 lbs and you're in. Project 1,000 plans every set to get you there — and shows you how close you are.
          </p>
        </div>
        <div className="reveal" data-reveal style={{ "--delay": "120ms" }}>
          <Meter />
        </div>
      </section>

      {/* Feature showcase */}
      <section id="features" className="max-w-6xl mx-auto px-6 py-12 md:py-20 space-y-24 md:space-y-32 scroll-mt-20">
        {SHOWCASE.map(({ eyebrow: [Icon, label], title, copy, bullets, visual }, i) => (
          <div key={label} className="grid md:grid-cols-2 gap-12 md:gap-16 items-center">
            <div className={`reveal ${i % 2 ? "md:order-2" : ""}`} data-reveal>
              <Eyebrow icon={Icon}>{label}</Eyebrow>
              <h2 className="text-3xl md:text-[40px] leading-tight font-bold">{title}</h2>
              <p className="mt-4 text-lg text-gray-dark leading-relaxed">{copy}</p>
              <Bullets items={bullets} />
            </div>
            <div className={`reveal relative ${i % 2 ? "md:order-1" : ""}`} data-reveal style={{ "--delay": "150ms" }}>
              <div aria-hidden className="absolute inset-0 m-auto w-3/4 h-3/4 rounded-full blur-3xl opacity-25" style={{ background: "var(--brand-gradient)" }} />
              <div className="relative">{visual}</div>
            </div>
          </div>
        ))}
      </section>

      {/* Desktop */}
      <section className="max-w-6xl mx-auto px-6 py-16 md:py-24">
        <div className="text-center mb-10 reveal" data-reveal>
          <h2 className="text-3xl md:text-4xl font-bold">At the rack on your phone. At home on your laptop.</h2>
          <p className="mt-3 text-lg text-gray-dark">Install it to your home screen, or open it in any browser. Same account, everywhere.</p>
        </div>
        <div className="lp-tilt rounded-2xl border border-gray bg-white overflow-hidden" data-reveal style={{ boxShadow: "var(--card-shadow), 0 40px 120px -40px rgb(34 211 238 / 0.45)" }}>
          <div className="h-9 flex items-center gap-2 px-4 border-b border-gray bg-gray-light/60" aria-hidden>
            <span className="w-3 h-3 rounded-full bg-[#ff5f57]" />
            <span className="w-3 h-3 rounded-full bg-[#febc2e]" />
            <span className="w-3 h-3 rounded-full bg-[#28c840]" />
            <span className="ml-3 text-xs text-gray-dark truncate">project1000.app</span>
          </div>
          <img src={shotDesktop} alt="Project 1,000 dashboard on a laptop" loading="lazy" className="block w-full" />
        </div>
      </section>

      {/* More */}
      <section className="max-w-6xl mx-auto px-6 py-12 md:py-20">
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {MORE.map(([Icon, title, copy], i) => (
            <div key={title} className="reveal card p-6" data-reveal style={{ "--delay": `${i * 80}ms` }}>
              <div className="w-11 h-11 rounded-xl flex items-center justify-center text-on-accent mb-4" style={{ background: "var(--brand-gradient)", boxShadow: "var(--glow)" }}>
                <Icon className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-lg mb-1">{title}</h3>
              <p className="text-[15px] text-gray-dark leading-relaxed">{copy}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="max-w-5xl mx-auto px-6 py-12 md:py-20">
        <h2 className="text-center text-3xl md:text-4xl font-bold mb-12 reveal" data-reveal>
          Up and lifting in three steps
        </h2>
        <ol className="grid md:grid-cols-3 gap-5">
          {[
            ["Add your lifts", "Pick exercises from the library and enter your maxes. Not sure? Estimate — you'll test them soon."],
            ["Build your week", "Group exercises into workouts and put them on your training days, or start from a program."],
            ["Train", "Open today, go live, tick off sets. Update a max when you beat it and every set follows."],
          ].map(([title, copy], i) => (
            <li key={title} className="reveal relative card p-6 pt-9" data-reveal style={{ "--delay": `${i * 100}ms` }}>
              <span className="absolute -top-5 left-6 w-10 h-10 rounded-xl flex items-center justify-center font-display text-2xl text-on-accent" style={{ background: "var(--brand-gradient)", boxShadow: "var(--glow)" }}>
                {i + 1}
              </span>
              <h3 className="font-bold text-lg mb-1">{title}</h3>
              <p className="text-[15px] text-gray-dark leading-relaxed">{copy}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Pricing */}
      <section className="py-16 md:py-24 scroll-mt-20" id="pricing">
        <div className="max-w-md mx-auto px-6">
          <h2 className="text-center mb-2 reveal" data-reveal>
            Simple pricing
          </h2>
          <p className="text-gray-dark text-center mb-8 reveal" data-reveal>
            Everything included. No ads, no upsells.
          </p>
          <div className="reveal relative rounded-2xl p-[1.5px]" data-reveal style={{ background: "var(--brand-gradient)", boxShadow: "var(--glow-strong)" }}>
            <div className="rounded-[15px] bg-white p-8">
              <p className="text-sm uppercase tracking-wider font-semibold text-gradient w-fit">Project 1,000 Pro</p>
              <p className="mt-2">
                <span className="text-5xl font-bold">{PRICE_LABEL.split("/")[0]}</span>
                {PRICE_LABEL.includes("/") && <span className="text-gray-dark"> /{PRICE_LABEL.split("/")[1]}</span>}
              </p>
              <p className="text-gray-dark text-sm mt-1">{TRIAL_DAYS}-day free trial · cancel anytime</p>
              <ul className="mt-6 space-y-2 text-[15px]">
                {[
                  "Every set calculated from your maxes",
                  "Live workout mode with smart rest timers",
                  "Reverse Pyramid, UFpwrLifter, 3x sets + your own formats",
                  "80+ exercise library and ready-made programs",
                  "Weekly schedule, deloads and 1RM test days",
                  "1RM history, sets by muscle group, Big 3 tracking",
                  "Plate calculator",
                ].map((f) => (
                  <li key={f} className="flex gap-2">
                    <Check className="w-4 h-4 text-secondary shrink-0 mt-0.5" aria-hidden /> {f}
                  </li>
                ))}
              </ul>
              <button onClick={signup} className="btn w-full mt-8">
                Start free trial
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="px-6 pb-12">
        <div className="reveal relative max-w-5xl mx-auto overflow-hidden rounded-3xl px-6 py-16 md:py-20 text-center text-on-accent" data-reveal style={{ background: "var(--brand-gradient)", boxShadow: "var(--glow-strong)" }}>
          {/* dark wash keeps white text readable over the bright middle of the gradient */}
          <div aria-hidden className="absolute inset-0" style={{ background: "radial-gradient(60% 70% at 50% 50%, rgb(3 10 25 / 0.38), rgb(3 10 25 / 0.12))" }} />
          <div aria-hidden className="absolute inset-0 opacity-20 lp-grid" />
          <h2 className="relative font-display uppercase tracking-wide text-5xl md:text-7xl leading-none text-on-accent">15 lbs to go?</h2>
          <p className="relative mt-4 text-lg md:text-xl max-w-xl mx-auto text-on-accent">Or 400. Either way, the plan is the same: show up, lift what it says, watch the number climb.</p>
          <button onClick={signup} className="relative mt-8 inline-flex items-center gap-2 rounded-lg bg-[#0b1220] text-[#ffffff] font-semibold px-8 py-3.5 shadow-lg hover:bg-[#16213a] transition-colors">
            Get started today <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-gray-dark text-center mt-12">
          ©{new Date().getFullYear()} Project 1,000 ·{" "}
          <a href="/exercises" className="hover:text-primary">
            Exercise library
          </a>{" "}
          ·{" "}
          <a href="/demo" className="hover:text-primary">
            Demo
          </a>{" "}
          ·{" "}
          <a href="/privacy" className="hover:text-primary">
            Privacy
          </a>{" "}
          ·{" "}
          <a href="/terms" className="hover:text-primary">
            Terms
          </a>
        </p>
      </section>
    </div>
  );
};

export default LandingPage;
