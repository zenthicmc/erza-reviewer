// Domain types — mirror of PRD §10.4 (prd2.md).

export type ArticleType = "news" | "review" | "seo" | "opinion" | "tutorial";
export type Confidence = "low" | "medium" | "high";
export type Readiness = "ready" | "minor_revision" | "major_revision" | "not_ready";
export type Severity = "critical" | "major" | "minor" | "suggestion";
export type FactStatus = "supported" | "contradicted" | "unverified";
export type Importance = "critical" | "high" | "medium" | "low";
export type AILikenessBand =
  | "low"
  | "moderate"
  | "high"
  | "very_high"
  | "insufficient_text";

export type HardGateCode =
  | "NEWS_CLAIM_CONTRADICTED"
  | "TUTORIAL_UNSAFE"
  | "FABRICATED_CITATION"
  | "NEWS_MAIN_CLAIM_UNVERIFIED";

export type TextMark = "bold" | "italic" | "underline" | "strikethrough" | "code";

export type InlineContent = {
  text: string;
  marks?: TextMark[];
  href?: string;
};

export type TableCell = {
  kind: "header" | "data";
  text: string;
  content?: InlineContent[];
  colspan?: number;
  rowspan?: number;
};

export type BlockType =
  | "paragraph"
  | "heading"
  | "list"
  | "quote"
  | "table"
  | "horizontalRule";

export type ArticleBlock = {
  id: string;
  type: BlockType;
  /** Canonical plain text used by scoring, hashes, and issue matching. */
  text: string;
  level?: 1 | 2 | 3 | 4 | 5 | 6;
  ordered?: boolean;
  content?: InlineContent[];
  items?: InlineContent[][];
  rows?: TableCell[][];
};

export type ImportMetadata = {
  titleSource: "h1" | "og:title" | "document_title" | "pdf_heading" | "url_fallback";
  sourceFormat: "html" | "markdown" | "pdf_like" | "unknown";
  extractionWarnings: string[];
};

export type ArticleDraft = {
  id: string;
  title: string;
  articleType?: ArticleType;
  blocks: ArticleBlock[];
  sourceUrl?: string;
  importMeta?: ImportMetadata;
  createdAt: string;
  updatedAt: string;
  contentHash: string;
};

export type CriterionScore = {
  id: string;
  label: string;
  weight: number; // 0..100, total per tipe = 100
  score: number; // 0..100, kelipatan 5
  rationale: string;
};

export type IssueStatus = "open" | "accepted" | "dismissed" | "stale";

export type ReviewIssue = {
  id: string;
  severity: Severity;
  category: string;
  blockId: string;
  originalQuote: string;
  explanation: string;
  replacement?: string;
  criterionIds: string[];
  status: IssueStatus;
};

export type SourceCitation = {
  id: string;
  title: string;
  url: string;
  domain: string;
  excerpt: string;
  publishedAt?: string;
  sourceType: "primary" | "secondary";
};

export type FactCheck = {
  id: string;
  claim: string;
  importance: Importance;
  status: FactStatus;
  rationale: string;
  sources: SourceCitation[];
  searchedAt: string; // waktu pencarian Tavily untuk klaim ini
};

export type AILikenessIndicator = {
  id: string;
  label: string;
  weight: number; // total = 100
  score: number; // 0..100, kelipatan 5
  rationale: string;
  evidence: Array<{ blockId: string; quote: string }>;
  suggestion?: string;
};

export type AILikenessAssessment = {
  score: number | null; // null saat insufficient_text
  band: AILikenessBand;
  indicators: AILikenessIndicator[];
  disclaimer: string;
};

export type InferredContext = {
  label: string;
  value: string;
  confidence: Confidence;
};

export type HardGate = {
  code: HardGateCode;
  explanation: string;
};

export type ReviewResult = {
  id: string;
  articleType: ArticleType;
  contentHash: string;
  rawScore: number; // gabungan qualityScore + styleNaturalness (§7.1)
  qualityScore: number; // rubric murni, sebelum digabung AI-likeness
  effectiveScore: number;
  readiness: Readiness;
  hardGates: HardGate[];
  inferredContext: InferredContext[];
  strengths: string[];
  priorities: string[];
  criteria: CriterionScore[];
  issues: ReviewIssue[];
  aiLikeness: AILikenessAssessment;
  factChecks: FactCheck[];
  factCoverage: { checked: number; detected: number };
  reviewedAt: string;
  // Non-PRD helper flags for UX transparency.
  demoMode?: boolean;
  language?: { looksIndonesian: boolean };
};

export const ARTICLE_TYPE_LABELS: Record<ArticleType, string> = {
  news: "Berita",
  review: "Review produk/layanan",
  seo: "SEO/Informatif",
  opinion: "Opini",
  tutorial: "Tutorial/How-to",
};

export const AI_LIKENESS_WEIGHT = 0.15; // W_ai — bobot AI-likeness terhadap skor keseluruhan (§7.1)
export const AI_LIKENESS_MIN_WORDS = 150;
export const MIN_WORDS = 50;
export const MAX_WORDS = 5000;
export const MAX_FACT_CHECKS = 10;
