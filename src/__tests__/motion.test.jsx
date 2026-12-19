// The shared motion pieces. Test runs have no layout, so motion is off unless a test turns it on.
import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup, act } from "@testing-library/react";
import Glide from "../components/motion/Glide";
import Collapse from "../components/motion/Collapse";
import Modal from "../components/Modal";

const motionOn = (reduced = false) => {
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(window, "matchMedia").mockReturnValue({ matches: reduced });
  vi.useFakeTimers();
};
const wait = (ms) => act(() => void vi.advanceTimersByTime(ms));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("motion", () => {
  it("the pill moves to the newly selected tab", () => {
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(80);
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function () {
      return this.textContent === "B" ? 80 : 0;
    });
    const Tabs = ({ on }) => (
      <Glide role="tablist">
        {["A", "B"].map((t) => <button key={t} role="tab" aria-selected={on === t}>{t}</button>)}
      </Glide>
    );
    const { container, rerender } = render(<Tabs on="A" />);
    const thumb = container.querySelector(".glide-thumb");
    expect(thumb.style.transform).toBe("translate(0px, 0px)");
    rerender(<Tabs on="B" />);
    expect(thumb.style.transform).toBe("translate(80px, 0px)");
    rerender(<Tabs on="none" />);
    expect(screen.getByRole("tablist").hasAttribute("data-glide")).toBe(false);
  });

  it("reduced motion: no exit, just the change", () => {
    motionOn(true);
    const { rerender } = render(<Collapse open>Body</Collapse>);
    rerender(<Collapse open={false}>Body</Collapse>);
    expect(screen.queryByText("Body")).toBeNull();
  });

  it("a closing dialog keeps its text until it's gone, and a fold finishes before it unmounts", () => {
    motionOn();
    const ui = (open) => (
      <>
        <Modal isOpen={open} title={open ? "Delete?" : ""} message="Sure" />
        <Collapse open={open}>Body</Collapse>
      </>
    );
    const { rerender } = render(ui(true));
    rerender(ui(false));
    expect(screen.getByText("Delete?")).toBeTruthy();
    expect(screen.getByText("Body")).toBeTruthy();
    wait(300);
    expect(screen.queryByText("Delete?")).toBeNull();
    expect(screen.queryByText("Body")).toBeNull();
  });
});
