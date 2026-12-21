import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { motionOff, GOO_MS, RETRO_GLIDE_MS } from "../../lib/motion";

/**
 * The pill's trip as a soft blob, in three even beats: the edge in front gets halfway
 * while the one behind waits; then the front edge arrives as the back edge gets halfway;
 * then the back edge catches up. Neither edge passes where it ends up, so the pill
 * stretches toward the new spot and settles back to its size. It flattens a touch while
 * stretched. Edges are [left, right]; y moves straight.
 */
// Each edge's trip takes SPAN of the time: ease((1 - SPAN) / SPAN) = 0.2
const SPAN = 1 / (1 + Math.acos(0.6) / Math.PI);
const gooFrames = (from, to) => {
  const dir = Math.sign(to.l - from.l) || Math.sign(to.r - from.r) || 1;
  const ease = (x) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, x))); // gentle start and stop
  const mix = (a, b, k) => a + (b - a) * k;
  const STEPS = 24;
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const t = i / STEPS;
    const front = ease(t / SPAN); // the leading edge moves first...
    const back = ease((t - (1 - SPAN)) / SPAN); // ...the trailing edge starts once it's 20% there, and is 80% there when the leading edge lands
    const [kl, kr] = dir > 0 ? [back, front] : [front, back];
    const l = mix(from.l, to.l, kl);
    const r = mix(from.r, to.r, kr);
    const y = mix(from.y, to.y, (front + back) / 2);
    const sy = 1 - 0.06 * Math.sin(Math.PI * t);
    // left/top/width move together on one thread; a transform-based move runs ahead of the
    // width on phones (compositor vs main thread), pushing the leading edge past the tab
    return { left: `${l}px`, top: `${y}px`, width: `${Math.max(0, r - l)}px`, transform: `scaleY(${sy.toFixed(3)})`, offset: t };
  });
};

const ACTIVE = '[aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], .nav-active';

/**
 * A row of tabs, pills or nav links whose selected background glides to the new one.
 * Put the buttons directly inside, one of them selected (aria-selected, aria-checked,
 * aria-pressed or .nav-active), styled with .chip-active. For pick-one groups only.
 * thumb: "chip" (accent: tabs, pills, the bottom nav) | "soft" (white, on a gray track).
 * ink: the labels turn white wherever the pill is, even ones it's only passing over.
 *   A white copy of the row sits on top, clipped to the pill's shape and moved with
 *   the same frames, so the two never drift apart. (Copies the children: keep it for
 *   small rows that don't scroll sideways: the nav, tab and pill rows.)
 */
// A pill frame ({ left, top, width, transform: scaleY }) as a clip of the whole row
const clipOf = (f, h) => {
  const sy = f.transform ? Number(/scaleY\(([\d.]+)\)/.exec(f.transform)?.[1] ?? 1) : 1;
  const top = parseFloat(f.top) + (h * (1 - sy)) / 2;
  const left = parseFloat(f.left);
  const right = left + parseFloat(f.width);
  const bottom = top + h * sy;
  return { clipPath: `inset(${top}px calc(100% - ${right}px) calc(100% - ${bottom}px) ${left}px)`, offset: f.offset };
};

const Glide = forwardRef(({ as: Tag = "div", thumb = "chip", ink = false, className = "", children, ...rest }, ref) => {
  const box = useRef(null);
  const mark = useRef(null);
  const inkRef = useRef(null);
  const last = useRef({ key: "", el: null, box: null });
  useImperativeHandle(ref, () => box.current);

  const place = useCallback((glide) => {
    const track = box.current;
    const pill = mark.current;
    if (!track || !pill) return;
    const el = [...track.children].find((c) => c !== pill && c !== inkRef.current && c.matches(ACTIVE));
    if (!el || !el.offsetWidth) {
      // Nothing selected, or not laid out: the button's own .chip-active style shows
      delete track.dataset.glide;
      last.current = { key: "", el: null, box: null };
      return;
    }
    const key = [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight].join();
    if (key === last.current.key) return;
    const first = !last.current.key;
    const prev = last.current.box;
    const spot = { l: el.offsetLeft, r: el.offsetLeft + el.offsetWidth, y: el.offsetTop };
    // Rest where it ends up; the trip there (if any) is an animation on top
    pill.style.left = `${spot.l}px`;
    pill.style.top = `${spot.y}px`;
    pill.style.width = `${el.offsetWidth}px`;
    pill.style.height = `${el.offsetHeight}px`;
    track.dataset.glide = "";
    pill.getAnimations?.().forEach((a) => a.cancel());
    const inked = inkRef.current;
    const h = el.offsetHeight;
    const at = (b) => ({ left: `${b.l}px`, top: `${b.y}px`, width: `${b.r - b.l}px` });
    if (inked) {
      inked.getAnimations?.().forEach((a) => a.cancel());
      inked.style.clipPath = clipOf(at(spot), h).clipPath;
    }
    if (glide && !first && prev && !motionOff() && pill.animate) {
      const retro = document.documentElement.dataset.design === "retro";
      // Retro: no goo, the pill just slides over in 0.2s
      const frames = retro ? [at(prev), at(spot)] : gooFrames(prev, spot);
      const timing = retro ? { duration: RETRO_GLIDE_MS, easing: "cubic-bezier(0.4, 0, 0.2, 1)" } : { duration: GOO_MS };
      pill.animate(frames, timing);
      inked?.animate?.(frames.map((f, i) => ({ ...clipOf(f, h), offset: f.offset ?? i / (frames.length - 1) })), timing);
    }
    // Keep the selected one in view in a row that scrolls sideways
    if (el !== last.current.el && track.scrollWidth > track.clientWidth) {
      track.scrollTo?.({ left: el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2, behavior: first ? "auto" : "smooth" });
    }
    last.current = { key, el, box: spot };
  }, []);

  useLayoutEffect(() => place(true));
  useEffect(() => {
    if (typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => place(false));
    ro.observe(box.current);
    document.fonts?.ready?.then(() => place(false));
    return () => ro.disconnect();
  }, [place]);

  return (
    <Tag ref={box} className={`glide ${className}`} {...rest}>
      <span ref={mark} aria-hidden="true" className={`glide-thumb glide-thumb-${thumb}`} />
      {children}
      {/* Only where things move (not with reduced motion or in test runs): at rest the selected label is white already */}
      {ink && !motionOff() && (
        <div ref={inkRef} aria-hidden="true" inert="" className={`glide-ink ${className}`}>
          {children}
        </div>
      )}
    </Tag>
  );
});
Glide.displayName = "Glide";

export default Glide;
