// UI label + tone maps. Colour never carries meaning alone (PRD §12) — every
// tone is paired with a text label at the call site.
import type {
  AILikenessBand,
  FactStatus,
  Readiness,
  Severity,
} from "@/lib/domain/types";

export const READINESS: Record<Readiness, { label: string; tone: Tone }> = {
  ready: { label: "Siap terbit", tone: "positive" },
  minor_revision: { label: "Revisi ringan", tone: "info" },
  major_revision: { label: "Revisi besar", tone: "warning" },
  not_ready: { label: "Belum layak terbit", tone: "critical" },
};

export const SEVERITY: Record<Severity, { label: string; tone: Tone }> = {
  critical: { label: "Kritis", tone: "critical" },
  major: { label: "Mayor", tone: "warning" },
  minor: { label: "Minor", tone: "info" },
  suggestion: { label: "Saran", tone: "neutral" },
};

export const FACT_STATUS: Record<FactStatus, { label: string; tone: Tone }> = {
  supported: { label: "Didukung", tone: "positive" },
  contradicted: { label: "Bertentangan", tone: "critical" },
  unverified: { label: "Belum terverifikasi", tone: "neutral" },
};

export const AI_BAND: Record<AILikenessBand, { label: string; tone: Tone }> = {
  low: { label: "Rendah", tone: "positive" },
  moderate: { label: "Sedang", tone: "info" },
  high: { label: "Tinggi", tone: "warning" },
  very_high: { label: "Sangat tinggi", tone: "critical" },
  insufficient_text: { label: "Sampel tidak cukup", tone: "neutral" },
};

export type Tone = "positive" | "info" | "warning" | "critical" | "neutral";

export const TONE_CLASSES: Record<Tone, string> = {
  positive:
    "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300 dark:ring-emerald-400/20",
  info: "bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300 dark:ring-sky-400/20",
  warning:
    "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-400/20",
  critical:
    "bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-400/20",
  neutral:
    "bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-500/10 dark:text-slate-300 dark:ring-slate-400/20",
};

export function readinessTone(r: Readiness): Tone {
  return READINESS[r].tone;
}
