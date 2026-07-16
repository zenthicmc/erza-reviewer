// PDF text extraction — scope extension beyond PRD §3.3 non-goals (impor PDF
// was explicitly excluded from the MVP; added on direct user request).
// Uses pdf-parse's inner lib module directly: the package's top-level index.js
// runs debug code guarded by `!module.parent` that reads a fixture file from
// disk — under Next.js's bundler this throws ENOENT at import time. Importing
// lib/pdf-parse.js skips that guard entirely.
import pdfParseImpl from "pdf-parse/lib/pdf-parse.js";
import type { PdfLayoutLine, PdfLayoutSpan } from "@/lib/text/pdfLayout";

const MAX_PDF_BYTES = 15_000_000;
const MAX_PDF_PAGES = 60;

export class PdfError extends Error {
  constructor(
    message: string,
    readonly kind: "too_large" | "too_long" | "encrypted" | "empty" | "parse",
  ) {
    super(message);
    this.name = "PdfError";
  }
}

type PdfTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  fontName?: string;
};

type PdfTextContent = {
  items?: PdfTextItem[];
  styles?: Record<string, { fontFamily?: string }>;
};

type PdfPageData = {
  getTextContent(options: Record<string, unknown>): Promise<PdfTextContent>;
};

function spanText(spans: PdfLayoutSpan[]): string {
  const hasExplicitWhitespace = spans.some((span) => /\s/.test(span.text));
  let text = "";
  let right = 0;
  for (const span of spans) {
    if (/^\s+$/.test(span.text)) {
      if (text && !text.endsWith(" ")) text += " ";
      right = Math.max(right, span.x + span.width);
      continue;
    }
    // pdf.js frequently emits one item per word. The visual word gap can be
    // well below 1px, so a large threshold glues otherwise valid words
    // together. True fragments from the same word normally overlap or touch.
    const needsSpace =
      !hasExplicitWhitespace &&
      text.length > 0 &&
      span.x - right > Math.max(0.25, span.fontSize * 0.035) &&
      !/^[,.;:!?%\])}]/.test(span.text);
    if (needsSpace && !text.endsWith(" ") && !span.text.startsWith(" ")) text += " ";
    text += span.text;
    right = Math.max(right, span.x + span.width);
  }
  return text.replace(/\s+/g, " ").trim();
}

function layoutPageRenderer(target: PdfLayoutLine[]) {
  let page = 0;
  return async (pageData: PdfPageData): Promise<string> => {
    page += 1;
    const content = await pageData.getTextContent({
      normalizeWhitespace: false,
      disableCombineTextItems: true,
    });
    const spans: Array<PdfLayoutSpan & { y: number }> = [];
    for (const item of content.items ?? []) {
      const text = item.str ?? "";
      const transform = item.transform ?? [];
      if (!text || transform.length < 6) continue;
      const fontSize = Math.max(
        1,
        Math.hypot(Number(transform[0] ?? 0), Number(transform[1] ?? 0)),
      );
      const styleFamily = content.styles?.[item.fontName ?? ""]?.fontFamily ?? "";
      const fontFamily = styleFamily || item.fontName || "";
      const fontDescriptor = `${styleFamily} ${item.fontName ?? ""}`;
      spans.push({
        text,
        x: Number(transform[4] ?? 0),
        y: Number(transform[5] ?? 0),
        width: Math.max(0, Number(item.width ?? 0)),
        fontSize,
        fontFamily,
        bold: /bold|semibold|demi|black/i.test(fontDescriptor),
        italic: /italic|oblique/i.test(fontDescriptor),
      });
    }

    spans.sort((a, b) => (Math.abs(a.y - b.y) > 1.5 ? b.y - a.y : a.x - b.x));
    const lines: Array<{ y: number; spans: PdfLayoutSpan[] }> = [];
    for (const span of spans) {
      const line = lines.find((candidate) => Math.abs(candidate.y - span.y) <= 1.5);
      if (line) line.spans.push(span);
      else lines.push({ y: span.y, spans: [span] });
    }
    lines.sort((a, b) => b.y - a.y);
    for (const line of lines) {
      line.spans.sort((a, b) => a.x - b.x);
      const text = spanText(line.spans);
      if (text) target.push({ page, y: line.y, text, spans: line.spans });
    }
    return lines.map((line) => spanText(line.spans)).filter(Boolean).join("\n");
  };
}

export async function extractPdfText(
  buffer: Buffer,
): Promise<{ text: string; pages: number; title?: string; layout: PdfLayoutLine[] }> {
  if (buffer.byteLength > MAX_PDF_BYTES) {
    throw new PdfError("Ukuran PDF melebihi batas 15 MB.", "too_large");
  }

  let data: { text?: string; numpages?: number; info?: Record<string, unknown> };
  const layout: PdfLayoutLine[] = [];
  try {
    data = await pdfParseImpl(buffer, { pagerender: layoutPageRenderer(layout) });
  } catch (err) {
    const msg = (err as Error)?.message?.toLowerCase() ?? "";
    if (msg.includes("encrypt") || msg.includes("password")) {
      throw new PdfError("PDF terenkripsi atau memerlukan kata sandi.", "encrypted");
    }
    throw new PdfError("Gagal membaca berkas PDF.", "parse");
  }

  if ((data.numpages ?? 0) > MAX_PDF_PAGES) {
    throw new PdfError(`PDF melebihi batas ${MAX_PDF_PAGES} halaman.`, "too_long");
  }

  const text = (data.text ?? "").trim();
  if (text.length < 40) {
    throw new PdfError(
      "Tidak ada teks yang dapat diekstrak (kemungkinan PDF hasil pindai/gambar).",
      "empty",
    );
  }

  const metaTitle = typeof data.info?.Title === "string" ? data.info.Title.trim() : undefined;

  return { text, pages: data.numpages ?? 1, title: metaTitle || undefined, layout };
}
