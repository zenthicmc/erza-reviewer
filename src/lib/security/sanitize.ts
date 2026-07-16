// Safe import parser — converts Tavily Markdown or HTML into the compatible
// rich ArticleBlock model. Raw source HTML is never rendered in the client.
import type {
  ArticleBlock,
  InlineContent,
  TableCell,
  TextMark,
} from "@/lib/domain/types";
import { shortId } from "@/lib/text/blocks";

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&apos;": "'",
  "&nbsp;": " ",
  "&mdash;": "—",
  "&ndash;": "–",
  "&hellip;": "…",
};

function decodeEntities(value: string): string {
  return value
    .replace(/&#(\d+);/g, (_, decimal) => String.fromCodePoint(Number(decimal)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&[a-z]+;/gi, (entity) => ENTITIES[entity.toLowerCase()] ?? entity);
}

function safeHttpUrl(value: string): string | undefined {
  try {
    const url = new URL(decodeEntities(value.trim()));
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function stripDangerousHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style|noscript|template|svg|iframe|object|embed)[\s\S]*?<\/\1>/gi, " ");
}

/** Remove markup entirely for metadata and fallback extraction. */
export function stripToText(html: string): string {
  return decodeEntities(stripDangerousHtml(html).replace(/<[^>]+>/g, " "))
    .replace(/[ \t ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function extractOpenGraphTitle(input: string): string | undefined {
  const patterns = [
    /<meta\b[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["'][^>]*>/i,
    /<meta\b[^>]*content=["']([^"']+)["'][^>]*property=["']og:title["'][^>]*>/i,
  ];
  for (const pattern of patterns) {
    const value = input.match(pattern)?.[1];
    if (value) return decodeEntities(value).trim();
  }
  return undefined;
}

export function extractDocumentTitle(input: string): string | undefined {
  const value = input.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  return value ? stripToText(value) : undefined;
}

function mergeInline(nodes: InlineContent[]): InlineContent[] {
  const result: InlineContent[] = [];
  for (const node of nodes) {
    if (!node.text) continue;
    const previous = result[result.length - 1];
    const sameMarks = JSON.stringify(previous?.marks ?? []) === JSON.stringify(node.marks ?? []);
    if (previous && sameMarks && previous.href === node.href) previous.text += node.text;
    else result.push({ ...node, marks: node.marks?.length ? node.marks : undefined });
  }
  return result;
}

function inlineNode(text: string, mark?: TextMark, href?: string): InlineContent {
  return { text: decodeEntities(text), marks: mark ? [mark] : undefined, href };
}

/** Conservative inline Markdown parser for the marks supported by the editor. */
export function parseInlineMarkdown(value: string): InlineContent[] {
  const input = value.trim();
  if (!input) return [];
  const token = /(\[([^\]]+)\]\(([^)\s]+)\)|\*\*([^*]+)\*\*|__([^_]+)__|~~([^~]+)~~|`([^`]+)`|<u>([\s\S]*?)<\/u>|\*([^*\n]+)\*|_([^_\n]+)_)/gi;
  const nodes: InlineContent[] = [];
  let cursor = 0;
  for (let match = token.exec(input); match; match = token.exec(input)) {
    if (match.index > cursor) nodes.push(inlineNode(input.slice(cursor, match.index)));
    if (match[2] !== undefined) {
      const href = safeHttpUrl(match[3]);
      nodes.push(inlineNode(match[2], undefined, href));
    } else if (match[4] !== undefined || match[5] !== undefined) {
      nodes.push(inlineNode(match[4] ?? match[5], "bold"));
    } else if (match[6] !== undefined) {
      nodes.push(inlineNode(match[6], "strikethrough"));
    } else if (match[7] !== undefined) {
      nodes.push(inlineNode(match[7], "code"));
    } else if (match[8] !== undefined) {
      nodes.push(inlineNode(match[8], "underline"));
    } else {
      nodes.push(inlineNode(match[9] ?? match[10], "italic"));
    }
    cursor = match.index + match[0].length;
  }
  if (cursor < input.length) nodes.push(inlineNode(input.slice(cursor)));
  return mergeInline(nodes);
}

function inlineHtmlToMarkdown(value: string): string {
  return decodeEntities(
    stripDangerousHtml(value)
      .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
      .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
      .replace(/<u\b[^>]*>([\s\S]*?)<\/u>/gi, "<u>$1</u>")
      .replace(/<(s|del|strike)\b[^>]*>([\s\S]*?)<\/\1>/gi, "~~$2~~")
      .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
      .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => {
        const safe = safeHttpUrl(href);
        return safe ? `[${stripToText(label)}](${safe})` : stripToText(label);
      })
      .replace(/<br\s*\/?\s*>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  ).replace(/[ \t ]+/g, " ").trim();
}

function parseHtmlTable(tableHtml: string): ArticleBlock | null {
  const rows: TableCell[][] = [];
  for (const rowMatch of tableHtml.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const row: TableCell[] = [];
    for (const cellMatch of rowMatch[1].matchAll(/<(th|td)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
      const attrs = cellMatch[2];
      const markdown = inlineHtmlToMarkdown(cellMatch[3]);
      const content = parseInlineMarkdown(markdown);
      const colspan = Number(attrs.match(/colspan=["']?(\d+)/i)?.[1] ?? 1);
      const rowspan = Number(attrs.match(/rowspan=["']?(\d+)/i)?.[1] ?? 1);
      row.push({
        kind: cellMatch[1].toLowerCase() === "th" ? "header" : "data",
        text: content.map((node) => node.text).join(""),
        content,
        colspan: colspan > 1 ? colspan : undefined,
        rowspan: rowspan > 1 ? rowspan : undefined,
      });
    }
    if (row.length) rows.push(row);
  }
  if (!rows.length) return null;
  return {
    id: shortId("b"),
    type: "table",
    text: rows.map((row) => row.map((cell) => cell.text).join("\t")).join("\n"),
    rows,
  };
}

function htmlToMarkdownAndTables(html: string): { markdown: string; tables: Map<string, ArticleBlock> } {
  const tables = new Map<string, ArticleBlock>();
  let tableIndex = 0;
  let work = stripDangerousHtml(html).replace(/<table\b[^>]*>[\s\S]*?<\/table>/gi, (tableHtml) => {
    const block = parseHtmlTable(tableHtml);
    if (!block) return `\n${stripToText(tableHtml)}\n`;
    const token = `ERZA_TABLE_${tableIndex++}`;
    tables.set(token, block);
    return `\n\n${token}\n\n`;
  });

  work = work
    .replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level, inner) => `\n\n${"#".repeat(Number(level))} ${inlineHtmlToMarkdown(inner)}\n\n`)
    .replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_match: string, inner: string) => {
      let index = 0;
      return `\n\n${Array.from(inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi))
        .map((item) => `${++index}. ${inlineHtmlToMarkdown(item[1])}`)
        .join("\n")}\n\n`;
    })
    .replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_match: string, inner: string) =>
      `\n\n${Array.from(inner.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/gi))
        .map((item) => `- ${inlineHtmlToMarkdown(item[1])}`)
        .join("\n")}\n\n`,
    )
    .replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => `\n\n> ${inlineHtmlToMarkdown(inner)}\n\n`)
    .replace(/<hr\b[^>]*>/gi, "\n\n---\n\n")
    .replace(/<(p|div|section|article)\b[^>]*>/gi, "\n")
    .replace(/<\/(p|div|section|article)>/gi, "\n")
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<u\b[^>]*>([\s\S]*?)<\/u>/gi, "<u>$1</u>")
    .replace(/<(s|del|strike)\b[^>]*>([\s\S]*?)<\/\1>/gi, "~~$2~~")
    .replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, "`$1`")
    .replace(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, label) => {
      const safe = safeHttpUrl(href);
      return safe ? `[${stripToText(label)}](${safe})` : stripToText(label);
    })
    .replace(/<[^>]+>/g, " ");

  return { markdown: decodeEntities(work), tables };
}

function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function isTableDivider(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 1 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function tableFromMarkdown(lines: string[], start: number): { block: ArticleBlock; next: number } | null {
  if (start + 1 >= lines.length || !lines[start].includes("|") || !isTableDivider(lines[start + 1])) return null;
  const header = splitTableRow(lines[start]);
  const rows: TableCell[][] = [
    header.map((cell) => ({ kind: "header", text: parseInlineMarkdown(cell).map((node) => node.text).join(""), content: parseInlineMarkdown(cell) })),
  ];
  let index = start + 2;
  while (index < lines.length && lines[index].includes("|") && lines[index].trim()) {
    const cells = splitTableRow(lines[index]);
    rows.push(
      cells.map((cell) => {
        const content = parseInlineMarkdown(cell);
        return { kind: "data", text: content.map((node) => node.text).join(""), content };
      }),
    );
    index += 1;
  }
  return {
    block: {
      id: shortId("b"),
      type: "table",
      text: rows.map((row) => row.map((cell) => cell.text).join("\t")).join("\n"),
      rows,
    },
    next: index,
  };
}

export type ImportedContent = {
  blocks: ArticleBlock[];
  warnings: string[];
  sourceFormat: "html" | "markdown" | "unknown";
};

/** Parse imported HTML or Markdown while retaining supported rich formatting. */
export function parseImportedContent(input: string): ImportedContent {
  const looksHtml = /<\/?(?:html|body|article|p|h[1-6]|table|ul|ol|blockquote)\b/i.test(input);
  const converted = looksHtml
    ? htmlToMarkdownAndTables(input)
    : { markdown: input, tables: new Map<string, ArticleBlock>() };
  const lines = converted.markdown.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ArticleBlock[] = [];
  const warnings: string[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    const value = paragraph.join(" ").replace(/\s+/g, " ").trim();
    paragraph = [];
    if (!value) return;
    const content = parseInlineMarkdown(value);
    blocks.push({ id: shortId("b"), type: "paragraph", text: content.map((node) => node.text).join(""), content });
  };

  for (let i = 0; i < lines.length; ) {
    const line = lines[i].trim();
    if (!line) {
      flushParagraph();
      i += 1;
      continue;
    }
    const embeddedTable = converted.tables.get(line);
    if (embeddedTable) {
      flushParagraph();
      blocks.push(embeddedTable);
      i += 1;
      continue;
    }
    const markdownTable = tableFromMarkdown(lines, i);
    if (markdownTable) {
      flushParagraph();
      blocks.push(markdownTable.block);
      i = markdownTable.next;
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      const content = parseInlineMarkdown(heading[2]);
      blocks.push({
        id: shortId("b"),
        type: "heading",
        level: heading[1].length as 1 | 2 | 3 | 4 | 5 | 6,
        text: content.map((node) => node.text).join(""),
        content,
      });
      i += 1;
      continue;
    }
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {
      flushParagraph();
      blocks.push({ id: shortId("b"), type: "horizontalRule", text: "" });
      i += 1;
      continue;
    }
    const quote = line.match(/^>\s?(.+)$/);
    if (quote) {
      flushParagraph();
      const content = parseInlineMarkdown(quote[1]);
      blocks.push({ id: shortId("b"), type: "quote", text: content.map((node) => node.text).join(""), content });
      i += 1;
      continue;
    }
    const list = line.match(/^([-+*]|\d+[.)])\s+(.+)$/);
    if (list) {
      flushParagraph();
      const ordered = /^\d/.test(list[1]);
      const items: InlineContent[][] = [];
      while (i < lines.length) {
        const item = lines[i].trim().match(/^([-+*]|\d+[.)])\s+(.+)$/);
        if (!item || /^\d/.test(item[1]) !== ordered) break;
        items.push(parseInlineMarkdown(item[2]));
        i += 1;
      }
      blocks.push({
        id: shortId("b"),
        type: "list",
        ordered,
        text: items.map((item) => item.map((node) => node.text).join("")).join("\n"),
        items,
      });
      continue;
    }
    paragraph.push(line);
    i += 1;
  }
  flushParagraph();

  if (!blocks.length && input.trim()) warnings.push("Struktur sumber tidak dapat dipulihkan; konten dipertahankan sebagai teks biasa.");
  return { blocks, warnings, sourceFormat: looksHtml ? "html" : "markdown" };
}

/** Backwards-compatible alias used by existing URL import code/tests. */
export function htmlToBlocks(input: string): ArticleBlock[] {
  return parseImportedContent(input).blocks;
}
