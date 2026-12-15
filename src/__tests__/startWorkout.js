// Today's workout only starts (and sets can only be checked off) after Start.
// This switches the day view to Standard (the list) and taps Start.
import { screen, fireEvent } from "@testing-library/react";

export const startStandard = async () => {
  fireEvent.click(await screen.findByRole("radio", { name: "Standard" }, { timeout: 4000 }));
  fireEvent.click(screen.getByRole("button", { name: /^Start$/ }));
};
