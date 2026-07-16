import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ArticleType } from "@/lib/domain/types";

export const SOURCE_CATEGORIES = [
  "politics",
  "economy",
  "sport",
  "automotive",
  "culinary",
  "travel",
  "product",
  "news",
  "global",
] as const;

export type SourceCategory = (typeof SOURCE_CATEGORIES)[number];

export type TrustedSource = {
  name: string;
  domain: string;
  category: string;
  description: string;
};

const MAX_DOMAINS_PER_SEARCH = 60;
const registryCache = new Map<SourceCategory, TrustedSource[]>();

const CATEGORY_TERMS: Record<Exclude<SourceCategory, "news" | "global">, string[]> = {
  politics: [
    "politik", "pemerintah", "presiden", "menteri", "kabinet", "dpr", "mpr", "dpd",
    "parlemen", "pemilu", "pilkada", "partai", "kebijakan publik", "undang-undang",
    "hukum", "pengadilan", "mahkamah", "kejaksaan", "jaksa", "tersangka", "kpk",
    "korupsi", "polri", "diplomasi", "geopolitik", "ham",
  ],
  economy: [
    "ekonomi", "bisnis", "keuangan", "bank", "inflasi", "suku bunga", "rupiah", "pajak",
    "apbn", "pdb", "saham", "bursa", "investasi", "kredit", "pasar modal", "perusahaan",
    "ekspor", "impor", "perdagangan", "industri", "umkm", "tenaga kerja", "komoditas",
  ],
  sport: [
    "olahraga", "sepak bola", "liga", "pertandingan", "turnamen", "atlet", "timnas",
    "bulu tangkis", "badminton", "basket", "voli", "tenis", "motogp", "formula 1",
    "medali", "skor pertandingan", "piala dunia",
  ],
  automotive: [
    "otomotif", "mobil", "motor", "kendaraan", "suv", "mpv", "sedan", "sepeda motor",
    "kendaraan listrik", "mobil listrik", "baterai ev", "mesin", "transmisi", "bahan bakar",
    "dealer", "test drive", "ban mobil",
  ],
  culinary: [
    "kuliner", "makanan", "minuman", "resep", "restoran", "kafe", "chef", "masakan",
    "bahan pangan", "gizi", "nutrisi", "keamanan pangan", "kopi", "teh", "street food",
  ],
  travel: [
    "travel", "wisata", "perjalanan", "destinasi", "hotel", "resor", "resort", "penginapan",
    "itinerary", "penerbangan", "bandara", "visa", "paspor", "turis", "liburan", "atraksi",
  ],
  product: [
    "produk", "review", "ulasan", "spesifikasi", "harga", "fitur", "gadget", "laptop",
    "smartphone", "kamera", "audio", "skincare", "kosmetik", "parfum", "jam tangan",
    "perbandingan produk", "kelebihan", "kekurangan", "garansi",
  ],
};

const TOKEN_STOPWORDS = new Set([
  "yang", "dan", "atau", "dari", "dengan", "untuk", "pada", "dalam", "adalah", "sebagai",
  "serta", "oleh", "tentang", "data", "berita", "artikel", "sumber", "indonesia", "global",
]);

function normalizeDomain(rawUrl: string): string | null {
  try {
    return new URL(rawUrl).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return null;
  }
}

/** Parse only numbered source rows, so explanatory links are never allowlisted. */
export function parseTrustedSources(markdown: string): TrustedSource[] {
  const sources: TrustedSource[] = [];
  const seen = new Set<string>();
  const rowPattern = /^\|\s*\d+\s*\|\s*([^|]+?)\s*\|\s*\[[^\]]+\]\((https?:\/\/[^)]+)\)\s*\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/;

  for (const line of markdown.split(/\r?\n/)) {
    const match = line.match(rowPattern);
    if (!match) continue;
    const domain = normalizeDomain(match[2]);
    if (!domain || seen.has(domain)) continue;
    seen.add(domain);
    sources.push({
      name: match[1].trim(),
      domain,
      category: match[3].trim(),
      description: match[4].trim(),
    });
  }

  return sources;
}

export function loadTrustedSources(category: SourceCategory): TrustedSource[] {
  const cached = registryCache.get(category);
  if (cached) return cached;

  try {
    const markdown = readFileSync(
      join(process.cwd(), "src", "sources", `${category}.md`),
      "utf8",
    );
    const sources = parseTrustedSources(markdown);
    registryCache.set(category, sources);
    return sources;
  } catch {
    registryCache.set(category, []);
    return [];
  }
}

function occurrences(text: string, term: string): number {
  let count = 0;
  let from = 0;
  while ((from = text.indexOf(term, from)) !== -1) {
    count += 1;
    from += term.length;
  }
  return count;
}

export function inferSourceCategory(
  articleType: ArticleType,
  text: string,
): SourceCategory {
  const normalized = text.toLocaleLowerCase("id-ID");
  let best: { category: SourceCategory; score: number } = {
    category: articleType === "review" ? "product" : articleType === "news" ? "news" : "global",
    score: 0,
  };

  for (const [category, terms] of Object.entries(CATEGORY_TERMS) as Array<
    [Exclude<SourceCategory, "news" | "global">, string[]]
  >) {
    const score = terms.reduce((total, term) => {
      const weight = term.includes(" ") ? 3 : 1;
      return total + occurrences(normalized, term) * weight;
    }, 0);
    if (score > best.score) best = { category, score };
  }

  // Review artikel tetap memakai daftar produk saat sinyal niche lain terlalu lemah.
  if (articleType === "review" && best.score < 2) return "product";
  return best.category;
}

function queryTokens(query: string): string[] {
  return [...new Set(
    query
      .toLocaleLowerCase("id-ID")
      .split(/[^\p{L}\p{N}]+/u)
      .filter((token) => token.length >= 4 && !TOKEN_STOPWORDS.has(token)),
  )];
}

/** Rank large registries before sending Tavily's include_domains filter. */
export function selectDomainsForQuery(
  sources: TrustedSource[],
  query: string,
  limit = MAX_DOMAINS_PER_SEARCH,
): string[] {
  const tokens = queryTokens(query);
  return sources
    .map((source, index) => {
      const haystack = `${source.name} ${source.category} ${source.description} ${source.domain}`
        .toLocaleLowerCase("id-ID");
      const relevance = tokens.reduce(
        (score, token) => score + (haystack.includes(token) ? 1 : 0),
        0,
      );
      return { source, index, relevance };
    })
    .sort((a, b) => b.relevance - a.relevance || a.index - b.index)
    .slice(0, Math.max(0, Math.min(limit, MAX_DOMAINS_PER_SEARCH)))
    .map(({ source }) => source.domain);
}

export function getSourceDomainPlan(
  articleType: ArticleType,
  articleText: string,
  query: string,
): { category: SourceCategory; primary: string[]; fallback: string[] } {
  const category = inferSourceCategory(articleType, `${articleText}\n${query}`);
  const global = selectDomainsForQuery(loadTrustedSources("global"), query);
  if (category === "global") {
    return { category, primary: global, fallback: [] };
  }
  const primary = selectDomainsForQuery(loadTrustedSources(category), query);
  return { category, primary, fallback: global };
}

/** Execute the niche query first and consult global domains only on no results. */
export async function searchWithDomainFallback<T>(
  primaryDomains: string[],
  fallbackDomains: string[],
  search: (domains?: string[]) => Promise<T[]>,
): Promise<T[]> {
  if (primaryDomains.length === 0) {
    return fallbackDomains.length > 0 ? search(fallbackDomains) : search();
  }

  const primaryResults = await search(primaryDomains);
  if (primaryResults.length > 0 || fallbackDomains.length === 0) return primaryResults;
  return search(fallbackDomains);
}
