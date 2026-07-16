import { NextResponse } from "next/server";
import { plainTextToBlocks } from "@/lib/text/blocks";
import { extractPdfText, PdfError } from "@/lib/server/pdf";
import { clientKey, rateLimit } from "@/lib/server/rateLimit";
import { stripDocumentFurniture, stripNoiseBlocksDetailed } from "@/lib/text/noise";
import { pdfLayoutToBlocks } from "@/lib/text/pdfLayout";
import { removeDuplicateTitle, resolvePdfTitle } from "@/lib/text/title";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_UPLOAD_BYTES = 15_000_000;

export async function POST(req: Request) {
  const rl = rateLimit(`import-pdf:${clientKey(req)}`, 10, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "rate_limited", message: "Terlalu banyak permintaan. Coba lagi sebentar." },
      { status: 429 },
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "validation", message: "Permintaan tidak valid." }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "validation", message: "Berkas PDF tidak ditemukan." }, { status: 400 });
  }
  const looksPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
  if (!looksPdf) {
    return NextResponse.json({ error: "invalid_type", message: "Hanya berkas PDF yang didukung." }, { status: 415 });
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return NextResponse.json(
      { error: "too_large", message: "Ukuran PDF melebihi batas 15 MB." },
      { status: 413 },
    );
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const { text, title: metaTitle, layout } = await extractPdfText(buffer);
    const furniture = stripDocumentFurniture(text);
    const structured = layout.length > 0
      ? pdfLayoutToBlocks(layout)
      : {
          blocks: plainTextToBlocks(furniture.text),
          warnings: ["Posisi teks PDF tidak tersedia; struktur dokumen direkonstruksi sebagai paragraf biasa."],
          detectedHeadings: 0,
          detectedTables: 0,
        };
    const cleanup = stripNoiseBlocksDetailed(structured.blocks);
    const fileStem = file.name.replace(/\.pdf$/i, "").trim().toLowerCase();
    const withoutFileLabel = cleanup.blocks.filter(
      (block) => block.text.trim().toLowerCase() !== fileStem,
    );
    const resolvedTitle = resolvePdfTitle({
      cleanedText: furniture.text,
      blocks: withoutFileLabel,
      metadataTitle: metaTitle,
      fileName: file.name,
    });
    const blocks = removeDuplicateTitle(withoutFileLabel, resolvedTitle.title);
    if (blocks.length === 0) {
      return NextResponse.json(
        { error: "empty", message: "Tidak ada teks yang dapat diekstrak. Tempel konten manual." },
        { status: 422 },
      );
    }
    return NextResponse.json(
      {
        title: resolvedTitle.title,
        blocks,
        titleSource: resolvedTitle.titleSource,
        sourceFormat: "pdf_like",
        extractionWarnings: [
          `Struktur PDF direkonstruksi dari posisi teks: ${structured.detectedHeadings} heading dan ${structured.detectedTables} tabel terdeteksi.`,
          ...structured.warnings,
          ...(furniture.removedCount > 0
            ? [`${furniture.removedCount} header/footer atau nomor halaman dibersihkan.`]
            : []),
          ...cleanup.warnings,
          ...resolvedTitle.warnings,
        ],
      },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof PdfError) {
      // All PdfError kinds stem from bad/unsupported input, never a server fault.
      const status = err.kind === "too_large" || err.kind === "too_long" ? 413 : 422;
      return NextResponse.json({ error: `pdf_${err.kind}`, message: err.message }, { status });
    }
    return NextResponse.json(
      { error: "import_failed", message: "Gagal mengimpor PDF. Tempel konten manual." },
      { status: 422 },
    );
  }
}
