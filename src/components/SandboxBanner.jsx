import React from "react";
import { sandboxInfo, resetSandbox } from "../sandbox/fakeSupabase";

/** Always-visible reminder that sandbox mode never writes to Supabase. */
const SandboxBanner = () => {
  const info = sandboxInfo();
  return (
    <div data-sandbox-banner className="sticky top-0 z-[70] bg-black text-white text-xs px-3 py-1.5 flex items-center justify-between gap-3">
      <span>
        <strong className="text-secondary">SANDBOX</strong> · local copy{info.seedEmail ? ` of ${info.seedEmail}` : ""} · changes stay in this browser, Supabase is never touched
      </span>
      <button
        className="underline shrink-0"
        onClick={() => {
          resetSandbox();
          window.location.assign("/");
        }}
      >
        Reset
      </button>
    </div>
  );
};

export default SandboxBanner;
