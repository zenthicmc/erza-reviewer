import type {
  ArticleBlock,
  InlineContent,
  TableCell,
  TextMark,
} from "@/lib/domain/types";
import { shortId } from "@/lib/text/blocks";

export type PdfLayoutSpan = {
  text: string;
  x: number;
  width: number;
  fontSize: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
};

export type PdfLayoutLine = {
  page: number;
  y: number;
  text: string;
  spans: PdfLayoutSpan[];
};

export type PdfLayoutResult = {
  blocks: ArticleBlock[];
  warnings: string[];
  detectedHeadings: number;
  detectedTables: number;
};

type PositionedCell = {
  x: number;
  right: number;
  spans: PdfLayoutSpan[];
};

const PAGE_NUMBER_RE = /^(?:[✦◆•|]\s*)?(?:(?:page|halaman)\s*)?\d{1,4}(?:\s*(?:\/|dari|of)\s*\d{1,4})?(?:\s*[✦◆•|])?$/i;
const DOCUMENT_HEADER_RE = /PROFESSEUR\s*:|LYC[ÉE]E\s+GUSTAVE\s+EIFFEL/i;
const TABLE_FIRST_COLUMN_RE = /^(?:aspek|ukuran|varian|label|kriteria|fitur|parameter|kategori|tipe|nama|indikator|komponen|item)$/i;

function normalize(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function median(values: number[]): number {
  if (values.length === 0) return 10;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function spanRight(span: PdfLayoutSpan): number {
  const estimatedWidth = span.text.length * span.fontSize * 0.45;
  return span.x + Math.max(span.width, estimatedWidth);
}

function lineFontSize(line: PdfLayoutLine): number {
  const sizes = line.spans
    .filter((span) => span.text.trim())
    .map((span) => span.fontSize);
  return median(sizes);
}

function isFurniture(line: PdfLayoutLine, repeated: ReadonlySet<string>): boolean {
  const text = normalize(line.text);
  if (!text || PAGE_NUMBER_RE.test(text) || DOCUMENT_HEADER_RE.test(text)) return true;
  return repeated.has(text.toLowerCase());
}

function lineMarks(span: PdfLayoutSpan): TextMark[] | undefined {
  const marks: TextMark[] = [];
  if (span.bold) marks.push("bold");
  if (span.italic) marks.push("italic");
  return marks.length ? marks : undefined;
}

function spansToInline(spans: PdfLayoutSpan[]): InlineContent[] {
  const sorted = [...spans].sort((a, b) => a.x - b.x);
  const hasExplicitWhitespace = sorted.some((span) => /\s/.test(span.text));
  const nonWhitespace = sorted.filter((span) => normalize(span.text));
  const characterLevel =
    nonWhitespace.length >= 2 &&
    nonWhitespace.filter((span) => [...normalize(span.text)].length <= 1).length /
      nonWhitespace.length >= 0.7;
  const result: InlineContent[] = [];
  let right = 0;
  for (const span of sorted) {
    const raw = hasExplicitWhitespace
      ? span.text.replace(/\s+/g, " ")
      : normalize(span.text);
    if (!raw) continue;
    const gap = span.x - right;
    const needsSpace =
      !hasExplicitWhitespace &&
      !characterLevel &&
      result.length > 0 &&
      gap > Math.max(0.25, span.fontSize * 0.035) &&
      !/^[,.;:!?%\])}]/.test(raw);
    const prefix = needsSpace ? " " : "";
    const text = prefix + raw;
    const marks = lineMarks(span);
    const previous = result[result.length - 1];
    if (
      previous &&
      JSON.stringify(previous.marks ?? []) === JSON.stringify(marks ?? [])
    ) {
      previous.text += text;
    } else {
      result.push({ text, marks });
    }
    right = Math.max(right, spanRight(span));
  }
  return result;
}

function appendInline(target: InlineContent[], source: InlineContent[]): void {
  if (source.length === 0) return;
  if (target.length > 0) {
    const last = target[target.length - 1];
    const first = source[0];
    const sameMarks = JSON.stringify(last.marks ?? []) === JSON.stringify(first.marks ?? []);
    const separator = /[-/]$/.test(last.text) ? "" : " ";
    if (sameMarks) {
      last.text += `${separator}${first.text}`;
      target.push(...source.slice(1));
      return;
    }
    first.text = `${separator}${first.text}`;
  }
  target.push(...source);
}

function inlineText(content: InlineContent[]): string {
  return normalize(content.map((item) => item.text).join(""));
}

/**
 * Split a visual PDF line into cells by unusually large horizontal gaps.
 * Ordinary spaces inside prose remain within one cell; gaps between table
 * columns become boundaries.
 */
function lineCells(line: PdfLayoutLine): PositionedCell[] {
  const spans = [...line.spans]
    .filter((span) => normalize(span.text))
    .sort((a, b) => a.x - b.x);
  const cells: PositionedCell[] = [];
  for (const span of spans) {
    const previous = cells[cells.length - 1];
    const gap = previous ? span.x - previous.right : 0;
    const threshold = Math.max(12, span.fontSize * 1.3);
    if (!previous || gap > threshold) {
      cells.push({ x: span.x, right: spanRight(span), spans: [span] });
    } else {
      previous.spans.push(span);
      previous.right = Math.max(previous.right, spanRight(span));
    }
  }
  return cells;
}

function cellText(cell: PositionedCell): string {
  return inlineText(spansToInline(cell.spans));
}

function isTableHeader(line: PdfLayoutLine): boolean {
  const cells = lineCells(line);
  if (cells.length < 2) return false;
  const labels = cells.map(cellText);
  if (!TABLE_FIRST_COLUMN_RE.test(labels[0])) return false;
  if (labels.some((label) => label.length > 45 || label.split(/\s+/).length > 6)) return false;
  const spread = cells[cells.length - 1].x - cells[0].x;
  // Multi-line headers may begin with only the middle labels (for example
  // "Label | Rentang Konsentrasi"), with the outer labels on the next
  // baseline. They naturally have a narrower first line.
  return spread >= 90 || (/^label$/i.test(labels[0]) && spread >= 50);
}

function headingLevel(size: number, bodySize: number): 1 | 2 | 3 {
  if (size >= bodySize * 1.55) return 1;
  if (size >= bodySize * 1.3) return 2;
  return 3;
}

function looksLikeHeading(line: PdfLayoutLine, bodySize: number): boolean {
  const text = normalize(line.text);
  if (!text || text.length > 180 || text.split(/\s+/).length > 20) return false;
  if (/[.!?;:]$/.test(text) && !/^faq\s*:?$/i.test(text)) return false;
  const size = lineFontSize(line);
  const meaningful = line.spans.filter((span) => normalize(span.text));
  const boldRatio = meaningful.length
    ? meaningful.filter((span) => span.bold).length / meaningful.length
    : 0;
  return size >= bodySize * 1.16 || (boldRatio >= 0.7 && text.split(/\s+/).length <= 14);
}

function columnAtX(span: PdfLayoutSpan, starts: number[]): number {
  // Column starts are left edges, not centers. Using the nearest start cuts
  // long values in half once their later words pass a column midpoint.
  // Assign to the last start at/before the span instead.
  const tolerance = Math.max(1.5, span.fontSize * 0.2);
  for (let index = starts.length - 1; index > 0; index -= 1) {
    if (span.x >= starts[index] - tolerance) return index;
  }
  return 0;
}

function mapLineToColumns(line: PdfLayoutLine, starts: number[]): InlineContent[][] {
  const columns = starts.map(() => [] as PdfLayoutSpan[]);
  for (const span of [...line.spans].sort((a, b) => a.x - b.x)) {
    columns[columnAtX(span, starts)].push(span);
  }
  return columns.map(spansToInline);
}

function tableText(rows: TableCell[][]): string {
  return rows.map((row) => row.map((cell) => cell.text).join("\t")).join("\n");
}

function sameTableHeader(left: TableCell[][] | undefined, right: TableCell[][] | undefined): boolean {
  const leftHeader = left?.[0];
  const rightHeader = right?.[0];
  if (!leftHeader || !rightHeader || leftHeader.length !== rightHeader.length) return false;
  return leftHeader.every(
    (cell, index) => normalize(cell.text).toLowerCase() === normalize(rightHeader[index].text).toLowerCase(),
  );
}

function mergePageTables(blocks: ArticleBlock[]): ArticleBlock[] {
  const result: ArticleBlock[] = [];
  for (const block of blocks) {
    const previous = result[result.length - 1];
    if (
      block.type === "table" &&
      previous?.type === "table" &&
      sameTableHeader(previous.rows, block.rows)
    ) {
      const rows = [...(previous.rows ?? []), ...(block.rows ?? []).slice(1)];
      result[result.length - 1] = { ...previous, rows, text: tableText(rows) };
      continue;
    }
    result.push(block);
  }
  return result;
}

function parseTable(
  lines: PdfLayoutLine[],
  start: number,
  bodySize: number,
  normalGap: number,
): { block: ArticleBlock; next: number } | null {
  const headerLine = lines[start];
  const headerLines = [headerLine];
  let headerEnd = start + 1;
  while (headerEnd < lines.length && headerLines.length < 3) {
    const candidate = lines[headerEnd];
    const previous = headerLines[headerLines.length - 1];
    const close =
      candidate.page === previous.page &&
      Math.abs(previous.y - candidate.y) <= Math.max(9, bodySize * 1.45);
    if (!close || normalize(candidate.text).length > 100) break;
    headerLines.push(candidate);
    headerEnd += 1;
  }

  const rawStarts = headerLines
    .flatMap((line) => lineCells(line).map((cell) => cell.x))
    .sort((a, b) => a - b);
  const starts: number[] = [];
  for (const x of rawStarts) {
    const previous = starts[starts.length - 1];
    if (previous === undefined || Math.abs(x - previous) > Math.max(8, bodySize)) starts.push(x);
  }
  if (starts.length < 2) return null;

  const headerColumns = starts.map(() => [] as InlineContent[]);
  for (const line of headerLines) {
    const mapped = mapLineToColumns(line, starts);
    mapped.forEach((content, column) => {
      if (inlineText(content)) appendInline(headerColumns[column], content);
    });
  }
  const header: TableCell[] = headerColumns.map((content) => ({
    kind: "header",
    text: inlineText(content),
    content,
  }));
  const rows: TableCell[][] = [header];
  let index = headerEnd;
  let previousPage = headerLine.page;
  let previousY = headerLines[headerLines.length - 1].y;
  const rowGroups: PdfLayoutLine[][] = [];
  let currentGroup: PdfLayoutLine[] = [];

  const flushGroup = () => {
    if (currentGroup.length > 0) rowGroups.push(currentGroup);
    currentGroup = [];
  };

  while (index < lines.length) {
    const line = lines[index];
    const text = normalize(line.text);
    if (!text) {
      index += 1;
      continue;
    }
    if (isTableHeader(line) || looksLikeHeading(line, bodySize)) break;

    const visualCells = lineCells(line);
    const pageBreak = line.page !== previousPage;
    const verticalGap = pageBreak ? 0 : Math.abs(previousY - line.y);
    const mapped = mapLineToColumns(line, starts);
    const nonEmpty = mapped.filter((content) => inlineText(content)).length;
    const longProseLine = visualCells.length === 1 && text.length > 100;
    const farFromTable =
      !pageBreak &&
      verticalGap > Math.max(bodySize * 2.6, normalGap * 1.65);
    if (longProseLine || farFromTable || nonEmpty === 0) break;

    // A PDF table row may place different cells on several nearby baselines
    // (vertically centered one-line cells beside wrapped two-line cells).
    // Group those physical lines first; assigning them immediately would
    // attach an upper wrapped line to the preceding logical row.
    const sameVisualRow =
      currentGroup.length > 0 &&
      !pageBreak &&
      verticalGap <= Math.max(9, bodySize * 1.45);
    if (!sameVisualRow) flushGroup();
    currentGroup.push(line);
    previousPage = line.page;
    previousY = line.y;
    index += 1;
  }
  flushGroup();

  for (const group of rowGroups) {
    const columns = starts.map(() => [] as InlineContent[]);
    for (const line of group) {
      const mapped = mapLineToColumns(line, starts);
      mapped.forEach((content, column) => {
        if (inlineText(content)) appendInline(columns[column], content);
      });
    }
    if (columns.some((content) => inlineText(content))) {
      rows.push(
        columns.map((content) => ({
          kind: "data" as const,
          text: inlineText(content),
          content,
        })),
      );
    }
  }

  if (rows.length < 2) return null;
  return {
    block: {
      id: shortId("b"),
      type: "table",
      text: tableText(rows),
      rows,
    },
    next: index,
  };
}

function typicalLineGap(lines: PdfLayoutLine[], bodySize: number): number {
  const gaps: number[] = [];
  for (let index = 1; index < lines.length; index += 1) {
    const previous = lines[index - 1];
    const current = lines[index];
    if (current.page !== previous.page) continue;
    const gap = Math.abs(previous.y - current.y);
    if (gap >= bodySize * 0.75 && gap <= bodySize * 2.2) gaps.push(gap);
  }
  return median(gaps.length ? gaps : [bodySize * 1.35]);
}

function shouldStartParagraph(
  current: PdfLayoutLine,
  previous: PdfLayoutLine,
  normalGap: number,
): boolean {
  if (current.page !== previous.page) return /[.!?"”’)]$/.test(normalize(previous.text));
  const gap = Math.abs(previous.y - current.y);
  if (gap >= normalGap * 1.28) return true;
  const previousEndsSentence = /[.!?"”’)]$/.test(normalize(previous.text));
  const currentStartsSentence = /^[A-ZÀ-Ý0-9“"(]/.test(normalize(current.text));
  return previousEndsSentence && currentStartsSentence && gap >= normalGap * 1.1;
}

/** Convert positioned text from pdf.js into editor-native article blocks. */
export function pdfLayoutToBlocks(input: PdfLayoutLine[]): PdfLayoutResult {
  const counts = new Map<string, number>();
  for (const line of input) {
    const key = normalize(line.text).toLowerCase();
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const repeated = new Set(
    [...counts.entries()]
      .filter(([text, count]) => count >= 3 && text.length <= 180)
      .map(([text]) => text),
  );
  const lines = input.filter((line) => !isFurniture(line, repeated));
  const likelyBodySizes = lines
    .filter((line) => normalize(line.text).length >= 35)
    .map(lineFontSize)
    .filter((size) => Number.isFinite(size) && size > 0);
  const bodySize = median(likelyBodySizes.length ? likelyBodySizes : lines.map(lineFontSize));
  const normalGap = typicalLineGap(lines, bodySize);
  const blocks: ArticleBlock[] = [];
  let paragraphContent: InlineContent[] = [];
  let previousParagraphLine: PdfLayoutLine | null = null;
  let detectedHeadings = 0;
  let detectedTables = 0;

  const flushParagraph = () => {
    const text = inlineText(paragraphContent);
    if (text) {
      blocks.push({ id: shortId("b"), type: "paragraph", text, content: paragraphContent });
    }
    paragraphContent = [];
    previousParagraphLine = null;
  };

  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (isTableHeader(line)) {
      const parsed = parseTable(lines, index, bodySize, normalGap);
      if (parsed) {
        flushParagraph();
        blocks.push(parsed.block);
        detectedTables += 1;
        index = parsed.next;
        continue;
      }
    }

    if (looksLikeHeading(line, bodySize)) {
      flushParagraph();
      const headingLines = [line];
      let nextIndex = index + 1;
      while (nextIndex < lines.length) {
        const next = lines[nextIndex];
        const previous = headingLines[headingLines.length - 1];
        const samePage = next.page === previous.page;
        const size = lineFontSize(line);
        const similarSize = Math.abs(lineFontSize(next) - size) <= Math.max(0.75, size * 0.1);
        const close = Math.abs(previous.y - next.y) <= size * 1.6;
        if (!samePage || !similarSize || !close || !looksLikeHeading(next, bodySize) || isTableHeader(next)) break;
        headingLines.push(next);
        nextIndex += 1;
      }
      const content: InlineContent[] = [];
      for (const headingLine of headingLines) appendInline(content, spansToInline(headingLine.spans));
      const text = inlineText(content);
      blocks.push({
        id: shortId("b"),
        type: "heading",
        level: headingLevel(lineFontSize(line), bodySize),
        text,
        content,
      });
      detectedHeadings += 1;
      index = nextIndex;
      continue;
    }

    if (previousParagraphLine && shouldStartParagraph(line, previousParagraphLine, normalGap)) {
      flushParagraph();
    }
    appendInline(paragraphContent, spansToInline(line.spans));
    previousParagraphLine = line;
    index += 1;
  }
  flushParagraph();

  const mergedBlocks = mergePageTables(blocks);
  detectedTables = mergedBlocks.filter((block) => block.type === "table").length;
  const warnings: string[] = [];
  if (detectedHeadings === 0) {
    warnings.push("Heading PDF tidak terdeteksi dari ukuran atau ketebalan font; periksa struktur artikel.");
  }
  return { blocks: mergedBlocks, warnings, detectedHeadings, detectedTables };
}
