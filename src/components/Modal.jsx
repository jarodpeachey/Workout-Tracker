import React from "react";
import { createPortal } from "react-dom";
import { usePresence, useHeld } from "../lib/motion";

/** A centered question or message. Fades out with what it was showing. */
const Modal = ({ isOpen, ...props }) => {
  const status = usePresence(!!isOpen);
  const shown = useHeld(!!isOpen, props);
  return status === "closed" ? null : <ModalCard {...shown} status={status} />;
};

const ModalCard = ({
  status,
  onClose,
  onConfirm,
  title = "Whoops! You can't do that",
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  extraText, // A second choice, between confirm and cancel
  onExtra,
  variant = "primary", // "primary" or "danger"
  danger = false,
  children, // Allow custom content
  confirmDisabled = false, // Allow disabling confirm button
}) => {
  // Portal to <body>: a parent with backdrop-filter (the glass header) would
  // otherwise trap this fixed overlay inside itself instead of the screen.
  return createPortal(
    <div
      // Layers: nav 50 · guide 55 · live view 80 · rest timer 85 · sheets 90 · modals 95
      data-state={status}
      aria-hidden={status === "closing" || undefined}
      className="overlay fixed inset-0 z-[95] flex items-center justify-center p-4 backdrop-blur-[2px]"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.6)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title || undefined}
        className="card max-w-md w-full p-6 text-center max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {title && <h3 className="mb-4">{title}</h3>}
        {children ? children : <p className="text-gray-dark mb-6">{message}</p>}
        <div className="flex flex-col gap-3 w-full">
          <button
            onClick={onConfirm}
            disabled={confirmDisabled}
            className={`btn ${danger || variant === "danger" ? "text-on-accent border-danger" : ""}`}
            style={
              danger || variant === "danger"
                ? { background: "var(--danger-gradient)" }
                : {}
            }
          >
            {confirmText}
          </button>
          {extraText && (
            <button onClick={onExtra} disabled={confirmDisabled} className="btn btn-secondary">
              {extraText}
            </button>
          )}
          {cancelText && (
            <button onClick={onClose} className="btn btn-secondary">
              {cancelText}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

export default Modal;
