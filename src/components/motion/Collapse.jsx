import React from "react";
import { usePresence, useHeld } from "../../lib/motion";

/** Content that unfolds and folds. Not rendered while closed. */
const Collapse = ({ open, children }) => {
  const status = usePresence(open);
  const shown = useHeld(open, children);
  if (status === "closed") return null;
  return (
    <div className="collapse-y" data-state={status}>
      <div>{shown}</div>
    </div>
  );
};

export default Collapse;
