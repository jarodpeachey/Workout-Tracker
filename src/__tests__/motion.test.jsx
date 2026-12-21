// The shared motion pieces. Test runs have no layout, so motion is off unless a test turns it on.
import { describe, it, expect, afterEach, vi } from "vitest";
import React from "react";
import { render, screen, cleanup, act } from "@testing-library/react";
import Glide from "../components/motion/Glide";
import Collapse from "../components/motion/Collapse";
import Modal from "../components/Modal";
import fs from "fs";
import path from "path";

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
    expect(thumb.style.left).toBe("0px");
    rerender(<Tabs on="B" />);
    expect(thumb.style.left).toBe("80px");
    rerender(<Tabs on="none" />);
    expect(screen.getByRole("tablist").hasAttribute("data-glide")).toBe(false);
  });

  it("the slide never reaches past either tab, both ways", () => {
    motionOn();
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(80);
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function () {
      return { A: 0, B: 80, C: 160 }[this.textContent] ?? 0;
    });
    const trips = [];
    const times = [];
    HTMLElement.prototype.animate = function (frames, opts) {
      trips.push(frames);
      times.push(opts.duration);
      return { cancel() {} };
    };
    const Tabs = ({ on }) => (
      <Glide role="tablist">
        {["A", "B", "C"].map((t) => <button key={t} role="tab" aria-selected={on === t}>{t}</button>)}
      </Glide>
    );
    const { rerender } = render(<Tabs on="A" />);
    rerender(<Tabs on="C" />); // left to right
    rerender(<Tabs on="A" />); // right to left
    delete HTMLElement.prototype.animate;
    expect(trips).toHaveLength(2);
    expect(times).toEqual([300, 300]); // the gooey trip takes 0.3s
    for (const frames of trips) {
      for (const f of frames) {
        const l = parseFloat(f.left);
        const r = l + parseFloat(f.width);
        expect(l).toBeGreaterThanOrEqual(0);
        expect(r).toBeLessThanOrEqual(240);
        // moved by left/width only: a transform move runs ahead of the width on phones
        expect(f.transform).not.toMatch(/translate/);
      }
    }
  });

  it("Retro: no goo, the pill just slides over in 0.2s", () => {
    motionOn();
    document.documentElement.dataset.design = "retro";
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(80);
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function () {
      return this.textContent === "B" ? 80 : 0;
    });
    const trips = [];
    HTMLElement.prototype.animate = function (frames, opts) {
      trips.push({ frames, opts });
      return { cancel() {} };
    };
    const Tabs = ({ on }) => (
      <Glide role="tablist">
        {["A", "B"].map((t) => <button key={t} role="tab" aria-selected={on === t}>{t}</button>)}
      </Glide>
    );
    const { rerender } = render(<Tabs on="A" />);
    rerender(<Tabs on="B" />);
    delete HTMLElement.prototype.animate;
    delete document.documentElement.dataset.design;
    expect(trips).toHaveLength(1);
    expect(trips[0].opts.duration).toBe(200);
    expect(trips[0].frames).toEqual([
      { left: "0px", top: "0px", width: "80px" },
      { left: "80px", top: "0px", width: "80px" },
    ]);
  });

  it("ink: labels the pill passes over turn white, clipped to the pill's own frames", () => {
    motionOn();
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(80);
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(50);
    vi.spyOn(HTMLElement.prototype, "offsetLeft", "get").mockImplementation(function () {
      return { A: 0, B: 80, C: 160 }[this.textContent] ?? 0;
    });
    const runs = [];
    HTMLElement.prototype.animate = function (frames, opts) {
      runs.push({ ink: this.classList.contains("glide-ink"), frames, opts });
      return { cancel() {} };
    };
    const Tabs = ({ on }) => (
      <Glide role="tablist" ink>
        {["A", "B", "C"].map((t) => <button key={t} role="tab" aria-selected={on === t}>{t}</button>)}
      </Glide>
    );
    const { rerender, container } = render(<Tabs on="A" />);
    const ink = container.querySelector(".glide-ink");
    expect(ink.getAttribute("aria-hidden")).toBe("true");
    expect(ink.style.clipPath).toBe("inset(0px calc(100% - 80px) calc(100% - 50px) 0px)");
    rerender(<Tabs on="C" />);
    delete HTMLElement.prototype.animate;
    const [pill, white] = runs;
    expect(white.ink).toBe(true);
    expect(white.opts).toEqual(pill.opts); // same timing
    expect(white.frames).toHaveLength(pill.frames.length); // same frames
    // Each clip is the pill's box (squashed a touch by its scaleY), never wider
    pill.frames.forEach((f, i) => {
      const [, l] = /inset\([^ ]+ calc\(100% - ([\d.]+)px\)/.exec(white.frames[i].clipPath);
      expect(Number(l)).toBeCloseTo(parseFloat(f.left) + parseFloat(f.width), 5);
      expect(white.frames[i].offset).toBe(f.offset);
    });
    expect(white.frames.at(-1).clipPath).toBe("inset(0px calc(100% - 240px) calc(100% - 50px) 160px)");
  });

  it("fade transition: every tab's new content fades in over 0.3s, easing in and out", () => {
    const css = fs.readFileSync(path.resolve(__dirname, "../styles/motion.css"), "utf8");
    expect(css).toMatch(/--dur-swap: 300ms/);
    expect(css).toMatch(/\.fade-swap \{ animation: fade-in var\(--dur-swap\) ease-in-out backwards; \}/);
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
