// @vitest-environment node
import { describe, it, expect } from "vitest";

describe("production build never bundles the account seed", () => {
  it("vite resolves @sandbox-seed to the empty stub outside sandbox/test", async () => {
    const { default: config } = await import("../../../vite.config.js");
    expect((await config({ mode: "production", command: "build" })).resolve.alias["@sandbox-seed"]).toMatch(/emptySeed\.json$/);
    expect((await config({ mode: "development", command: "serve" })).resolve.alias["@sandbox-seed"]).toMatch(/emptySeed\.json$/);
  });
});
