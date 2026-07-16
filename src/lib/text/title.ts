import type { ArticleBlock, ImportMetadata } from "@/lib/domain/types";
import { extractDocumentTitle, extractOpenGraphTitle } from "@/lib/security/sanitize";

const PAGE_RE = /^(?:page|halaman)?\s*\d+(?:\s*(?:\/|dari|of)\s*\d+)?$/i;
const INTRO_BREAK_RE = /\s+(?=(?:Memilih|Artikel ini|Dalam artikel|Pada artikel|Jika Anda|Jika kamu|Review ini|Panduan ini|Tulisan ini)\b)/;

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function isSlugLike(value: string): boolean {
  return /^[a-z0-9]+(?:[-_][a-z0-9]+){1,}$/i.test(value.trim());
}

function validTitle(value: string | undefined): value is string {
  if (!value) return false;
  const title = normalize(value);
  if (title.length < 4 || title.length > 180) return false;
  if (PAGE_RE.test(title) || isSlugLike(title)) return false;
  if (/^(home|beranda|menu|artikel|untitled|document)$/i.test(title)) return false;
  if (/PROFESSEUR|LYC[ÉE]E\s+GUSTAVE\s+EIFFEL/i.test(title)) return false;
  return true;
}

function normalizedSlug(url: string): string {
  try {
    const pathname = new URL(url).pathname;
    const last = decodeURIComponent(pathname.split("/").filter(Boolean).pop() ?? "artikel");
    return last
      .replace(/\.[a-z0-9]{2,6}$/i, "")
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase())
      .trim() || "Artikel impor";
  } catch {
    return "Artikel impor";
  }
}

function trimSiteSuffix(title: string, url: string): string {
  let host = "";
  try {
    host = new URL(url).hostname.replace(/^www\./, "").split(".")[0].toLowerCase();
  } catch {}
  const parts = normalize(title).split(/\s+[|·]\s+|\s+[-–—]\s+/);
  if (parts.length < 2) return normalize(title);
  const suffix = parts[parts.length - 1].toLowerCase();
  if (suffix.includes(host) || suffix.split(" ").length <= 3) return parts.slice(0, -1).join(" — ").trim();
  return normalize(title);
}

export type ResolvedTitle = {
  title: string;
  titleSource: ImportMetadata["titleSource"];
  warnings: string[];
};

export function resolveUrlTitle(args: {
  rawContent: string;
  blocks: ArticleBlock[];
  tavilyTitle?: string;
  url: string;
}): ResolvedTitle {
  const h1 = args.blocks.find((block) => block.type === "heading" && block.level === 1)?.text;
  const ogTitle = extractOpenGraphTitle(args.rawContent);
  const documentTitle = extractDocumentTitle(args.rawContent) ?? args.tavilyTitle;
  const firstHeading = args.blocks.find((block) => block.type === "heading")?.text;
  const warnings: string[] = [];

  if (validTitle(h1)) {
    if (validTitle(ogTitle) && normalize(ogTitle) !== normalize(h1)) {
      warnings.push("Judul H1 berbeda dari metadata sumber; H1 digunakan.");
    }
    return { title: normalize(h1), titleSource: "h1", warnings };
  }
  if (validTitle(ogTitle)) return { title: normalize(ogTitle), titleSource: "og:title", warnings };
  if (validTitle(documentTitle)) {
    return { title: trimSiteSuffix(documentTitle, args.url), titleSource: "document_title", warnings };
  }
  if (validTitle(firstHeading)) return { title: normalize(firstHeading), titleSource: "pdf_heading", warnings };
  warnings.push("Judul sumber tidak ditemukan; judul dibuat dari slug URL dan perlu diperiksa.");
  return { title: normalizedSlug(args.url), titleSource: "url_fallback", warnings };
}

export function resolvePdfTitle(args: {
  cleanedText: string;
  blocks: ArticleBlock[];
  metadataTitle?: string;
  fileName: string;
}): ResolvedTitle {
  const warnings: string[] = [];
  if (validTitle(args.metadataTitle)) {
    return { title: normalize(args.metadataTitle), titleSource: "document_title", warnings };
  }

  // Positioned PDF extraction preserves large title lines as headings and can
  // merge a visually wrapped title. Prefer that richer signal over a raw text
  // line, which may contain only half of a multi-line title.
  const firstHeading = args.blocks.find((block) => block.type === "heading")?.text;
  if (validTitle(firstHeading)) {
    const words = normalize(firstHeading).split(" ").length;
    if (words >= 4 && words <= 30) {
      return { title: normalize(firstHeading), titleSource: "pdf_heading", warnings };
    }
  }

  const candidates = args.cleanedText
    .split(/\n+/)
    .map((line) => normalize(line))
    .filter(Boolean);
  for (const source of candidates) {
    const candidate = source.split(INTRO_BREAK_RE)[0].trim();
    const words = candidate.split(" ").length;
    if (validTitle(candidate) && words >= 4 && words <= 24) {
      return { title: candidate, titleSource: "pdf_heading", warnings };
    }
  }

  const firstBlock = args.blocks.find((block) => validTitle(block.text));
  if (firstBlock) {
    const candidate = firstBlock.text.split(INTRO_BREAK_RE)[0].trim();
    if (validTitle(candidate)) return { title: candidate, titleSource: "pdf_heading", warnings };
  }

  warnings.push("Judul PDF tidak ditemukan; nama file digunakan dan perlu diperiksa.");
  return {
    title: normalizedSlug(`https://local.invalid/${encodeURIComponent(args.fileName)}`),
    titleSource: "url_fallback",
    warnings,
  };
}

export function removeDuplicateTitle(blocks: ArticleBlock[], title: string): ArticleBlock[] {
  const comparable = (value: string) =>
    value
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .trim();
  const titleWords = normalize(title).split(/\s+/).filter(Boolean);
  const titleTokens = titleWords.map(comparable).filter(Boolean);
  if (titleTokens.length === 0 || blocks.length === 0) return blocks;

  let titleCursor = 0;
  let consumedBlocks = 0;
  let remainder = "";
  const maximumLeadingBlocks = Math.min(4, blocks.length);

  for (let blockIndex = 0; blockIndex < maximumLeadingBlocks; blockIndex += 1) {
    const words = normalize(blocks[blockIndex].text).split(/\s+/).filter(Boolean);
    let wordIndex = 0;
    for (; wordIndex < words.length && titleCursor < titleTokens.length; wordIndex += 1) {
      if (comparable(words[wordIndex]) !== titleTokens[titleCursor]) return blocks;
      titleCursor += 1;
    }
    consumedBlocks = blockIndex + 1;
    if (titleCursor === titleTokens.length) {
      remainder = words.slice(wordIndex).join(" ");
      break;
    }
  }

  if (titleCursor !== titleTokens.length) return blocks;
  const result = blocks.slice(consumedBlocks);
  if (remainder) {
    const source = blocks[consumedBlocks - 1];
    result.unshift({
      ...source,
      id: source.id,
      type: "paragraph",
      text: remainder,
      content: [{ text: remainder }],
      level: undefined,
    });
  }
  return result;
}
