// Runtime schemas (zod) for API payloads and AI structured output. PRD §11.2.
import { z } from "zod";
import { MAX_WORDS } from "./types";

export const articleTypeSchema = z.enum([
  "news",
  "review",
  "seo",
  "opinion",
  "tutorial",
]);

const textMarkSchema = z.enum(["bold", "italic", "underline", "strikethrough", "code"]);

const inlineContentSchema = z.object({
  text: z.string(),
  marks: z.array(textMarkSchema).optional(),
  href: z.string().url().optional(),
});

const tableCellSchema = z.object({
  kind: z.enum(["header", "data"]),
  text: z.string(),
  content: z.array(inlineContentSchema).optional(),
  colspan: z.number().int().min(1).optional(),
  rowspan: z.number().int().min(1).optional(),
});

export const blockSchema = z.object({
  id: z.string().min(1),
  type: z.enum(["paragraph", "heading", "list", "quote", "table", "horizontalRule"]),
  text: z.string(),
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(6)]).optional(),
  ordered: z.boolean().optional(),
  content: z.array(inlineContentSchema).optional(),
  items: z.array(z.array(inlineContentSchema)).optional(),
  rows: z.array(z.array(tableCellSchema)).optional(),
});

export const importRequestSchema = z.object({
  url: z.string().url(),
});

export const reviewRequestSchema = z.object({
  articleType: articleTypeSchema,
  title: z.string().min(1),
  blocks: z.array(blockSchema).min(1),
  sourceUrl: z.string().url().optional(),
  contentHash: z.string().min(1),
});

export type ReviewRequest = z.infer<typeof reviewRequestSchema>;

// ---- AI structured-output schema (what the model must return) ----
// The model produces per-criterion scores + rationale, AI-likeness indicator
// intensities, findings, inferred context, and candidate claims. It never
// produces the final score — that is computed deterministically in the backend.

const scoreMultipleOf5 = z
  .number()
  .int()
  .min(0)
  .max(100)
  .refine((n) => n % 5 === 0, "score must be a multiple of 5");

export const aiCriterionSchema = z.object({
  id: z.string(),
  score: scoreMultipleOf5,
  rationale: z.string(),
});

export const aiIndicatorSchema = z.object({
  id: z.string(),
  score: scoreMultipleOf5,
  rationale: z.string(),
  evidence: z
    .array(z.object({ blockId: z.string(), quote: z.string() }))
    .default([]),
  // Strict Azure json_schema mode sends explicit `null` for genuinely-absent
  // optional fields (they must be in `required` under strict mode) — accept
  // both null and undefined here.
  suggestion: z.string().nullish(),
});

export const aiFindingSchema = z.object({
  severity: z.enum(["critical", "major", "minor", "suggestion"]),
  category: z.string(),
  blockId: z.string(),
  originalQuote: z.string(),
  explanation: z.string(),
  replacement: z.string().nullish(),
  criterionIds: z.array(z.string()).default([]),
});

export const aiClaimSchema = z.object({
  claim: z.string(),
  importance: z.enum(["critical", "high", "medium", "low"]),
  isMainClaim: z.boolean().default(false),
  query: z.string(),
});

export const aiContextSchema = z.object({
  label: z.string(),
  value: z.string(),
  confidence: z.enum(["low", "medium", "high"]),
});

export const aiAnalysisSchema = z.object({
  inferredContext: z.array(aiContextSchema).default([]),
  strengths: z.array(z.string()).default([]),
  priorities: z.array(z.string()).default([]),
  criteria: z.array(aiCriterionSchema),
  aiLikenessIndicators: z.array(aiIndicatorSchema).default([]),
  findings: z.array(aiFindingSchema).default([]),
  claims: z.array(aiClaimSchema).default([]),
});

export type AIAnalysis = z.infer<typeof aiAnalysisSchema>;

// AI evidence-classification step (§8/§10.5 step 6).
export const aiClaimVerdictSchema = z.object({
  claimIndex: z.number().int().min(0),
  status: z.enum(["supported", "contradicted", "unverified"]),
  rationale: z.string(),
  // URLs the model relied on — MUST be a subset of the Tavily allowlist.
  citedUrls: z.array(z.string()).default([]),
});

export const aiVerdictsSchema = z.object({
  verdicts: z.array(aiClaimVerdictSchema).default([]),
});

export type AIVerdicts = z.infer<typeof aiVerdictsSchema>;
