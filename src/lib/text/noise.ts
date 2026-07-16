// Import noise cleanup — strips boilerplate that Tavily Extract / PDF text
// extraction commonly carries along with the real article body: nav labels,
// share/subscribe prompts, cookie notices, page numbers, and running
// headers/footers that repeat verbatim across pages. Applied only to freshly
// imported content (URL/PDF), never to manual typing or paste inside the
// editor, so it can afford to be reasonably aggressive.
import type { ArticleBlock } from "@/lib/domain/types";

// Short, common words/phrases — only treated as noise when the ENTIRE block
// is short (avoids false positives on real sentences that happen to contain
// one of these words, e.g. "next" or "home" used mid-paragraph).
const SHORT_JUNK_PHRASES = [
  "bagikan", "share", "share this", "share artikel", "tweet", "whatsapp",
  "telegram", "follow us", "ikuti kami", "berlangganan", "subscribe",
  "subscribe now", "home", "beranda", "menu", "next", "previous",
  "sebelumnya", "selanjutnya", "kembali ke atas", "back to top",
];

// Distinctive phrases — safe to match anywhere in a block regardless of
// length, since they essentially never occur inside genuine article prose.
const STRONG_JUNK_SUBSTRINGS = [
  "baca juga", "artikel terkait", "berita terkait", "advertisement", "iklan",
  "scroll to continue", "lanjutkan membaca", "klik di sini", "click here",
  "all rights reserved", "hak cipta dilindungi", "copyright ©", "©",
  "kami menggunakan cookie", "we use cookies", "kebijakan privasi",
  "privacy policy", "terms of service", "syarat dan ketentuan",
  "download aplikasi", "install aplikasi",
];

const PAGE_NUMBER_RE = /^(?:[✦◆•|]\s*)?(page|halaman)?\s*\d{1,4}(\s*(\/|dari|of)\s*\d{1,4})?\s*(?:[✦◆•|])?$/i;
const INLINE_PAGE_FURNITURE_RE = /^.{0,220}?(?:[✦◆•|]\s*)?(?:page|halaman)?\s*\d{1,4}\s*(?:\/|dari|of)\s*\d{1,4}\s*(?:[✦◆•|])?\s*/i;
const KNOWN_DOCUMENT_HEADER_RE = /PROFESSEUR\s*:.*?LYC[ÉE]E\s+GUSTAVE\s+EIFFEL\s*/gi;

function normalize(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, " ");
}

function isJunkText(text: string): boolean {
  const norm = normalize(text);
  if (!norm) return true;
  if (PAGE_NUMBER_RE.test(norm)) return true;
  if (STRONG_JUNK_SUBSTRINGS.some((p) => norm.includes(p))) return true;
  const wordCount = norm.split(" ").length;
  if (wordCount <= 5 && SHORT_JUNK_PHRASES.some((p) => norm === p || norm.startsWith(p + " "))) {
    return true;
  }
  return false;
}

/**
 * Drop boilerplate blocks and every occurrence of short running
 * headers/footers that repeat 3+ times across the document.
 */
export function stripNoiseBlocks(blocks: ArticleBlock[]): ArticleBlock[] {
  return stripNoiseBlocksDetailed(blocks).blocks;
}

export type NoiseCleanupResult = {
  blocks: ArticleBlock[];
  removedCount: number;
  warnings: string[];
};

/**
 * Remove page furniture before paragraph reconstruction. A page marker near
 * the start of a line is treated as the boundary between a running header and
 * the real text that follows it, so the suffix is retained.
 */
export function stripDocumentFurniture(text: string): { text: string; removedCount: number } {
  let removedCount = 0;
  const cleaned = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((sourceLine) => {
      let line = sourceLine;
      const withoutKnownHeader = line.replace(KNOWN_DOCUMENT_HEADER_RE, () => {
        removedCount += 1;
        return "";
      });
      line = withoutKnownHeader;
      if (INLINE_PAGE_FURNITURE_RE.test(line)) {
        removedCount += 1;
        line = line.replace(INLINE_PAGE_FURNITURE_RE, "");
      }
      if (PAGE_NUMBER_RE.test(line.trim())) {
        removedCount += 1;
        return "";
      }
      return line;
    })
    .join("\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { text: cleaned, removedCount };
}

export function stripNoiseBlocksDetailed(blocks: ArticleBlock[]): NoiseCleanupResult {
  const counts = new Map<string, number>();
  for (const b of blocks) {
    if (b.type === "horizontalRule") continue;
    const norm = normalize(b.text);
    if (!norm) continue;
    counts.set(norm, (counts.get(norm) ?? 0) + 1);
  }

  const result: ArticleBlock[] = [];
  let removedCount = 0;
  for (const b of blocks) {
    if (b.type === "horizontalRule") {
      result.push(b);
      continue;
    }
    const norm = normalize(b.text);
    if (!norm) {
      removedCount += 1;
      continue;
    }
    if (isJunkText(b.text)) {
      removedCount += 1;
      continue;
    }
    const total = counts.get(norm) ?? 1;
    // Repeated short blocks are overwhelmingly likely to be running page
    // furniture. Remove every occurrence rather than leaving one copy.
    if (total >= 3 && (norm.length <= 180 || norm.split(" ").length <= 24)) {
      removedCount += 1;
      continue;
    }
    result.push(b);
  }
  const warnings = removedCount > 0 ? [`${removedCount} elemen noise impor dibersihkan.`] : [];
  if (blocks.length > 0 && removedCount / blocks.length > 0.4) {
    warnings.push("Banyak elemen sumber dibersihkan. Periksa kembali preview sebelum review.");
  }
  return { blocks: result, removedCount, warnings };
}
