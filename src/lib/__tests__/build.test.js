// @vitest-environment node
import { describe, it, expect } from "vitest";

describe("production build never bundles the account seed", () => {
  it("vite resolves @sandbox-seed to the empty stub outside sandbox/test", async () => {
    const { default: config } = await import("../../../vite.config.js");
    expect(config({ mode: "production" }).resolve.alias["@sandbox-seed"]).toMatch(/emptySeed\.json$/);
    expect(config({ mode: "development" }).resolve.alias["@sandbox-seed"]).toMatch(/emptySeed\.json$/);
  });
});
