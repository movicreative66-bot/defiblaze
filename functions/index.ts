import { type Ctx } from "./_types";

/**
 * GET / — server redirect to the Spanish or English home by the browser's language (Accept-Language), so search engines
 * see a redirect instead of the static language picker (out/index.html, noindex, kept as a fallback). 302 because the
 * target depends on the visitor; Vary tells caches so. Query strings (?premium=1, utm_*) are kept.
 */
export function pickLocale(acceptLanguage: string | null): "es" | "en" {
  let best: { lang: string; q: number } | null = null;
  for (const part of (acceptLanguage ?? "").split(",")) {
    const [tag, ...params] = part.trim().toLowerCase().split(";");
    const q = Number(params.find((p) => p.trim().startsWith("q="))?.split("=")[1] ?? 1);
    const lang = tag.split("-")[0];
    if ((lang === "es" || lang === "en") && Number.isFinite(q) && q > 0 && (!best || q > best.q)) best = { lang, q };
  }
  return best?.lang === "es" ? "es" : "en";
}

export function onRequestGet({ request }: Pick<Ctx, "request">): Response {
  const url = new URL(request.url);
  const target = new URL(`/${pickLocale(request.headers.get("Accept-Language"))}/${url.search}`, url);
  return new Response(null, {
    status: 302,
    headers: { Location: target.toString(), Vary: "Accept-Language", "Cache-Control": "private, max-age=0" },
  });
}
