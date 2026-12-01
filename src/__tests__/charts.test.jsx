// 1RM lines mark every value jump with a dot (and nothing where the value held).
import { describe, it, expect, afterEach } from "vitest";
import React from "react";
import { render, cleanup, fireEvent } from "@testing-library/react";
import HistoryChart from "../components/HistoryChart";
import Sparkline from "../components/Sparkline";

const pts = [200, 200, 210, 225, 225, 230].map((value, i) => ({ value, at: new Date(2026, 5, 1 + i * 14).toISOString() }));
const jumpIdx = (c) => [...c.querySelectorAll("[data-jump]")].map((e) => Number(e.getAttribute("data-jump")));

afterEach(cleanup);

describe("1RM jump dots", () => {
  it("history chart: a dot at the start and at every change, none where it held", () => {
    const { container } = render(<HistoryChart points={pts} format={(v) => `${v} lbs`} />);
    expect(jumpIdx(container)).toEqual([0, 2, 3, 5]);
  });

  it("history chart tooltip shows the size of the jump", () => {
    const { container, getByText } = render(<HistoryChart points={pts} format={(v) => `${v} lbs`} />);
    const svg = container.querySelector("svg");
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 600, height: 200, right: 600, bottom: 200 });
    // Hover the third point (200 -> 210)
    const W = 600, l = 44, r = 12;
    const t = pts.map((p) => new Date(p.at).getTime());
    const x = l + ((t[2] - t[0]) / (t[5] - t[0])) * (W - l - r);
    fireEvent.mouseMove(svg, { clientX: x, clientY: 50 });
    expect(getByText("210 lbs")).toBeTruthy();
    expect(getByText(/\+\s*10 lbs/)).toBeTruthy();
  });

  it("sparkline: small dots on the jumps (the last point keeps its big end dot)", () => {
    const { container } = render(<Sparkline points={pts} />);
    expect(jumpIdx(container)).toEqual([0, 2, 3]);
  });
});
