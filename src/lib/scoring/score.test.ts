import { describe, expect, it } from "vitest";
import {
  aiIndicatorWeightSum,
  aiLikenessBand,
  applyHardGates,
  computeQualityScore,
  computeRawScore,
  isValidCriterionScore,
  readinessFromScore,
  rubricWeightSum,
  styleNaturalness,
} from "./score";
import { RUBRICS } from "@/lib/domain/rubrics";
import type { ArticleType, CriterionScore } from "@/lib/domain/types";

const TYPES: ArticleType[] = ["news", "review", "seo", "opinion", "tutorial"];

describe("rubric weights", () => {
  it("each rubric sums to exactly 100 (PRD §14.1)", () => {
    for (const t of TYPES) expect(rubricWeightSum(t)).toBe(100);
  });
  it("AI-likeness indicators sum to exactly 100 (PRD §14.6)", () => {
    expect(aiIndicatorWeightSum()).toBe(100);
  });
});

describe("criterion score validation", () => {
  it("accepts 0..100 multiples of 5", () => {
    expect(isValidCriterionScore(0)).toBe(true);
    expect(isValidCriterionScore(75)).toBe(true);
    expect(isValidCriterionScore(100)).toBe(true);
  });
  it("rejects out-of-range or non-multiples of 5", () => {
    expect(isValidCriterionScore(-5)).toBe(false);
    expect(isValidCriterionScore(105)).toBe(false);
    expect(isValidCriterionScore(72)).toBe(false);
  });
});

function fullMarks(type: ArticleType, score: number): CriterionScore[] {
  return RUBRICS[type].map((c) => ({
    id: c.id,
    label: c.label,
    weight: c.weight,
    score,
    rationale: "",
  }));
}

describe("weighted quality score", () => {
  it("all-100 → 100, all-0 → 0", () => {
    expect(computeQualityScore(fullMarks("news", 100))).toBe(100);
    expect(computeQualityScore(fullMarks("news", 0))).toBe(0);
  });
  it("uniform 75 → 75", () => {
    expect(computeQualityScore(fullMarks("seo", 75))).toBe(75);
  });
});

describe("readiness boundaries (PRD §7.2 / §14.1)", () => {
  it("49/50, 69/70, 84/85 map correctly", () => {
    expect(readinessFromScore(49)).toBe("not_ready");
    expect(readinessFromScore(50)).toBe("major_revision");
    expect(readinessFromScore(69)).toBe("major_revision");
    expect(readinessFromScore(70)).toBe("minor_revision");
    expect(readinessFromScore(84)).toBe("minor_revision");
    expect(readinessFromScore(85)).toBe("ready");
  });
});

describe("AI-likeness blend (PRD §7.1)", () => {
  it("styleNaturalness = 100 − aiLikeness", () => {
    expect(styleNaturalness(30)).toBe(70);
    expect(styleNaturalness(null)).toBeNull();
  });
  it("blends quality 85% + naturalness 15%", () => {
    // quality 80, aiLikeness 40 → naturalness 60 → 80*.85 + 60*.15 = 68+9 = 77
    expect(computeRawScore(80, 40)).toBe(77);
  });
  it("insufficient_text → rawScore = qualityScore", () => {
    expect(computeRawScore(88, null)).toBe(88);
  });
  it("high AI-likeness lowers the raw score", () => {
    expect(computeRawScore(90, 100)).toBeLessThan(90);
  });
});

describe("AI-likeness bands (PRD §14.6)", () => {
  it("24/25, 49/50, 74/75 boundaries", () => {
    expect(aiLikenessBand(24)).toBe("low");
    expect(aiLikenessBand(25)).toBe("moderate");
    expect(aiLikenessBand(49)).toBe("moderate");
    expect(aiLikenessBand(50)).toBe("high");
    expect(aiLikenessBand(74)).toBe("high");
    expect(aiLikenessBand(75)).toBe("very_high");
    expect(aiLikenessBand(null)).toBe("insufficient_text");
  });
});

describe("hard gates (PRD §7.9)", () => {
  it("no gate → effectiveScore = rawScore", () => {
    expect(applyHardGates(88, [])).toEqual({
      effectiveScore: 88,
      readiness: "ready",
    });
  });
  it("news main claim unverified caps at 69", () => {
    const r = applyHardGates(90, [
      { code: "NEWS_MAIN_CLAIM_UNVERIFIED", explanation: "" },
    ]);
    expect(r.effectiveScore).toBe(69);
    expect(r.readiness).toBe("major_revision");
  });
  it("fabricated citation forces not_ready (≤49) even with high raw score", () => {
    const r = applyHardGates(95, [
      { code: "FABRICATED_CITATION", explanation: "" },
    ]);
    expect(r.effectiveScore).toBe(49);
    expect(r.readiness).toBe("not_ready");
  });
  it("readiness always consistent with effectiveScore band", () => {
    const r = applyHardGates(30, []);
    expect(r.readiness).toBe(readinessFromScore(r.effectiveScore));
  });
});
