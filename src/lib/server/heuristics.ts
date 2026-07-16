// Local heuristic analyzer used in DEMO MODE (no Azure credentials). PRD §11.3.
// It is a transparent, deterministic stand-in that produces the same structured
// shape the model would (AIAnalysis) so the full pipeline runs offline. It is
// intentionally simple and is NOT a substitute for the real model.
import type { AIAnalysis } from "@/lib/domain/schema";
import type { ArticleBlock, ArticleType } from "@/lib/domain/types";
import { RUBRICS, AI_LIKENESS_INDICATORS } from "@/lib/domain/rubrics";
import { articleWordCount, blocksToText, countWords } from "@/lib/text/blocks";

const round5 = (n: number) => Math.max(0, Math.min(100, Math.round(n / 5) * 5));

const GENERIC_PHRASES = [
  "di era digital", "seiring perkembangan", "tidak dapat dipungkiri",
  "penting untuk diingat", "perlu diketahui bahwa", "pada dasarnya",
  "secara keseluruhan", "dengan demikian", "sebagaimana kita ketahui",
  "di dunia yang serba cepat", "salah satu hal yang", "kesimpulannya",
];
const TRANSITIONS = [
  "selain itu", "namun demikian", "oleh karena itu", "di sisi lain",
  "lebih lanjut", "sebagai tambahan", "pertama", "kedua", "ketiga",
  "terakhir", "selanjutnya",
];
const FILLER = [
  "penting untuk memahami", "perlu dicatat", "seperti yang telah disebutkan",
  "pada artikel ini", "dalam artikel ini kita akan", "mari kita bahas",
];
const QUESTION_WORDS = ["siapa", "apa", "kapan", "di mana", "dimana", "mengapa", "kenapa", "bagaimana"];

function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function countMatches(textLower: string, needles: string[]): number {
  let n = 0;
  for (const needle of needles) {
    let idx = textLower.indexOf(needle);
    while (idx !== -1) {
      n++;
      idx = textLower.indexOf(needle, idx + needle.length);
    }
  }
  return n;
}

function firstBlockContaining(blocks: ArticleBlock[], needle: string): ArticleBlock | undefined {
  return blocks.find((b) => b.text.toLowerCase().includes(needle));
}

export function localAnalyze(
  articleType: ArticleType,
  title: string,
  blocks: ArticleBlock[],
): AIAnalysis {
  const text = blocksToText(blocks);
  const lower = text.toLowerCase();
  const words = articleWordCount(blocks);
  const sents = sentences(text);
  const headings = blocks.filter((b) => b.type === "heading").length;
  const lists = blocks.filter((b) => b.type === "list").length;
  const numbers = (text.match(/\b\d[\d.,]*\b/g) || []).length;
  const links = (text.match(/https?:\/\//g) || []).length;
  const properNouns = (text.match(/\b[A-Z][a-zà-ÿ]+/g) || []).length;
  const qWords = countMatches(lower, QUESTION_WORDS);

  const avgSentenceLen = sents.length
    ? sents.reduce((s, x) => s + countWords(x), 0) / sents.length
    : 0;
  const sentenceLenVariance = sents.length
    ? sents.reduce((s, x) => s + (countWords(x) - avgSentenceLen) ** 2, 0) / sents.length
    : 0;

  // ---- Rubric criteria (heuristic, per criterion id) ----
  const signalScore = (id: string): number => {
    switch (id) {
      case "language": {
        const doubleSpaces = (text.match(/ {2,}/g) || []).length;
        const noSpaceAfterPunct = (text.match(/[.,!?][A-Za-zÀ-ÿ]/g) || []).length;
        return round5(90 - doubleSpaces * 5 - noSpaceAfterPunct * 4);
      }
      case "structure":
        return round5(60 + headings * 6 + (lists ? 8 : 0) + (words > 300 ? 6 : -6));
      case "accuracy":
      case "claim_accuracy":
        return round5(50 + Math.min(30, numbers * 2) + Math.min(15, links * 5));
      case "completeness":
        return round5(45 + qWords * 6 + (words > 400 ? 10 : 0));
      case "neutrality": {
        const loaded = countMatches(lower, ["sangat", "luar biasa", "terbaik", "sempurna", "buruk sekali", "parah"]);
        return round5(85 - loaded * 5);
      }
      case "timeliness":
        return round5(55 + (numbers ? 10 : 0) + (countMatches(lower, ["2024", "2025", "2026", "kemarin", "hari ini"]) ? 15 : 0));
      case "evidence":
        return round5(45 + Math.min(30, numbers * 2) + (countMatches(lower, ["menguji", "mencoba", "selama", "hasil"]) ? 10 : 0));
      case "depth":
        return round5(40 + Math.min(35, Math.floor(words / 60)) + headings * 3);
      case "balance": {
        const pos = countMatches(lower, ["kelebihan", "unggul", "positif", "bagus"]);
        const neg = countMatches(lower, ["kekurangan", "kelemahan", "negatif", "minus"]);
        return round5(60 + (pos && neg ? 25 : -10));
      }
      case "disclosure":
        return round5(countMatches(lower, ["sponsor", "afiliasi", "disclosure", "kerja sama", "pinjaman unit"]) ? 90 : 55);
      case "intent":
        return round5(50 + qWords * 5 + (headings ? 10 : 0));
      case "originality":
        return round5(70 - countMatches(lower, GENERIC_PHRASES) * 5 + Math.min(15, properNouns));
      case "optimization":
        return round5(70 + (headings ? 10 : 0) - Math.max(0, countMatches(lower, [title.toLowerCase().slice(0, 12)]) - 6) * 3);
      case "thesis":
        return round5(55 + (sents.length > 3 ? 10 : -10) + Math.min(20, properNouns));
      case "logic":
        return round5(60 + Math.min(20, countMatches(lower, ["karena", "sehingga", "maka", "akibatnya"]) * 4));
      case "nuance":
        return round5(50 + countMatches(lower, ["namun", "meskipun", "di sisi lain", "kritik", "kontra"]) * 6);
      case "voice":
        return round5(65 - countMatches(lower, GENERIC_PHRASES) * 4);
      case "steps": {
        const numbered = (text.match(/(?:^|\n)\s*\d+[.)]/g) || []).length;
        return round5(45 + Math.min(35, numbered * 6) + (lists ? 8 : 0));
      }
      case "actionability":
        return round5(50 + Math.min(30, (lists + (text.match(/(?:^|\n)\s*\d+[.)]/g) || []).length) * 5));
      case "safety":
        return round5(countMatches(lower, ["peringatan", "hati-hati", "backup", "cadangkan", "risiko", "izin"]) ? 85 : 45);
      case "troubleshooting":
        return round5(countMatches(lower, ["jika gagal", "troubleshoot", "error", "masalah", "solusi"]) ? 80 : 45);
      default:
        return 65;
    }
  };

  const criteria = RUBRICS[articleType].map((c) => ({
    id: c.id,
    score: signalScore(c.id),
    rationale: `Penilaian heuristik demo untuk "${c.label}" berdasarkan sinyal teks (panjang, struktur, angka, istilah kunci).`,
  }));

  // ---- AI-likeness indicators ----
  const aiIndicator = (id: string) => {
    switch (id) {
      case "generic_phrases":
        return round5(Math.min(100, countMatches(lower, GENERIC_PHRASES) * 18));
      case "repetition": {
        const wordFreq = new Map<string, number>();
        for (const w of lower.match(/[a-zà-ÿ]{5,}/g) || []) wordFreq.set(w, (wordFreq.get(w) || 0) + 1);
        const maxRep = Math.max(0, ...wordFreq.values());
        return round5(Math.min(100, maxRep * 6));
      }
      case "vagueness":
        return round5(Math.max(0, 70 - numbers * 4 - properNouns * 2 - links * 6));
      case "uniform_rhythm":
        return round5(sents.length > 4 && sentenceLenVariance < 12 ? 65 : 25);
      case "excessive_transitions":
        return round5(Math.min(100, countMatches(lower, TRANSITIONS) * 10));
      case "filler":
        return round5(Math.min(100, countMatches(lower, FILLER) * 22));
      default:
        return 0;
    }
  };

  const aiLikenessIndicators = AI_LIKENESS_INDICATORS.map((ind) => {
    const score = aiIndicator(ind.id);
    const evidence: { blockId: string; quote: string }[] = [];
    if (score > 0) {
      const probe =
        ind.id === "generic_phrases" ? GENERIC_PHRASES :
        ind.id === "excessive_transitions" ? TRANSITIONS :
        ind.id === "filler" ? FILLER : [];
      for (const p of probe) {
        const blk = firstBlockContaining(blocks, p);
        if (blk) {
          const at = blk.text.toLowerCase().indexOf(p);
          evidence.push({ blockId: blk.id, quote: blk.text.slice(Math.max(0, at - 10), at + p.length + 20).trim() });
          break;
        }
      }
      if (evidence.length === 0 && blocks[0]) {
        evidence.push({ blockId: blocks[0].id, quote: blocks[0].text.slice(0, 80).trim() });
      }
    }
    return {
      id: ind.id,
      score,
      rationale: `Intensitas heuristik untuk "${ind.label}".`,
      evidence,
      suggestion: score >= 25 ? "Tambahkan kekhususan (nama, angka, contoh) dan variasikan struktur; hindari frasa generik." : undefined,
    };
  });

  // ---- Findings (proofreading) ----
  const findings: AIAnalysis["findings"] = [];
  for (const b of blocks) {
    const dbl = b.text.match(/ {2,}/);
    if (dbl && typeof dbl.index === "number") {
      const quote = b.text.slice(Math.max(0, dbl.index - 8), dbl.index + 8);
      findings.push({
        severity: "minor",
        category: "tanda baca",
        blockId: b.id,
        originalQuote: quote,
        explanation: "Terdapat spasi ganda.",
        replacement: quote.replace(/ {2,}/g, " "),
        criterionIds: ["language"],
      });
    }
    for (const phrase of GENERIC_PHRASES) {
      const at = b.text.toLowerCase().indexOf(phrase);
      if (at !== -1) {
        findings.push({
          severity: "suggestion",
          category: "gaya AI",
          blockId: b.id,
          originalQuote: b.text.slice(at, at + phrase.length),
          explanation: "Frasa generik/klise yang melemahkan kekhususan; pertimbangkan ganti dengan detail konkret.",
          criterionIds: ["language"],
        });
        break;
      }
    }
    if (findings.length >= 8) break;
  }

  // ---- Candidate claims ----
  const claims: AIAnalysis["claims"] = [];
  let mainAssigned = false;
  for (const s of sents) {
    const hasNumber = /\b\d[\d.,]*\b/.test(s);
    const hasProper = /\b[A-Z][a-zà-ÿ]+/.test(s);
    if (hasNumber || (hasProper && s.length > 40)) {
      const importance = hasNumber && hasProper ? "high" : "medium";
      claims.push({
        claim: s.slice(0, 240),
        importance: !mainAssigned ? "critical" : importance,
        isMainClaim: !mainAssigned,
        query: s.slice(0, 120),
      });
      mainAssigned = true;
    }
    if (claims.length >= 12) break;
  }

  // ---- Inferred context ----
  const inferredContext = [
    { label: "Topik utama (inferensi)", value: title.slice(0, 80) || "Tidak jelas", confidence: (title ? "medium" : "low") as "low" | "medium" | "high" },
    { label: "Panjang artikel", value: `${words} kata`, confidence: "high" as const },
  ];

  const strengths: string[] = [];
  if (headings > 0) strengths.push("Struktur memakai heading untuk memandu pembaca.");
  if (numbers > 3) strengths.push("Memuat data/angka konkret yang memperkuat klaim.");
  if (countMatches(lower, GENERIC_PHRASES) === 0) strengths.push("Minim frasa generik/klise.");

  const priorities: string[] = [];
  if (countMatches(lower, GENERIC_PHRASES) > 1) priorities.push("Kurangi frasa generik; ganti dengan detail spesifik.");
  if (numbers < 2) priorities.push("Tambahkan bukti konkret (angka, nama, sumber).");
  if (headings === 0 && words > 300) priorities.push("Tambahkan heading agar artikel mudah dipindai.");

  return {
    inferredContext,
    strengths: strengths.slice(0, 3),
    priorities: priorities.slice(0, 5),
    criteria,
    aiLikenessIndicators,
    findings: findings.slice(0, 8),
    claims: claims.slice(0, 12),
  };
}
