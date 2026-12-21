import React from "react";
import { usePresence, useHeld } from "../../lib/motion";

/**
 * Content that unfolds and folds. Not rendered while closed, unless
 * `keepMounted`: then it stays in the page, hidden, keeping its state and text.
 */
const Collapse = ({ open, keepMounted = false, children }) => {
  const status = usePresence(open);
  const shown = useHeld(open, children);
  if (status === "closed" && !keepMounted) return null;
  return (
    <div className="collapse-y" data-state={status} hidden={status === "closed"}>
      <div>{keepMounted ? children : shown}</div>
    </div>
  );
};

export default Collapse;
