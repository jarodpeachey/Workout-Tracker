import React from "react";
import { usePresence, useHeld } from "../../lib/motion";

/**
 * Content that unfolds and folds. Not rendered while closed, unless
 * `keepMounted`: then it stays in the page, hidden, keeping its state and text.
 * `instant` closes it at once, with no fold (cards folding for a drag).
 */
const Collapse = ({ open, keepMounted = false, instant = false, children }) => {
  const status = usePresence(open);
  const shown = useHeld(open, children);
  if (instant && !open && !keepMounted) return null;
  if (status === "closed" && !keepMounted) return null;
  return (
    <div className="collapse-y" data-state={status} hidden={status === "closed"}>
      <div>{keepMounted ? children : shown}</div>
    </div>
  );
};

export default Collapse;
