import React, { useEffect, useId, useRef, useState } from "react";
import { Info } from "lucide-react";

/**
 * A small (i) button that opens a text card under it. Closes on a tap outside or Escape.
 * label names the button for screen readers ("About 5x5 Strength"). The card spans the
 * nearest positioned parent (give the row `relative`), so it never runs off a phone screen.
 */
const InfoPopover = ({ label, children, className = "" }) => {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const id = useId();

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => {
      if (!wrap.current?.contains(e.target)) setOpen(false);
    };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);

  return (
    <span ref={wrap} className={`inline-flex ${className}`}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((o) => !o)}
        className={`p-1 -m-1 rounded-full transition-colors ${open ? "text-primary" : "text-gray-dark hover:text-black"}`}
      >
        <Info className="w-4 h-4" />
      </button>
      {open && (
        <div id={id} role="dialog" aria-label={label} className="rise-in absolute left-0 right-0 top-full -mt-1 z-30 card p-3 text-sm font-normal shadow-lg">
          {children}
        </div>
      )}
    </span>
  );
};

export default InfoPopover;
