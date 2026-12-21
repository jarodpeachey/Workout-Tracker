import { useEffect, useRef, useState } from "react";

/**
 * Whether a `position: sticky` element is stuck at its `top` right now (scrolled to it).
 * Returns [ref, stuck]. Sticky bars use it to get a solid background only once they
 * sit over content (before that, a background would show as a box on the page).
 */
const useStuck = () => {
  const ref = useRef(null);
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    const check = () => {
      const el = ref.current;
      if (!el) return;
      const top = parseFloat(getComputedStyle(el).top) || 0;
      setStuck(window.scrollY > 0 && el.getBoundingClientRect().top <= top + 1);
    };
    check();
    window.addEventListener("scroll", check, { passive: true });
    window.addEventListener("resize", check);
    return () => {
      window.removeEventListener("scroll", check);
      window.removeEventListener("resize", check);
    };
  }, []);
  return [ref, stuck];
};

export default useStuck;
