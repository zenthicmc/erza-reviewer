import { NextResponse } from "next/server";
import { reviewRequestSchema } from "@/lib/domain/schema";
import { MAX_WORDS, MIN_WORDS } from "@/lib/domain/types";
import { articleWordCount } from "@/lib/text/blocks";
import { runReview } from "@/lib/server/review";
import { AzureError } from "@/lib/server/azure";
import { clientKey, rateLimit } from "@/lib/server/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 160;

export async function POST(req: Request) {
  const rl = rateLimit(`review:${clientKey(req)}`, 12, 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "rate_limited", message: "Terlalu banyak permintaan. Coba lagi sebentar." },
      { status: 429, headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "validation", message: "Body tidak valid." }, { status: 400 });
  }

  const parsed = reviewRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "validation", message: "Permintaan review tidak valid." },
      { status: 400 },
    );
  }

  const words = articleWordCount(parsed.data.blocks);
  if (words < MIN_WORDS) {
    return NextResponse.json(
      { error: "too_short", message: `Artikel minimal ${MIN_WORDS} kata (saat ini ${words}).` },
      { status: 422 },
    );
  }
  if (words > MAX_WORDS) {
    return NextResponse.json(
      { error: "too_long", message: `Artikel maksimal ${MAX_WORDS} kata (saat ini ${words}).` },
      { status: 422 },
    );
  }

  try {
    const result = await runReview(parsed.data);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    if (err instanceof AzureError) {
      // Metadata-only logging (kind + Azure's own error text) — no article
      // content or secrets, per PRD §11.1. This is the only server-side
      // visibility into upstream failures, so it's worth keeping permanently.
      console.error(`[review] AzureError(${err.kind}): ${err.message}`);
      const message =
        err.kind === "timeout"
          ? "Analisis AI melebihi batas waktu. Draft Anda aman — coba lagi."
          : err.kind === "schema"
            ? "Hasil AI tidak sesuai format. Draft Anda aman — coba lagi."
            : "Layanan AI bermasalah. Draft Anda aman — coba lagi.";
      return NextResponse.json({ error: "azure", message }, { status: 502 });
    }
    console.error("[review] unexpected error:", (err as Error)?.message ?? err);
    return NextResponse.json(
      { error: "unknown", message: "Terjadi kesalahan. Draft Anda aman — coba lagi." },
      { status: 500 },
    );
  }
}
