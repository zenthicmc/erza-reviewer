import { NextResponse } from "next/server";
import { importRequestSchema } from "@/lib/domain/schema";
import { guardUrl } from "@/lib/security/urlGuard";
import { parseImportedContent } from "@/lib/security/sanitize";
import { getTavilyKey } from "@/lib/server/config";
import { tavilyExtract, TavilyError } from "@/lib/server/tavily";
import { clientKey, rateLimit } from "@/lib/server/rateLimit";
import { stripNoiseBlocksDetailed } from "@/lib/text/noise";
import { removeDuplicateTitle, resolveUrlTitle } from "@/lib/text/title";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: Request) {
  const rl = rateLimit(`import:${clientKey(req)}`, 20, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "rate_limited", message: "Terlalu banyak permintaan. Coba lagi sebentar." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "validation", message: "Body tidak valid." }, { status: 400 });
  }

  const parsed = importRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "validation", message: "URL tidak valid." }, { status: 400 });
  }

  const guard = guardUrl(parsed.data.url);
  if (!guard.ok) {
    return NextResponse.json({ error: "unsafe_url", message: guard.reason }, { status: 400 });
  }

  const tavilyKey = getTavilyKey();
  if (!tavilyKey) {
    return NextResponse.json(
      {
        error: "import_unavailable",
        message: "Impor URL memerlukan Tavily. Tempel konten artikel secara manual.",
      },
      { status: 503 },
    );
  }

  try {
    const { rawContent, title: tavilyTitle } = await tavilyExtract(tavilyKey, guard.url.toString());
    const parsedContent = parseImportedContent(rawContent);
    const cleanup = stripNoiseBlocksDetailed(parsedContent.blocks);
    const resolvedTitle = resolveUrlTitle({
      rawContent,
      blocks: cleanup.blocks,
      tavilyTitle,
      url: guard.url.toString(),
    });
    const blocks = removeDuplicateTitle(cleanup.blocks, resolvedTitle.title);
    if (blocks.length === 0) {
      return NextResponse.json(
        { error: "empty", message: "Body artikel tidak dapat diekstrak. Tempel manual." },
        { status: 422 },
      );
    }
    return NextResponse.json(
      {
        title: resolvedTitle.title,
        blocks,
        sourceUrl: guard.url.toString(),
        titleSource: resolvedTitle.titleSource,
        sourceFormat: parsedContent.sourceFormat,
        extractionWarnings: [
          ...parsedContent.warnings,
          ...cleanup.warnings,
          ...resolvedTitle.warnings,
        ],
      },
      { status: 200 },
    );
  } catch (err) {
    if (err instanceof TavilyError) {
      const message =
        err.kind === "timeout"
          ? "Pengambilan URL melebihi batas waktu. Tempel konten manual."
          : err.kind === "empty"
            ? "Halaman tidak punya body yang dapat diekstrak (mungkin paywall/login). Tempel manual."
            : "Gagal mengimpor URL. Tempel konten manual.";
      return NextResponse.json({ error: "import_failed", message }, { status: 422 });
    }
    return NextResponse.json(
      { error: "import_failed", message: "Gagal mengimpor URL. Tempel konten manual." },
      { status: 422 },
    );
  }
}
