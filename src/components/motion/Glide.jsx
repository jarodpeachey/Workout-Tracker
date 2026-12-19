import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef } from "react";

const ACTIVE = '[aria-selected="true"], [aria-checked="true"], [aria-pressed="true"], .nav-active';

/**
 * A row of tabs, pills or nav links whose selected background glides to the new one.
 * Put the buttons directly inside, one of them selected (aria-selected, aria-checked,
 * aria-pressed or .nav-active), styled with .chip-active. For pick-one groups only.
 * thumb: "chip" (accent) | "soft" (white, on a gray track) | "nav" (a bar on the edge).
 */
const Glide = forwardRef(({ as: Tag = "div", thumb = "chip", className = "", children, ...rest }, ref) => {
  const box = useRef(null);
  const mark = useRef(null);
  const last = useRef({ key: "", el: null });
  useImperativeHandle(ref, () => box.current);

  const place = useCallback((glide) => {
    const track = box.current;
    const pill = mark.current;
    if (!track || !pill) return;
    const el = [...track.children].find((c) => c !== pill && c.matches(ACTIVE));
    if (!el || !el.offsetWidth) {
      // Nothing selected, or not laid out: the button's own .chip-active style shows
      delete track.dataset.glide;
      last.current = { key: "", el: null };
      return;
    }
    const key = [el.offsetLeft, el.offsetTop, el.offsetWidth, el.offsetHeight].join();
    if (key === last.current.key) return;
    const first = !last.current.key;
    if (first || !glide) pill.style.transition = "none";
    pill.style.transform = `translate(${el.offsetLeft}px, ${el.offsetTop}px)`;
    pill.style.width = `${el.offsetWidth}px`;
    pill.style.height = `${el.offsetHeight}px`;
    track.dataset.glide = "";
    if (first || !glide) {
      void pill.offsetWidth; // apply the jump before transitions come back
      pill.style.transition = "";
    }
    // Keep the selected one in view in a row that scrolls sideways
    if (el !== last.current.el && track.scrollWidth > track.clientWidth) {
      track.scrollTo?.({ left: el.offsetLeft - (track.clientWidth - el.offsetWidth) / 2, behavior: first ? "auto" : "smooth" });
    }
    last.current = { key, el };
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
    </Tag>
  );
});
Glide.displayName = "Glide";

export default Glide;
