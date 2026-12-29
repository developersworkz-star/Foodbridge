import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveApiBase } from "../src/lib/apiConfig.ts";

describe("resolveApiBase", () => {
  it("uses localhost only in development when nothing is configured", () => {
    expect(resolveApiBase(undefined, false)).toEqual({ url: "http://localhost:8000", ok: true });
  });
  it("refuses to fall back to localhost in a production build", () => {
    const r = resolveApiBase(undefined, true);
    expect(r.ok).toBe(false);
    expect(r.problem).toContain("VITE_API_BASE_URL");
    expect(r.problem).toContain("redeploy");
    expect(resolveApiBase("   ", true).ok).toBe(false);
  });
  it("accepts a real address and tidies it", () => {
    expect(resolveApiBase("https://foodbridge-api-r9lv.onrender.com/", true)).toEqual({ url: "https://foodbridge-api-r9lv.onrender.com", ok: true });
    expect(resolveApiBase("  https://api.example.com//  ", true).url).toBe("https://api.example.com");
  });
  it("rejects a production address that points at localhost or has no scheme", () => {
    expect(resolveApiBase("http://localhost:8000", true).ok).toBe(false);
    expect(resolveApiBase("http://127.0.0.1:8000", true).ok).toBe(false);
    expect(resolveApiBase("api.example.com", true).ok).toBe(false);
  });
  it("still allows an explicit localhost address in development", () => {
    expect(resolveApiBase("http://localhost:9000", false).ok).toBe(true);
  });
});

describe("no hard-coded local addresses in the source", () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => { const p = join(dir, f); return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(p) ? [p] : []; });
  it("only the API-config helper and the dev-only emulator wiring mention localhost", () => {
    const allowed = ["apiConfig.ts", "firebase.ts"];
    const offenders = walk("src").filter((p) => /localhost|127\.0\.0\.1/.test(readFileSync(p, "utf8")) && !allowed.some((a) => p.endsWith(a)));
    expect(offenders).toEqual([]);
  });
});
