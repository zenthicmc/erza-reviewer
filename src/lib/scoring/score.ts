// Deterministic backend scoring — PRD §7. All math happens here, never in the model.
import {
  AI_LIKENESS_WEIGHT,
  type AILikenessBand,
  type CriterionScore,
  type HardGate,
  type HardGateCode,
  type Readiness,
} from "@/lib/domain/types";
import { RUBRICS, AI_LIKENESS_INDICATORS } from "@/lib/domain/rubrics";
import type { ArticleType } from "@/lib/domain/types";

export function isValidCriterionScore(score: number): boolean {
  return Number.isFinite(score) && score >= 0 && score <= 100 && score % 5 === 0;
}

export function rubricWeightSum(articleType: ArticleType): number {
  return RUBRICS[articleType].reduce((sum, c) => sum + c.weight, 0);
}

export function aiIndicatorWeightSum(): number {
  return AI_LIKENESS_INDICATORS.reduce((sum, i) => sum + i.weight, 0);
}

/** Weighted rubric score. Assumes weights already validated to sum to 100. */
export function computeQualityScore(criteria: CriterionScore[]): number {
  const weighted = criteria.reduce((sum, c) => sum + c.score * c.weight, 0);
  return Math.round(weighted / 100);
}

/** Weighted AI-likeness intensity (0..100). Higher = more AI-like. */
export function computeAILikenessScore(
  indicators: { weight: number; score: number }[],
): number {
  const weighted = indicators.reduce((sum, i) => sum + i.score * i.weight, 0);
  return Math.round(weighted / 100);
}

/** styleNaturalness = 100 − aiLikenessScore (§7.1). */
export function styleNaturalness(aiLikenessScore: number | null): number | null {
  if (aiLikenessScore === null) return null;
  return 100 - aiLikenessScore;
}

/**
 * rawScore = round( qualityScore × (1 − W_ai) + styleNaturalness × W_ai ).
 * When AI-likeness is insufficient_text (null), the style component is dropped
 * and rawScore = qualityScore (quality becomes 100%). PRD §7.1.
 */
export function computeRawScore(
  qualityScore: number,
  aiLikenessScore: number | null,
): number {
  const naturalness = styleNaturalness(aiLikenessScore);
  if (naturalness === null) return qualityScore;
  return Math.round(
    qualityScore * (1 - AI_LIKENESS_WEIGHT) + naturalness * AI_LIKENESS_WEIGHT,
  );
}

/** Readiness band from a 0..100 score. PRD §7.2. */
export function readinessFromScore(score: number): Readiness {
  if (score >= 85) return "ready";
  if (score >= 70) return "minor_revision";
  if (score >= 50) return "major_revision";
  return "not_ready";
}

export function aiLikenessBand(score: number | null): AILikenessBand {
  if (score === null) return "insufficient_text";
  if (score >= 75) return "very_high";
  if (score >= 50) return "high";
  if (score >= 25) return "moderate";
  return "low";
}

/** Per-gate score cap. not_ready gates cap at 49; the news-unverified gate caps at 69. */
export function hardGateScoreCap(code: HardGateCode): number {
  switch (code) {
    case "NEWS_MAIN_CLAIM_UNVERIFIED":
      return 69;
    case "NEWS_CLAIM_CONTRADICTED":
    case "TUTORIAL_UNSAFE":
    case "FABRICATED_CITATION":
      return 49;
  }
}

/**
 * Apply hard gates deterministically (§7.9).
 * effectiveScore = min(rawScore, ...caps); readiness derived from effectiveScore
 * so readiness is always consistent with the effectiveScore band.
 */
export function applyHardGates(
  rawScore: number,
  gates: HardGate[],
): { effectiveScore: number; readiness: Readiness } {
  let effectiveScore = rawScore;
  for (const gate of gates) {
    effectiveScore = Math.min(effectiveScore, hardGateScoreCap(gate.code));
  }
  return { effectiveScore, readiness: readinessFromScore(effectiveScore) };
}
