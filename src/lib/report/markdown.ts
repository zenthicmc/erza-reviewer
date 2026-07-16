// Markdown report generator — PRD §6.7. Includes every audit component.
import {
  ARTICLE_TYPE_LABELS,
  type AILikenessBand,
  type ArticleBlock,
  type FactStatus,
  type Readiness,
  type ReviewResult,
} from "@/lib/domain/types";
import { articleWordCount, slugify } from "@/lib/text/blocks";

const READINESS_LABEL: Record<Readiness, string> = {
  ready: "Siap terbit",
  minor_revision: "Revisi ringan",
  major_revision: "Revisi besar",
  not_ready: "Belum layak terbit",
};

const BAND_LABEL: Record<AILikenessBand, string> = {
  low: "Rendah",
  moderate: "Sedang",
  high: "Tinggi",
  very_high: "Sangat tinggi",
  insufficient_text: "Sampel tidak cukup",
};

const FACT_LABEL: Record<FactStatus, string> = {
  supported: "Didukung",
  contradicted: "Bertentangan",
  unverified: "Belum terverifikasi",
};

export function reportFileName(title: string, reviewedAt: string): string {
  const date = reviewedAt.slice(0, 10);
  return `erza-review-${slugify(title)}-${date}.md`;
}

export function buildMarkdownReport(
  title: string,
  blocks: ArticleBlock[],
  result: ReviewResult,
  isStale: boolean,
): string {
  const words = articleWordCount(blocks);
  const L: string[] = [];
  L.push(`# Laporan Review — ${title}`);
  L.push("");
  L.push(`- **Tipe:** ${ARTICLE_TYPE_LABELS[result.articleType]}`);
  L.push(`- **Waktu review:** ${result.reviewedAt}`);
  L.push(`- **Jumlah kata:** ${words}`);
  L.push(`- **Status kedaluwarsa:** ${isStale ? "Ya — artikel berubah sejak review" : "Tidak"}`);
  if (result.demoMode) L.push(`- **Mode:** Demo (analisis heuristik lokal, tanpa fact-check web)`);
  L.push("");
  L.push(`## Skor & kesiapan`);
  L.push(`- **Skor mentah (rawScore):** ${result.rawScore}`);
  L.push(`- **Skor kualitas rubric:** ${result.qualityScore}`);
  L.push(`- **Skor efektif:** ${result.effectiveScore}`);
  L.push(`- **Status kesiapan:** ${READINESS_LABEL[result.readiness]}`);
  if (result.hardGates.length) {
    L.push(`- **Hard gate:**`);
    for (const g of result.hardGates) L.push(`  - \`${g.code}\` — ${g.explanation}`);
  } else {
    L.push(`- **Hard gate:** tidak ada`);
  }
  L.push("");

  if (result.inferredContext.length) {
    L.push(`## Konteks hasil inferensi`);
    for (const c of result.inferredContext) {
      L.push(`- **${c.label}:** ${c.value} _(confidence: ${c.confidence})_`);
    }
    L.push("");
  }

  if (result.strengths.length) {
    L.push(`## Kekuatan utama`);
    for (const s of result.strengths) L.push(`- ${s}`);
    L.push("");
  }
  if (result.priorities.length) {
    L.push(`## Prioritas revisi`);
    result.priorities.forEach((p, i) => L.push(`${i + 1}. ${p}`));
    L.push("");
  }

  L.push(`## Skor kriteria`);
  L.push(`| Kriteria | Bobot | Skor | Alasan |`);
  L.push(`|---|---:|---:|---|`);
  for (const c of result.criteria) {
    L.push(`| ${c.label} | ${c.weight}% | ${c.score} | ${c.rationale.replace(/\|/g, "/")} |`);
  }
  L.push("");

  L.push(`## AI-likeness (sinyal gaya)`);
  L.push(`- **Skor:** ${result.aiLikeness.score ?? "—"} (${BAND_LABEL[result.aiLikeness.band]})`);
  L.push(`- **Bobot terhadap skor kesiapan:** 15%`);
  for (const ind of result.aiLikeness.indicators) {
    if (ind.score <= 0) continue;
    L.push(`- **${ind.label}** (${ind.score}): ${ind.rationale.replace(/\|/g, "/")}`);
    for (const ev of ind.evidence) L.push(`  - _"${ev.quote}"_`);
    if (ind.suggestion) L.push(`  - Saran: ${ind.suggestion}`);
  }
  L.push(`> ${result.aiLikeness.disclaimer}`);
  L.push("");

  L.push(`## Temuan`);
  if (!result.issues.length) L.push(`_Tidak ada temuan._`);
  for (const iss of result.issues) {
    L.push(`- **[${iss.severity}] ${iss.category}** (${iss.status}): ${iss.explanation}`);
    L.push(`  - Asli: _"${iss.originalQuote}"_`);
    if (iss.replacement) L.push(`  - Saran: _"${iss.replacement}"_`);
  }
  L.push("");

  L.push(`## Fact-check`);
  L.push(`Cakupan: ${result.factCoverage.checked} dari ${result.factCoverage.detected} klaim material diperiksa.`);
  L.push("");
  for (const fc of result.factChecks) {
    L.push(`### [${fc.importance}] ${FACT_LABEL[fc.status]}`);
    L.push(`- **Klaim:** ${fc.claim}`);
    L.push(`- **Alasan:** ${fc.rationale}`);
    L.push(`- **Waktu pencarian:** ${fc.searchedAt}`);
    if (fc.sources.length) {
      L.push(`- **Sumber:**`);
      for (const s of fc.sources) L.push(`  - [${s.title}](${s.url}) — ${s.domain} (${s.sourceType})`);
    } else {
      L.push(`- **Sumber:** tidak ada`);
    }
    L.push("");
  }

  L.push(`---`);
  L.push(
    `_Disclaimer: hasil ini adalah bantuan editorial, bukan jaminan kebenaran. Keputusan publikasi tetap pada editor._`,
  );
  L.push("");
  return L.join("\n");
}
