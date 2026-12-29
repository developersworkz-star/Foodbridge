export interface ApiBase { url: string; ok: boolean; problem?: string }

/**
 * Where the API lives. Vite bakes VITE_* values in at BUILD time, so a missing value must never quietly become localhost
 * in a production build (that was the "request goes to http://localhost:8000" bug).
 */
export function resolveApiBase(raw: string | undefined, isProd: boolean): ApiBase {
  const url = (raw ?? "").trim().replace(/\/+$/, "");
  if (!url) {
    if (isProd) return { url: "", ok: false, problem: "VITE_API_BASE_URL isn't set. In Vercel, Settings, Environment Variables, add it (your Render address) and redeploy; values are baked in when the site is built." };
    return { url: "http://localhost:8000", ok: true };
  }
  if (!/^https?:\/\//i.test(url)) return { url, ok: false, problem: "VITE_API_BASE_URL must start with https:// (or http:// for local development)." };
  if (isProd && /^https?:\/\/(localhost|127\.|0\.0\.0\.0)/i.test(url)) return { url, ok: false, problem: "VITE_API_BASE_URL points at localhost in a production build. Set it to your Render address and redeploy." };
  return { url, ok: true };
}
