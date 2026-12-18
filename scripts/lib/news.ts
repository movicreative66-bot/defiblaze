/**
 * Important world news of a day, from English Wikipedia's "Current events" portal: editors list the notable events of
 * each day with a source link. Free, and the text is CC BY-SA 4.0 (commercial use allowed with attribution and a link
 * to the license). The Spanish portal no longer keeps a list per day (checked on 2026-12-18).
 * Page: https://en.wikipedia.org/wiki/Portal:Current_events/2026_December_17
 * API:  https://en.wikipedia.org/w/api.php?action=parse&page=<title>&prop=wikitext&format=json&formatversion=2
 */
export interface NewsItem {
  category: string;
  text: string;
  sourceUrl: string | null;
  sourceName: string | null;
}

/** Categories in the order they are picked; sports, arts and culture are left out. */
export const NEWS_PRIORITY = [
  "Business and economy",
  "International relations",
  "Politics and elections",
  "Armed conflicts and attacks",
  "Disasters and accidents",
  "Science and technology",
  "Health and environment",
  "Law and crime",
];

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-07" → "Portal:Current_events/2026_December_7" */
export function newsPageTitle(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `Portal:Current_events/${y}_${MONTHS[m - 1]}_${d}`;
}

export function newsPageUrl(day: string): string {
  return `https://en.wikipedia.org/wiki/${newsPageTitle(day)}`;
}

/** Wiki markup to plain text: links keep their label, bold/italics and templates go away. */
export function plainText(s: string): string {
  return s
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "")
    .replace(/\{\{[^{}]*\}\}/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/'{2,}/g, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Every news line (a bullet with an external source link) with its category. */
export function parseCurrentEvents(wikitext: string): NewsItem[] {
  const items: NewsItem[] = [];
  let category = "";
  for (const raw of wikitext.split("\n")) {
    const line = raw.trim();
    const cat = /^'''([^']+)'''\s*$/.exec(line) ?? /^;\s*(.+)$/.exec(line);
    if (cat) {
      category = plainText(cat[1]);
      continue;
    }
    if (!line.startsWith("*") || !category) continue;
    const ext = /\[(https?:\/\/[^\s\]]+)\s*([^\]]*)\]/.exec(line);
    if (!ext) continue;
    const body = line.replace(/^\*+\s*/, "").replace(/\[https?:\/\/[^\]]*\]/g, "");
    const text = plainText(body);
    if (text.length < 25) continue;
    const name = plainText(ext[2]).replace(/^\(|\)$/g, "").trim();
    items.push({ category, text, sourceUrl: ext[1], sourceName: name || null });
  }
  return items;
}

/** Up to `max` items: the first of each priority category, then second ones, so each kind of news gets a place. */
export function pickNews(items: NewsItem[], max = 5, maxChars = 320): NewsItem[] {
  const byCat = new Map<string, NewsItem[]>();
  for (const i of items) if (NEWS_PRIORITY.includes(i.category)) byCat.set(i.category, [...(byCat.get(i.category) ?? []), i]);
  const out: NewsItem[] = [];
  for (let round = 0; out.length < max; round++) {
    let added = false;
    for (const c of NEWS_PRIORITY) {
      const it = byCat.get(c)?.[round];
      if (it && out.length < max) {
        out.push(it.text.length > maxChars ? { ...it, text: `${it.text.slice(0, maxChars - 1).replace(/\s+\S*$/, "")}…` } : it);
        added = true;
      }
    }
    if (!added) break;
  }
  return out;
}

export async function fetchNews(day: string): Promise<NewsItem[]> {
  const url = `https://en.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(newsPageTitle(day))}&prop=wikitext&format=json&formatversion=2`;
  const res = await fetch(url, { headers: { "User-Agent": "DefiBlaze (defiblaze.online)" }, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Wikipedia current events: HTTP ${res.status}`);
  const body = (await res.json()) as { parse?: { wikitext?: string }; error?: { info?: string } };
  if (!body.parse?.wikitext) throw new Error(`Wikipedia current events: ${body.error?.info ?? "no page"}`);
  return parseCurrentEvents(body.parse.wikitext);
}
