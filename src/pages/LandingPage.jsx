import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Play, Timer, GripVertical, PieChart, CalendarDays, Trophy, TrendingUp, Calculator, Cloud, Dumbbell, ArrowRight, Palette, SunMoon, SlidersHorizontal, Target } from "lucide-react";
import logo from "../logo-2.png";
import shotLive from "../assets/landing/live.webp";
import shotRest from "../assets/landing/rest.webp";
import shotDaily from "../assets/landing/daily.webp";
import shotDashboard from "../assets/landing/dashboard.webp";
import shotWeekly from "../assets/landing/weekly.webp";
import shotSets from "../assets/landing/sets-by-muscle.webp";
import shotBig3 from "../assets/landing/big3.webp";
import shotDesktop from "../assets/landing/desktop-dashboard.webp";
import shotDesktopDark from "../assets/landing/desktop-dark.webp";
import shotSettings from "../assets/landing/settings-design.webp";
import themeDark from "../assets/landing/theme-dark.webp";
import themeMono from "../assets/landing/theme-mono.webp";
import themePeach from "../assets/landing/theme-peach.webp";
import themeViolet from "../assets/landing/theme-violet-light.webp";
import themeModern from "../assets/landing/theme-modern.webp";
import themeModernOrange from "../assets/landing/theme-modern-orange.webp";
import { PLANS, TRIAL_DAYS } from "../lib/billing";
import { usePageMeta } from "../lib/seo";

/*
 * Marketing page, in the app's own design (Retro by default: flat surfaces, mono
 * figures, square corners, one accent color). It's built on the theme tokens, so
 * it follows the visitor's design, accent and light/dark choice. Screenshots come
 * from the fictional demo account (`npm run dev:demo`), never real user data.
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

// Counts up to `to` once it's on screen; the number and the bar move together.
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

// A flat phone: thin outline, small radius, one soft shadow
const Phone = ({ src, alt, className = "", crop = false }) => (
  <div className={`rounded-[22px] border border-gray bg-white p-1.5 ${className}`} style={{ boxShadow: "var(--card-shadow)" }}>
    <div className={`rounded-[16px] overflow-hidden bg-white ${crop ? "aspect-[390/560]" : ""}`}>
      <img src={src} alt={alt} className={`block w-full ${crop ? "h-full object-cover object-top" : ""}`} loading="lazy" />
    </div>
  </div>
);

// Small mono caps label (Retro's label style)
const Label = ({ children, className = "" }) => <p className={`font-mono text-[11px] uppercase tracking-[0.14em] text-gray-dark ${className}`}>{children}</p>;

const Eyebrow = ({ icon: Icon, n, children }) => (
  <p className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.14em] text-primary mb-4">
    {n && <span className="text-gray-dark">{n}</span>}
    <Icon className="w-3.5 h-3.5" /> {children}
  </p>
);

const Bullets = ({ items }) => (
  <ul className="mt-6 border-t border-gray">
    {items.map((t) => (
      <li key={t} className="flex gap-3 py-3 border-b border-gray text-[15px]">
        <Check className="w-4 h-4 mt-0.5 shrink-0 text-primary" strokeWidth={2.5} aria-hidden />
        <span>{t}</span>
      </li>
    ))}
  </ul>
);

const Section = ({ id, className = "", children }) => (
  <section id={id} className={`max-w-6xl mx-auto px-5 sm:px-8 scroll-mt-20 ${className}`}>
    {children}
  </section>
);

/* ---- The road to 1,000 ---------------------------------------------------- */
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
    <div ref={ref} className="card p-6 md:p-8">
      <div className="flex items-end justify-between gap-4 flex-wrap mb-5">
        <div>
          <Label>Bench + Squat + Deadlift</Label>
          <p className="mt-2 leading-none">
            <span className="font-mono text-6xl md:text-7xl font-semibold tabular-nums text-figure">{Math.round(total)}</span>
            <span className="font-mono text-xl md:text-2xl text-gray-dark"> / 1,000 lbs</span>
          </p>
        </div>
        <p className="font-mono text-sm text-secondary inline-flex items-center gap-1.5">
          <TrendingUp className="w-4 h-4" /> 15 lbs to go
        </p>
      </div>
      <div className="relative flex h-10 rounded overflow-hidden bg-gray-light" role="img" aria-label="Bench 245, squat 335, deadlift 405: 985 of 1,000 pounds">
        {segments.map(({ name, v, color, ink, fill }, i) => (
          <div
            key={name}
            className="relative h-full shrink-0 overflow-hidden"
            style={{ width: `${(fill / 1000) * 100}%`, background: color, boxShadow: i < segments.length - 1 && fill >= v ? "inset -2px 0 0 rgb(var(--c-white))" : undefined }}
          >
            <span className="absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm font-semibold whitespace-nowrap" style={{ color: ink, opacity: Math.max(0, Math.min(1, (fill / v - 0.7) / 0.3)) }}>
              {v}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-sm text-gray-dark">
        {LIFTS.map(([name, v, color]) => (
          <span key={name} className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm" style={{ background: color }} /> {name} <span className="font-mono">{v}</span>
          </span>
        ))}
      </div>
    </div>
  );
};

/* ---- Content ---------------------------------------------------------------- */

// Why it's simple: the three ideas the whole app is built on
const PRINCIPLES = [
  ["Nothing to work out at the rack", "Enter your maxes once. Every warm-up, working set and back-off is calculated for you and rounded to weights you can load."],
  ["Just the next set", "Your next set is highlighted and one button checks it off. Rest takes over the screen, then tells you exactly what's next."],
  ["The goal never leaves the page", "Your Big 3 total sits at the top of every screen, counting up to 1,000. Every session is a step toward it."],
];

const SHOWCASE = [
  {
    eyebrow: [Timer, "The workout"],
    title: "Just the next set.",
    copy: "Tap Start and everything else gets out of the way. The set you're on is highlighted, finished exercises fold away, and one button moves you forward.",
    bullets: ["Light and heavy rest timers", "A buzz for the last 3 seconds, so your music keeps playing", "“Up next” with the weight, so you can load the bar while you rest"],
    visual: (
      <div className="relative mx-auto w-[300px] sm:w-[360px] h-[560px] sm:h-[640px]">
        <Phone src={shotLive} alt="A workout under way: the next set highlighted, with Set complete" className="absolute left-0 top-0 w-[220px] sm:w-[250px]" />
        <Phone src={shotRest} alt="Rest timer with the next set's weight" className="absolute right-0 top-[90px] sm:top-[110px] w-[190px] sm:w-[220px]" />
      </div>
    ),
  },
  {
    eyebrow: [GripVertical, "Your day"],
    title: "Every set already worked out.",
    copy: "Your day opens on the lift you're on. Weights come from your 1RM or 6RM, finished exercises turn green and lock to the top, and the rest go in whatever order the gym allows.",
    bullets: ["Warm-ups, top sets and back-offs from one max", "Drag to reorder, deload the whole day with one switch", "Plate breakdown on every weight"],
    visual: <Phone src={shotDaily} alt="Day view with a completed exercise" className="mx-auto w-[260px] sm:w-[300px]" />,
  },
  {
    eyebrow: [CalendarDays, "Plan"],
    title: "A week you can stick to.",
    copy: "Put workouts on your days and the week fills in as you go: green when you showed up. Repeat a week that works, or start from a ready-made program.",
    bullets: ["Repeat a week for as long as you like", "Time estimates for every workout", "1RM test days when you're ready to go for it"],
    visual: <Phone src={shotWeekly} alt="Weekly schedule with finished days and today's workout" className="mx-auto w-[260px] sm:w-[300px]" />,
  },
  {
    eyebrow: [PieChart, "Progress"],
    title: "See the number move.",
    copy: "Every new max is charted the day you hit it, your Big 3 total climbs toward 1,000, and your sets break down by muscle group so you know where the work went.",
    bullets: ["1RM history for every lift (add old maxes too)", "Sets by muscle group: week, month, year or all time", "Big 3 total and progress since day one"],
    visual: (
      <div className="relative mx-auto max-w-[480px] grid grid-cols-2 gap-4 items-start">
        <img src={shotSets} alt="Sets by muscle group chart" loading="lazy" className="rounded border border-gray" style={{ boxShadow: "var(--card-shadow)" }} />
        <img src={shotBig3} alt="1,000 lb club card with Bench, Squat and Deadlift" loading="lazy" className="rounded border border-gray mt-10" style={{ boxShadow: "var(--card-shadow)" }} />
      </div>
    ),
  },
];

// The theme gallery: the same home screen, six ways
const LOOKS = [
  [themeDark, "Retro", "Deep teal · dark"],
  [shotDashboard, "Retro", "Deep teal · light"],
  [themeMono, "Retro", "Mono · dark"],
  [themePeach, "Retro", "Peach · light"],
  [themeModern, "Modern", "Blue glow · dark"],
  [themeModernOrange, "Modern", "Your color · dark"],
];

const CUSTOM = [
  [Palette, "Two designs, any color", "Retro is flat and quiet. Modern glows. Pick a preset accent or any color you like, and the logo, buttons and charts follow."],
  [SunMoon, "Light, dark or automatic", "Bright gym, dark garage, 5am start: switch in a tap, or follow your phone."],
  [SlidersHorizontal, "Training that fits you", "Your formats, warm-up counts, rest times, rounding and plates. Set them once and forget them."],
  [Target, "Your goal", "1,000 lbs is the classic. Set the total that matters to you and the app counts toward that instead."],
];

const MORE = [
  [Calculator, "Formats that fit you", "Reverse Pyramid, UFpwrLifter, straight sets, or build your own with percentages."],
  [Dumbbell, "80+ exercise library", "Search, pick, and it's set up with the right format and rest."],
  [Trophy, "1RM test days", "Warm-ups ramp you up, then pick your jump and go for the PR."],
  [Cloud, "On every device", "Synced and backed up. Your phone at the rack, your laptop at home."],
];

const LandingPage = () => {
  usePageMeta({ title: "Project 1,000 — The simple strength tracker" });
  const navigate = useNavigate();
  const signup = () => navigate("/login?mode=signup");
  useReveal();
  const linkTo = (path) => (e) => {
    e.preventDefault();
    navigate(path);
  };

  return (
    <div className="min-h-screen text-black overflow-x-hidden" style={{ backgroundColor: "var(--page-bg)" }}>
      {/* Header */}
      <header className="sticky top-0 z-40 h-16 safe-header bg-white/80 backdrop-blur-md border-b border-gray">
        <div className="max-w-6xl mx-auto h-full flex items-center justify-between px-5 sm:px-8">
          <a href="/" className="flex items-center gap-2" aria-label="Project 1,000">
            <img src={logo} alt="Project 1,000" className="h-8 logo-tint" />
          </a>
          <nav className="flex items-center gap-2">
            {[
              ["#simple", "Why simple"],
              ["#features", "Features"],
              ["#yours", "Make it yours"],
              ["#pricing", "Pricing"],
            ].map(([href, label]) => (
              <a key={href} href={href} className="hidden lg:inline text-sm text-gray-dark hover:text-black px-3">
                {label}
              </a>
            ))}
            <a href="/exercises" onClick={linkTo("/exercises")} className="hidden lg:inline text-sm text-gray-dark hover:text-black px-3">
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
      <section className="relative border-b border-gray">
        <div aria-hidden className="absolute inset-0 lp-grid pointer-events-none opacity-60" />
        <div className="relative max-w-6xl mx-auto px-5 sm:px-8 pt-14 md:pt-24 pb-16 md:pb-24 grid lg:grid-cols-[1.15fr_1fr] gap-14 items-center">
          <div className="text-center lg:text-left">
            <div className="reveal" data-reveal>
              <Label className="inline-flex items-center gap-2 border border-gray rounded px-2.5 py-1 bg-white">
                <span className="w-1.5 h-1.5 rounded-full bg-brand" aria-hidden /> The simple strength tracker
              </Label>
            </div>
            <h1 className="reveal mt-6 font-heading font-semibold tracking-tight leading-[1.02] text-[44px] sm:text-[60px] lg:text-[68px] text-title" data-reveal style={{ "--delay": "80ms" }}>
              Less app.
              <br />
              More lifting.
            </h1>
            <p className="reveal mt-6 text-lg md:text-xl text-gray-dark max-w-xl mx-auto lg:mx-0 leading-relaxed" data-reveal style={{ "--delay": "160ms" }}>
              Project 1,000 works out every set from your maxes and then gets out of the way, so all you think about is the next rep, and the number you're chasing: a <span className="text-black font-semibold">1,000 lb</span> bench, squat and deadlift.
            </p>
            <div className="reveal mt-9 flex flex-col sm:flex-row gap-3 justify-center lg:justify-start" data-reveal style={{ "--delay": "240ms" }}>
              <button onClick={signup} className="btn px-7 gap-2">
                Start free <ArrowRight className="w-4 h-4" />
              </button>
              <button onClick={() => navigate("/demo")} className="btn btn-secondary px-7 gap-2">
                <Play className="w-4 h-4" /> Try the demo
              </button>
            </div>
            <dl className="reveal mt-10 grid grid-cols-3 max-w-md mx-auto lg:mx-0 border border-gray rounded bg-white divide-x divide-gray" data-reveal style={{ "--delay": "300ms" }}>
              {[
                ["0", "maths at the rack"],
                ["1", "set on screen"],
                ["1,000", "lbs to aim for"],
              ].map(([n, l]) => (
                <div key={l} className="px-3 py-3 text-left">
                  <dt className="sr-only">{l}</dt>
                  <dd className="font-mono text-2xl font-semibold text-figure leading-none">{n}</dd>
                  <dd className="mt-1.5 font-mono text-[10px] uppercase tracking-[0.12em] text-gray-dark">{l}</dd>
                </div>
              ))}
            </dl>
            <p className="reveal mt-4 text-sm text-gray-dark" data-reveal style={{ "--delay": "340ms" }}>
              {TRIAL_DAYS}-day free trial · no card needed to start
            </p>
          </div>

          {/* The app: home screen and a workout under way */}
          <div className="reveal relative mx-auto w-[310px] sm:w-[380px] h-[560px] sm:h-[660px]" data-reveal style={{ "--delay": "120ms" }}>
            <Phone src={shotDashboard} alt="Project 1,000 home screen: today's workout and the 1,000 lb club total" className="absolute left-0 top-0 w-[230px] sm:w-[270px]" />
            <Phone src={shotLive} alt="A workout under way: the next set highlighted" className="absolute right-0 top-[120px] sm:top-[140px] w-[190px] sm:w-[220px]" />
          </div>
        </div>
      </section>

      {/* Why simple */}
      <Section id="simple" className="py-16 md:py-24">
        <div className="max-w-2xl reveal" data-reveal>
          <Label className="text-primary">Simple, on purpose</Label>
          <h2 className="mt-3 text-3xl md:text-[40px] leading-tight">Built to keep your head in the workout.</h2>
          <p className="mt-4 text-lg text-gray-dark leading-relaxed">Most fitness apps want your attention. This one wants you to put the phone down and lift. Everything is decided before you walk in, so the gym is just you and the bar.</p>
        </div>
        <ol className="mt-10 grid md:grid-cols-3 border border-gray rounded bg-white divide-y md:divide-y-0 md:divide-x divide-gray">
          {PRINCIPLES.map(([title, copy], i) => (
            <li key={title} className="reveal p-6 md:p-7" data-reveal style={{ "--delay": `${i * 90}ms` }}>
              <p className="font-mono text-sm text-primary">0{i + 1}</p>
              <h3 className="mt-3 text-lg">{title}</h3>
              <p className="mt-2 text-[15px] text-gray-dark leading-relaxed">{copy}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* The goal */}
      <Section className="pb-16 md:pb-24">
        <div className="grid lg:grid-cols-[1fr_1.4fr] gap-10 items-center">
          <div className="reveal" data-reveal>
            <Label className="text-primary">The goal</Label>
            <h2 className="mt-3 text-3xl md:text-[40px] leading-tight">What's the 1,000 Pound Club?</h2>
            <p className="mt-4 text-lg text-gray-dark leading-relaxed">Add up your one-rep maxes in the bench press, squat and deadlift. Hit 1,000 lbs and you're in. Every set the app gives you is a step toward that number, and it's always on screen.</p>
          </div>
          <div className="reveal" data-reveal style={{ "--delay": "120ms" }}>
            <Meter />
          </div>
        </div>
      </Section>

      {/* Features */}
      <div id="features" className="border-y border-gray bg-white/50 scroll-mt-16">
        <Section className="py-16 md:py-24 space-y-24 md:space-y-32">
          {SHOWCASE.map(({ eyebrow: [Icon, label], title, copy, bullets, visual }, i) => (
            <div key={label} className="grid md:grid-cols-2 gap-12 md:gap-16 items-center">
              <div className={`reveal ${i % 2 ? "md:order-2" : ""}`} data-reveal>
                <Eyebrow icon={Icon} n={`0${i + 1}`}>
                  {label}
                </Eyebrow>
                <h2 className="text-3xl md:text-[40px] leading-tight">{title}</h2>
                <p className="mt-4 text-lg text-gray-dark leading-relaxed">{copy}</p>
                <Bullets items={bullets} />
              </div>
              <div className={`reveal relative ${i % 2 ? "md:order-1" : ""}`} data-reveal style={{ "--delay": "150ms" }}>
                {visual}
              </div>
            </div>
          ))}
        </Section>
      </div>

      {/* Make it yours */}
      <Section id="yours" className="py-16 md:py-24">
        <div className="grid lg:grid-cols-[1fr_auto] gap-10 items-end">
          <div className="max-w-2xl reveal" data-reveal>
            <Label className="text-primary">Make it yours</Label>
            <h2 className="mt-3 text-3xl md:text-[40px] leading-tight">Set it up your way. Then forget about it.</h2>
            <p className="mt-4 text-lg text-gray-dark leading-relaxed">Pick a look you like training with and the way you like to train. Change it once in Settings and the whole app follows, so nothing gets in the way when it's time to lift.</p>
          </div>
        </div>

        {/* The same home screen, six ways */}
        <div className="mt-10 -mx-5 sm:mx-0 px-5 sm:px-0 flex sm:grid sm:grid-cols-3 lg:grid-cols-6 gap-4 overflow-x-auto no-scrollbar snap-x" role="list" aria-label="The home screen in different designs and colors">
          {LOOKS.map(([src, design, look], i) => (
            <figure key={look} role="listitem" className="reveal shrink-0 w-[160px] sm:w-auto snap-start" data-reveal style={{ "--delay": `${i * 60}ms` }}>
              <Phone src={src} alt={`Home screen: ${design}, ${look}`} crop className="w-full" />
              <figcaption className="mt-2.5">
                <span className="block text-sm font-semibold">{design}</span>
                <span className="block font-mono text-[11px] text-gray-dark">{look}</span>
              </figcaption>
            </figure>
          ))}
        </div>

        <div className="mt-16 grid md:grid-cols-[1fr_300px] lg:grid-cols-[1fr_340px] gap-12 items-center">
          <ul className="grid sm:grid-cols-2 gap-px bg-gray border border-gray rounded overflow-hidden">
            {CUSTOM.map(([Icon, title, copy], i) => (
              <li key={title} className="reveal bg-white p-6" data-reveal style={{ "--delay": `${i * 70}ms` }}>
                <Icon className="w-5 h-5 text-primary" aria-hidden />
                <h3 className="mt-4 text-lg">{title}</h3>
                <p className="mt-1.5 text-[15px] text-gray-dark leading-relaxed">{copy}</p>
              </li>
            ))}
          </ul>
          <div className="reveal" data-reveal style={{ "--delay": "150ms" }}>
            <Phone src={shotSettings} alt="Settings: pick a design and an accent color" className="mx-auto w-[260px] lg:w-[300px]" />
          </div>
        </div>
      </Section>

      {/* Every device */}
      <div className="border-y border-gray bg-white/50">
        <Section className="py-16 md:py-24">
          <div className="max-w-2xl reveal" data-reveal>
            <Label className="text-primary">Everywhere you train</Label>
            <h2 className="mt-3 text-3xl md:text-[40px] leading-tight">At the rack on your phone. At home on your laptop.</h2>
            <p className="mt-4 text-lg text-gray-dark">Install it to your home screen, or open it in any browser. Same account, same plan.</p>
          </div>
          <div className="relative mt-10 reveal" data-reveal style={{ "--delay": "120ms" }}>
            <BrowserFrame src={shotDesktop} alt="Project 1,000 home on a laptop, light mode" />
            <div className="hidden md:block absolute -bottom-10 -right-4 lg:-right-10 w-[46%]">
              <BrowserFrame src={shotDesktopDark} alt="The schedule on a laptop, dark mode" small />
            </div>
          </div>
        </Section>
      </div>

      {/* More */}
      <Section className="pt-24 pb-12 md:pt-32 md:pb-20">
        <ul className="grid sm:grid-cols-2 lg:grid-cols-4 gap-px bg-gray border border-gray rounded overflow-hidden">
          {MORE.map(([Icon, title, copy], i) => (
            <li key={title} className="reveal bg-white p-6" data-reveal style={{ "--delay": `${i * 80}ms` }}>
              <Icon className="w-5 h-5 text-primary" aria-hidden />
              <h3 className="mt-4 text-lg">{title}</h3>
              <p className="mt-1.5 text-[15px] text-gray-dark leading-relaxed">{copy}</p>
            </li>
          ))}
        </ul>
      </Section>

      {/* How it works */}
      <Section className="py-12 md:py-20">
        <h2 className="text-3xl md:text-[40px] leading-tight reveal" data-reveal>
          Up and lifting in three steps
        </h2>
        <ol className="mt-10 grid md:grid-cols-3 border border-gray rounded bg-white divide-y md:divide-y-0 md:divide-x divide-gray">
          {[
            ["Add your lifts", "Pick exercises from the library and enter your maxes. Not sure? Estimate; you'll test them soon."],
            ["Build your week", "Group exercises into workouts and put them on your training days, or start from a program."],
            ["Train", "Open today, tap Start, tick off sets. Beat a max and every set after it follows."],
          ].map(([title, copy], i) => (
            <li key={title} className="reveal p-6 md:p-7" data-reveal style={{ "--delay": `${i * 100}ms` }}>
              <p className="font-mono text-sm text-primary">Step {i + 1}</p>
              <h3 className="mt-3 text-lg">{title}</h3>
              <p className="mt-2 text-[15px] text-gray-dark leading-relaxed">{copy}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Pricing */}
      <Section id="pricing" className="py-16 md:py-24">
        <div className="text-center max-w-xl mx-auto reveal" data-reveal>
          <Label className="text-primary">Pricing</Label>
          <h2 className="mt-3 text-3xl md:text-[40px] leading-tight">Every plan gets everything.</h2>
          <p className="mt-3 text-gray-dark">
            Start with a {TRIAL_DAYS}-day free trial, no card needed. Then pick how you'd like to pay. No ads, no upsells, nothing locked.
          </p>
        </div>
        <div className="mt-10 grid md:grid-cols-3 gap-4 max-w-4xl mx-auto items-stretch" role="list" aria-label="Plans">
          {PLANS.map((plan, i) => (
            <div
              key={plan.id}
              role="listitem"
              aria-label={`${plan.name}: ${plan.price} ${plan.per.replace("/", "per ")}`}
              className={`reveal card !p-0 flex flex-col overflow-hidden ${plan.best ? "!border-primary border-2" : ""}`}
              data-reveal
              style={{ "--delay": `${i * 80}ms` }}
            >
              <div className="p-6 border-b border-gray">
                <div className="flex items-center justify-between gap-2">
                  <Label>{plan.name}</Label>
                  {plan.best && <span className="font-mono text-[10px] uppercase tracking-[0.12em] px-2 py-0.5 rounded-sm bg-primary text-on-accent">Best value</span>}
                </div>
                <p className="mt-3">
                  <span className="font-mono text-4xl font-semibold text-figure">{plan.price}</span>
                  <span className="font-mono text-gray-dark"> {plan.per}</span>
                </p>
                <p className="text-sm text-gray-dark mt-1">{plan.note}</p>
              </div>
              <div className="p-6 mt-auto">
                <button onClick={signup} className={`btn w-full ${plan.best ? "" : "btn-secondary"}`}>
                  Start free trial
                </button>
              </div>
            </div>
          ))}
        </div>
        <ul className="reveal mt-8 max-w-4xl mx-auto grid sm:grid-cols-2 gap-x-8 text-[15px]" data-reveal aria-label="Included in every plan">
          {[
            "Every set calculated from your maxes",
            "Next-set highlight with smart rest timers",
            "Reverse Pyramid, UFpwrLifter, straight sets + your own formats",
            "80+ exercise library and ready-made programs",
            "Weekly schedule, deloads and 1RM test days",
            "1RM history, sets by muscle group, Big 3 tracking",
            "Two designs, any accent color, light and dark",
            "Phone, tablet and laptop, synced",
          ].map((f) => (
            <li key={f} className="flex gap-3 py-2.5 border-b border-gray">
              <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" aria-hidden /> {f}
            </li>
          ))}
        </ul>
      </Section>

      {/* Final CTA */}
      <Section className="pb-12">
        <div className="reveal rounded border border-gray bg-white px-6 py-14 md:py-20 text-center relative overflow-hidden" data-reveal style={{ boxShadow: "var(--card-shadow)" }}>
          <div aria-hidden className="absolute inset-0 lp-grid opacity-50 pointer-events-none" />
          <Label className="relative">985 / 1,000</Label>
          <h2 className="relative mt-3 text-4xl md:text-6xl leading-none tracking-tight">15 lbs to go?</h2>
          <p className="relative mt-4 text-lg md:text-xl max-w-xl mx-auto text-gray-dark">Or 400. Either way the plan is the same: show up, lift what it says, watch the number climb.</p>
          <button onClick={signup} className="relative btn mt-8 px-8 gap-2">
            Get started today <ArrowRight className="w-4 h-4" />
          </button>
        </div>
        <p className="text-sm text-gray-dark text-center mt-12">
          ©{new Date().getFullYear()} Project 1,000 ·{" "}
          <a href="/exercises" onClick={linkTo("/exercises")} className="hover:text-primary">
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
      </Section>
    </div>
  );
};

// A flat browser window around a desktop screenshot
const BrowserFrame = ({ src, alt, small = false }) => (
  <div className="rounded border border-gray bg-white overflow-hidden" style={{ boxShadow: "var(--card-shadow)" }}>
    <div className={`${small ? "h-6" : "h-8"} flex items-center gap-1.5 px-3 border-b border-gray bg-gray-light/60`} aria-hidden>
      <span className="w-2.5 h-2.5 rounded-full border border-gray" />
      <span className="w-2.5 h-2.5 rounded-full border border-gray" />
      <span className="w-2.5 h-2.5 rounded-full border border-gray" />
      {!small && <span className="ml-3 font-mono text-[11px] text-gray-dark truncate">project1000.app</span>}
    </div>
    <img src={src} alt={alt} loading="lazy" className="block w-full" />
  </div>
);

export default LandingPage;
