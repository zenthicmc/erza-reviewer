// Review pipeline orchestrator — PRD §10.5. Deterministic scoring lives here,
// never in the model. Fails safe: Tavily/Azure failures never fabricate results.
import { z } from "zod";
import {
  aiAnalysisSchema,
  aiVerdictsSchema,
  type AIAnalysis,
  type ReviewRequest,
} from "@/lib/domain/schema";
import {
  AI_LIKENESS_MIN_WORDS,
  MAX_FACT_CHECKS,
  type AILikenessAssessment,
  type CriterionScore,
  type FactCheck,
  type HardGate,
  type Importance,
  type ReviewIssue,
  type ReviewResult,
  type SourceCitation,
} from "@/lib/domain/types";
import { RUBRICS, AI_LIKENESS_INDICATORS, AI_LIKENESS_DISCLAIMER } from "@/lib/domain/rubrics";
import {
  aiLikenessBand,
  applyHardGates,
  computeAILikenessScore,
  computeQualityScore,
  computeRawScore,
  isValidCriterionScore,
} from "@/lib/scoring/score";
import { articleWordCount, blocksToText, shortId } from "@/lib/text/blocks";
import { looksIndonesian } from "@/lib/text/language";
import { getAzureConfig, getTavilyKey } from "./config";
import { azureStructured } from "./azure";
import { tavilySearch, TavilyError } from "./tavily";
import { getSourceDomainPlan, searchWithDomainFallback } from "./sourceRegistry";
import { localAnalyze } from "./heuristics";
import {
  ANALYSIS_JSON_SCHEMA,
  ANALYSIS_SYSTEM,
  VERDICT_JSON_SCHEMA,
  VERDICT_SYSTEM,
  buildAnalysisUser,
  buildVerdictUser,
} from "./prompts";

const IMPORTANCE_RANK: Record<Importance, number> = {
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
};

const DANGEROUS_PATTERNS = [
  /rm\s+-rf\s+\//i, /mkfs/i, /dd\s+if=/i, /format\s+c:/i, /:\(\)\s*\{/,
  /sudo\s+rm/i, /drop\s+database/i, /del\s+\/f\s+\/s\s+\/q/i,
  /tegangan\s+tinggi/i, /listrik\s+langsung/i, /tanpa\s+sarung\s+tangan/i,
];
const SAFETY_TERMS = [
  "peringatan", "hati-hati", "backup", "cadangkan", "risiko", "berbahaya",
  "matikan daya", "gunakan sarung tangan", "izin",
];

function detectDangerousTutorial(text: string): boolean {
  const lower = text.toLowerCase();
  const dangerous = DANGEROUS_PATTERNS.some((re) => re.test(text));
  if (!dangerous) return false;
  const mitigated = SAFETY_TERMS.some((t) => lower.includes(t));
  return !mitigated;
}

async function getAnalysis(req: ReviewRequest): Promise<{ analysis: AIAnalysis; demoMode: boolean }> {
  const azure = getAzureConfig();
  if (!azure) {
    return { analysis: localAnalyze(req.articleType, req.title, req.blocks), demoMode: true };
  }
  const analysis = await azureStructured(azure, {
    system: ANALYSIS_SYSTEM,
    user: buildAnalysisUser(req.articleType, req.title, JSON.stringify(req.blocks)),
    schemaName: "erza_analysis",
    jsonSchema: ANALYSIS_JSON_SCHEMA,
    validator: aiAnalysisSchema,
  });
  return { analysis, demoMode: false };
}

function buildCriteria(req: ReviewRequest, analysis: AIAnalysis): CriterionScore[] {
  const byId = new Map(analysis.criteria.map((c) => [c.id, c]));
  return RUBRICS[req.articleType].map((def) => {
    const got = byId.get(def.id);
    // Validate range/multiple-of-5; fall back to a neutral 50 on invalid input.
    const score = got && isValidCriterionScore(got.score) ? got.score : 50;
    return {
      id: def.id,
      label: def.label,
      weight: def.weight,
      score,
      rationale: got?.rationale ?? "Tidak ada alasan yang diberikan.",
    };
  });
}

function buildAILikeness(analysis: AIAnalysis, wordCount: number): {
  assessment: AILikenessAssessment;
  score: number | null;
} {
  if (wordCount < AI_LIKENESS_MIN_WORDS) {
    return {
      score: null,
      assessment: {
        score: null,
        band: "insufficient_text",
        indicators: [],
        disclaimer:
          "Sampel terlalu pendek (di bawah 150 kata) untuk menilai AI-likeness. " + AI_LIKENESS_DISCLAIMER,
      },
    };
  }
  const byId = new Map(analysis.aiLikenessIndicators.map((i) => [i.id, i]));
  const indicators = AI_LIKENESS_INDICATORS.map((def) => {
    const got = byId.get(def.id);
    const score = got && isValidCriterionScore(got.score) ? got.score : 0;
    // Drop evidence with score 0; ensure >0 keeps at least the model's evidence.
    return {
      id: def.id,
      label: def.label,
      weight: def.weight,
      score,
      rationale: got?.rationale ?? "",
      evidence: score > 0 ? got?.evidence ?? [] : [],
      suggestion: got?.suggestion ?? undefined,
    };
  });
  const score = computeAILikenessScore(indicators);
  return {
    score,
    assessment: {
      score,
      band: aiLikenessBand(score),
      indicators,
      disclaimer: AI_LIKENESS_DISCLAIMER,
    },
  };
}

function buildIssues(analysis: AIAnalysis, validBlockIds: Set<string>): ReviewIssue[] {
  return analysis.findings
    .filter((f) => validBlockIds.has(f.blockId))
    .map((f) => ({
      id: shortId("iss"),
      severity: f.severity,
      category: f.category,
      blockId: f.blockId,
      originalQuote: f.originalQuote,
      explanation: f.explanation,
      replacement: f.replacement ?? undefined,
      criterionIds: f.criterionIds,
      status: "open" as const,
    }));
}

type FactOutcome = {
  factChecks: FactCheck[];
  detected: number;
  fabricationDetected: boolean;
};

async function runFactChecks(req: ReviewRequest, analysis: AIAnalysis, demoMode: boolean): Promise<FactOutcome> {
  const articleText = blocksToText(req.blocks);
  const material = analysis.claims.filter((c) => c.importance !== "low");
  const detected = material.length;
  const selected = [...material]
    .sort((a, b) => IMPORTANCE_RANK[a.importance] - IMPORTANCE_RANK[b.importance])
    .slice(0, MAX_FACT_CHECKS);

  const azure = getAzureConfig();
  const tavilyKey = getTavilyKey();
  const searchedAt = new Date().toISOString();

  // Without full Azure+Tavily we do NOT fabricate: mark selected claims unverified.
  if (demoMode || !azure || !tavilyKey) {
    return {
      detected,
      fabricationDetected: false,
      factChecks: selected.map((c) => ({
        id: shortId("fc"),
        claim: c.claim,
        importance: c.importance,
        status: "unverified" as const,
        rationale: demoMode
          ? "Mode demo: verifikasi web otomatis tidak dijalankan. Ketiadaan hasil bukan bukti kesalahan."
          : "Verifikasi web tidak tersedia pada review ini.",
        sources: [],
        searchedAt,
      })),
    };
  }

  const topic = req.articleType === "news" ? "news" : "general";
  const allowlist: { url: string; title: string; snippet: string }[] = [];
  const claimSources = new Map<number, SourceCitation[]>();

  await Promise.all(
    selected.map(async (c, idx) => {
      try {
        const query = c.query || c.claim;
        const domainPlan = getSourceDomainPlan(
          req.articleType,
          `${req.title}\n${articleText}`,
          query,
        );
        // Global sources are a true fallback: never mix them into a successful
        // niche search, and only retry when the niche registry yields no result.
        const results = await searchWithDomainFallback(
          domainPlan.primary,
          domainPlan.fallback,
          (domains) => tavilySearch(tavilyKey, query, topic, {
            includeDomains: domains,
          }),
        );
        const cites: SourceCitation[] = results.map((r) => {
          let domain = "";
          try {
            domain = new URL(r.url).hostname;
          } catch {
            domain = "";
          }
          allowlist.push({ url: r.url, title: r.title, snippet: r.content.slice(0, 300) });
          return {
            id: shortId("src"),
            title: r.title,
            url: r.url,
            domain,
            excerpt: r.content.slice(0, 300),
            publishedAt: r.published_date,
            sourceType: "secondary" as const,
          };
        });
        claimSources.set(idx, cites);
      } catch (err) {
        if (err instanceof TavilyError) claimSources.set(idx, []);
        else claimSources.set(idx, []);
      }
    }),
  );

  const allowedUrls = new Set(allowlist.map((a) => a.url));
  let fabricationDetected = false;

  // Ask Azure to classify evidence, constrained to the allowlist.
  let verdicts: z.infer<typeof aiVerdictsSchema>["verdicts"] = [];
  try {
    const out = await azureStructured(azure, {
      system: VERDICT_SYSTEM,
      user: buildVerdictUser(selected, allowlist),
      schemaName: "erza_verdicts",
      jsonSchema: VERDICT_JSON_SCHEMA,
      validator: aiVerdictsSchema,
    });
    verdicts = out.verdicts;
  } catch {
    verdicts = [];
  }

  const verdictByIndex = new Map(verdicts.map((v) => [v.claimIndex, v]));

  const factChecks: FactCheck[] = selected.map((c, idx) => {
    const v = verdictByIndex.get(idx);
    const searchSources = claimSources.get(idx) ?? [];
    // Reject any cited URL not present in the Tavily allowlist (§8.3).
    const cited = (v?.citedUrls ?? []).filter((u) => allowedUrls.has(u));
    if ((v?.citedUrls ?? []).some((u) => !allowedUrls.has(u))) fabricationDetected = true;
    const sources = cited.length
      ? searchSources.filter((s) => cited.includes(s.url))
      : searchSources;
    let status = v?.status ?? "unverified";
    // A supported/contradicted verdict with no valid sources cannot stand.
    if ((status === "supported" || status === "contradicted") && sources.length === 0) {
      status = "unverified";
    }
    return {
      id: shortId("fc"),
      claim: c.claim,
      importance: c.importance,
      status,
      rationale: v?.rationale ?? "Bukti tidak cukup untuk memverifikasi klaim.",
      sources,
      searchedAt,
    };
  });

  return { factChecks, detected, fabricationDetected };
}

function computeHardGates(
  req: ReviewRequest,
  factChecks: FactCheck[],
  mainClaim: { claim: string } | undefined,
  fabricationDetected: boolean,
  articleText: string,
): HardGate[] {
  const gates: HardGate[] = [];

  // Critical/high claim materially contradicted.
  const contradicted = factChecks.find(
    (f) => f.status === "contradicted" && (f.importance === "critical" || f.importance === "high"),
  );
  if (contradicted) {
    gates.push({
      code: "NEWS_CLAIM_CONTRADICTED",
      explanation: `Klaim penting bertentangan dengan sumber: "${contradicted.claim.slice(0, 120)}".`,
    });
  }

  // News main claim unverified.
  if (req.articleType === "news" && mainClaim) {
    const mainFc = factChecks.find((f) => f.claim === mainClaim.claim);
    if (mainFc && mainFc.status === "unverified") {
      gates.push({
        code: "NEWS_MAIN_CLAIM_UNVERIFIED",
        explanation: "Klaim utama berita belum terverifikasi; skor kesiapan dibatasi.",
      });
    }
  }

  // Fabricated citation.
  if (fabricationDetected) {
    gates.push({
      code: "FABRICATED_CITATION",
      explanation: "Terdeteksi sitasi dengan URL di luar hasil pencarian (kemungkinan mengarang sumber).",
    });
  }

  // Dangerous tutorial without mitigation.
  if (req.articleType === "tutorial" && detectDangerousTutorial(articleText)) {
    gates.push({
      code: "TUTORIAL_UNSAFE",
      explanation: "Tutorial memuat instruksi berpotensi berbahaya tanpa peringatan/mitigasi memadai.",
    });
  }

  return gates;
}

export async function runReview(req: ReviewRequest): Promise<ReviewResult> {
  const articleText = blocksToText(req.blocks);
  const wordCount = articleWordCount(req.blocks);
  const validBlockIds = new Set(req.blocks.map((b) => b.id));

  const { analysis, demoMode } = await getAnalysis(req);

  const criteria = buildCriteria(req, analysis);
  const qualityScore = computeQualityScore(criteria);

  const { assessment, score: aiScore } = buildAILikeness(analysis, wordCount);
  const rawScore = computeRawScore(qualityScore, aiScore);

  const { factChecks, detected, fabricationDetected } = await runFactChecks(req, analysis, demoMode);
  const mainClaim = analysis.claims.find((c) => c.isMainClaim);

  const hardGates = computeHardGates(req, factChecks, mainClaim, fabricationDetected, articleText);
  const { effectiveScore, readiness } = applyHardGates(rawScore, hardGates);

  return {
    id: shortId("rev"),
    articleType: req.articleType,
    contentHash: req.contentHash,
    rawScore,
    qualityScore,
    effectiveScore,
    readiness,
    hardGates,
    inferredContext: analysis.inferredContext,
    strengths: analysis.strengths.slice(0, 3),
    priorities: analysis.priorities.slice(0, 5),
    criteria,
    issues: buildIssues(analysis, validBlockIds),
    aiLikeness: assessment,
    factChecks,
    factCoverage: { checked: factChecks.length, detected },
    reviewedAt: new Date().toISOString(),
    demoMode,
    language: { looksIndonesian: looksIndonesian(articleText) },
  };
}
