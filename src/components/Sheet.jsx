import React, { useEffect } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { usePresence, useHeld } from "../lib/motion";

/** A centered panel on every screen size, rendered at <body> (see Modal). */
const Sheet = ({ open, onClose, wide = false, ...content }) => {
  const status = usePresence(open);
  const { title, children, footer } = useHeld(open, content);
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose?.();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (status === "closed") return null;
  return createPortal(
    <div data-state={status} aria-hidden={status === "closing" || undefined} className="overlay fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 backdrop-blur-[2px]" style={{ background: "rgba(0,0,0,0.6)" }} onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`bg-white w-full ${wide ? "max-w-2xl" : "max-w-lg"} rounded-xl border border-gray shadow-2xl flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh]`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-light">
          <h3 className="text-lg">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="p-2 -mr-2 rounded-btn hover:bg-gray-light">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="px-5 py-4 border-t border-gray-light">{footer}</div>}
      </div>
    </div>,
    document.body
  );
};

export default Sheet;
