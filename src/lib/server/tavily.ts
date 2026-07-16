// Tavily client — URL extract + source search. PRD §8.2, §10.1.
const SEARCH_URL = "https://api.tavily.com/search";
const EXTRACT_URL = "https://api.tavily.com/extract";
const DEFAULT_TIMEOUT_MS = 20_000;
const MAX_EXTRACT_BYTES = 2_500_000;

export class TavilyError extends Error {
  constructor(
    message: string,
    readonly kind: "timeout" | "http" | "empty" | "network",
  ) {
    super(message);
    this.name = "TavilyError";
  }
}

export type TavilySearchResult = {
  title: string;
  url: string;
  content: string;
  published_date?: string;
};

async function post(url: string, body: unknown, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify(body),
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

export async function tavilyExtract(
  apiKey: string,
  url: string,
): Promise<{ rawContent: string; title?: string }> {
  let res: Response;
  try {
    res = await post(
      EXTRACT_URL,
      { api_key: apiKey, urls: [url], extract_depth: "advanced", format: "markdown" },
      DEFAULT_TIMEOUT_MS,
    );
  } catch (err) {
    if ((err as Error)?.name === "AbortError")
      throw new TavilyError("Tavily timeout", "timeout");
    throw new TavilyError("Tavily network error", "network");
  }
  if (!res.ok) throw new TavilyError(`Tavily HTTP ${res.status}`, "http");
  const data = await res.json();
  const first = data?.results?.[0];
  const rawContent: string = first?.raw_content ?? first?.content ?? "";
  if (!rawContent || rawContent.length < 40) {
    throw new TavilyError("Konten tidak dapat diekstrak", "empty");
  }
  if (rawContent.length > MAX_EXTRACT_BYTES) {
    throw new TavilyError("Konten terlalu besar", "http");
  }
  return { rawContent, title: first?.title };
}

export async function tavilySearch(
  apiKey: string,
  query: string,
  topic: "news" | "general",
  options: { includeDomains?: string[] } = {},
): Promise<TavilySearchResult[]> {
  let res: Response;
  try {
    res = await post(
      SEARCH_URL,
      {
        api_key: apiKey,
        query,
        topic,
        max_results: 5,
        search_depth: "advanced",
        ...(options.includeDomains?.length
          ? { include_domains: options.includeDomains.slice(0, 300) }
          : {}),
      },
      DEFAULT_TIMEOUT_MS,
    );
  } catch (err) {
    if ((err as Error)?.name === "AbortError")
      throw new TavilyError("Tavily timeout", "timeout");
    throw new TavilyError("Tavily network error", "network");
  }
  if (!res.ok) throw new TavilyError(`Tavily HTTP ${res.status}`, "http");
  const data = await res.json();
  const results: TavilySearchResult[] = Array.isArray(data?.results)
    ? data.results.slice(0, 5)
    : [];
  return results;
}
