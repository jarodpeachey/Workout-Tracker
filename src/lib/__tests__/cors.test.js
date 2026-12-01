// @vitest-environment node
import { describe, it, expect } from "vitest";
import { withCors, json } from "../../../netlify/functions/_shared.mjs";

const handler = withCors(async () => json(200, { ok: true }));
const req = (method, origin) => new Request("https://site.example/.netlify/functions/x", { method, headers: origin ? { origin } : {} });

describe("functions: calls from the iOS app", () => {
  it("answers the preflight from the app", async () => {
    const res = await handler(req("OPTIONS", "capacitor://localhost"));
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("capacitor://localhost");
    expect(res.headers.get("access-control-allow-headers")).toMatch(/authorization/);
  });
  it("adds CORS headers for the app, none for other sites", async () => {
    const app = await handler(req("POST", "capacitor://localhost"));
    expect(app.status).toBe(200);
    expect(app.headers.get("access-control-allow-origin")).toBe("capacitor://localhost");
    expect(await app.json()).toEqual({ ok: true });
    const other = await handler(req("POST", "https://evil.example"));
    expect(other.headers.get("access-control-allow-origin")).toBeNull();
  });
});
