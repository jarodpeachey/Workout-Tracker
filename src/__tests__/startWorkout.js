// Today's workout only starts (and sets can only be checked off) after Start.
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { sandboxTable } from "../sandbox/fakeSupabase";

/** Settings sections fold; this opens one by its title. */
export const openSection = async (title) =>
  fireEvent.click(await screen.findByRole("button", { name: title, expanded: false }, { timeout: 4000 }));

export const startStandard = async () => {
  fireEvent.click(await screen.findByRole("button", { name: /^Start$/ }, { timeout: 4000 }));
  // Let the started_at save land, so it can't leak into the next test after its reset
  // (accounts that don't save it, like the demo, just move on)
  await waitFor(
    () => {
      if (!sandboxTable("schedules").some((r) => r.started_at)) throw new Error("not saved yet");
    },
    { timeout: 1500 }
  ).catch(() => {});
};
