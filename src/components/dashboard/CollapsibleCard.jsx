import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import Collapse from "../motion/Collapse";

/**
 * A home-page card with a title row that folds the rest away.
 * Open by default; your choice is remembered on this device.
 */
const CollapsibleCard = ({ id, title, icon: Icon, iconClassName = "text-primary", ariaLabel, className = "", children }) => {
  const storageKey = `p1k-card-${id}`;
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) !== "0";
    } catch {
      return true;
    }
  });
  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      localStorage.setItem(storageKey, next ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  };
  const titleId = `${id}-title`;
  const bodyId = `${id}-body`;
  return (
    <section className={`card ${className}`} {...(ariaLabel ? { "aria-label": ariaLabel } : { "aria-labelledby": titleId })}>
      {/* Accordion pattern: the heading holds the toggle */}
      <h3 id={titleId}>
        <button type="button" onClick={toggle} aria-expanded={open} aria-controls={bodyId} className="w-full flex items-center justify-between gap-3 text-left">
          <span className="flex items-center gap-2">
            {Icon && <Icon className={`w-5 h-5 ${iconClassName}`} aria-hidden />}
            {title}
          </span>
          <ChevronDown aria-hidden className={`w-5 h-5 text-gray-dark shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      </h3>
      <Collapse open={open}>
        <div id={bodyId} className="pt-4">
          {children}
        </div>
      </Collapse>
    </section>
  );
};

export default CollapsibleCard;
