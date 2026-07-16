"use client";

import { useMemo, useState } from "react";
import type { ReviewIssue, ReviewResult, Severity } from "@/lib/domain/types";
import {
  AI_BAND,
  FACT_STATUS,
  READINESS,
  SEVERITY,
  readinessTone,
} from "@/lib/ui/labels";
import { Badge, Button, Card, Meter, ScoreDial, SectionTitle, cx } from "./ui";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-ink-muted">{label}</span>
      <span className="font-medium text-ink">{children}</span>
    </div>
  );
}

export function Inspector({
  result,
  issues,
  selectedIssueId,
  undoable,
  onSelectIssue,
  onApply,
  onUndo,
  onDismiss,
}: {
  result: ReviewResult;
  issues: ReviewIssue[];
  selectedIssueId: string | null;
  undoable: Set<string>;
  onSelectIssue: (issue: ReviewIssue) => void;
  onApply: (issue: ReviewIssue) => void;
  onUndo: (issue: ReviewIssue) => void;
  onDismiss: (issue: ReviewIssue) => void;
}) {
  const [sevFilter, setSevFilter] = useState<Severity | "all">("all");
  const readiness = READINESS[result.readiness];
  const scoreTone = readinessTone(result.readiness);
  const band = AI_BAND[result.aiLikeness.band];

  const categories = useMemo(
    () => Array.from(new Set(issues.map((i) => i.category))),
    [issues],
  );
  const [catFilter, setCatFilter] = useState<string>("all");

  const filtered = issues.filter(
    (i) =>
      (sevFilter === "all" || i.severity === sevFilter) &&
      (catFilter === "all" || i.category === catFilter),
  );

  return (
    <div className="space-y-4">
      {/* Score & readiness */}
      <Card className="p-5">
        <div className="flex items-center gap-4">
          <ScoreDial value={result.effectiveScore} tone={scoreTone} label="Skor efektif" />
          <div className="min-w-0 flex-1 space-y-2">
            <Badge tone={readiness.tone}>{readiness.label}</Badge>
            <div className="space-y-1">
              <Row label="Skor mentah">{result.rawScore}</Row>
              <Row label="Skor rubric">{result.qualityScore}</Row>
              {result.effectiveScore !== result.rawScore && (
                <Row label="Skor efektif">{result.effectiveScore}</Row>
              )}
            </div>
          </div>
        </div>
        {result.hardGates.length > 0 && (
          <div className="mt-4 space-y-2 rounded-xl bg-rose-500/5 p-3 ring-1 ring-rose-500/20">
            <SectionTitle>Hard gate aktif</SectionTitle>
            {result.hardGates.map((g) => (
              <p key={g.code} className="text-sm text-ink">
                <code className="rounded bg-surface-sunken px-1 py-0.5 text-xs">{g.code}</code>{" "}
                {g.explanation}
              </p>
            ))}
            <p className="text-xs text-ink-faint">
              Skor mentah tetap ditampilkan untuk transparansi.
            </p>
          </div>
        )}
      </Card>

      {/* Inferred context */}
      {result.inferredContext.length > 0 && (
        <Card className="space-y-2 p-5">
          <SectionTitle>Konteks (inferensi agent)</SectionTitle>
          {result.inferredContext.map((c, i) => (
            <div key={i} className="flex items-center justify-between gap-2 text-sm">
              <span className="text-ink-muted">{c.label}</span>
              <span className="flex items-center gap-2">
                <span className="font-medium text-ink">{c.value}</span>
                <Badge tone={c.confidence === "high" ? "positive" : c.confidence === "medium" ? "info" : "neutral"}>
                  {c.confidence}
                </Badge>
              </span>
            </div>
          ))}
        </Card>
      )}

      {/* Strengths & priorities */}
      {(result.strengths.length > 0 || result.priorities.length > 0) && (
        <Card className="space-y-4 p-5">
          {result.strengths.length > 0 && (
            <div className="space-y-1.5">
              <SectionTitle>Kekuatan utama</SectionTitle>
              <ul className="space-y-1 text-sm text-ink">
                {result.strengths.map((s, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="text-emerald-500">✓</span>
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result.priorities.length > 0 && (
            <div className="space-y-1.5">
              <SectionTitle>Prioritas revisi</SectionTitle>
              <ol className="space-y-1 text-sm text-ink">
                {result.priorities.map((p, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-medium text-accent">{i + 1}.</span>
                    <span>{p}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </Card>
      )}

      {/* Criteria */}
      <Card className="space-y-3 p-5">
        <SectionTitle>Skor kriteria</SectionTitle>
        {result.criteria.map((c) => (
          <div key={c.id} className="space-y-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="text-ink">{c.label}</span>
              <span className="tabular-nums text-ink-muted">
                <span className="font-semibold text-ink">{c.score}</span> · {c.weight}%
              </span>
            </div>
            <Meter value={c.score} tone={c.score >= 75 ? "positive" : c.score >= 50 ? "info" : "warning"} />
            <p className="text-xs text-ink-faint">{c.rationale}</p>
          </div>
        ))}
      </Card>

      {/* AI-likeness */}
      <Card className="space-y-3 p-5">
        <div className="flex items-center justify-between">
          <SectionTitle>AI-likeness (sinyal gaya · bobot 15%)</SectionTitle>
          <Badge tone={band.tone}>{band.label}</Badge>
        </div>
        {result.aiLikeness.score !== null && (
          <Row label="Skor pola AI">{result.aiLikeness.score}</Row>
        )}
        {result.aiLikeness.indicators
          .filter((i) => i.score > 0)
          .map((ind) => (
            <div key={ind.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="text-ink">{ind.label}</span>
                <span className="tabular-nums font-semibold text-ink">{ind.score}</span>
              </div>
              <Meter value={ind.score} tone={ind.score >= 50 ? "warning" : "info"} />
              {ind.evidence.map((ev, i) => (
                <p key={i} className="text-xs italic text-ink-faint">“{ev.quote}”</p>
              ))}
              {ind.suggestion && <p className="text-xs text-ink-muted">Saran: {ind.suggestion}</p>}
            </div>
          ))}
        <p className="rounded-lg bg-surface-sunken p-2 text-xs text-ink-muted">
          {result.aiLikeness.disclaimer}
        </p>
      </Card>

      {/* Findings */}
      <Card className="space-y-3 p-5">
        <div className="flex items-center justify-between">
          <SectionTitle>Temuan ({filtered.length})</SectionTitle>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "critical", "major", "minor", "suggestion"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setSevFilter(s)}
              className={cx(
                "rounded-full px-2.5 py-1 text-xs font-medium ring-1 focus-ring",
                sevFilter === s
                  ? "bg-accent text-white ring-accent"
                  : "bg-surface-raised text-ink-muted ring-line hover:bg-surface-sunken",
              )}
            >
              {s === "all" ? "Semua" : SEVERITY[s].label}
            </button>
          ))}
        </div>
        {categories.length > 1 && (
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            aria-label="Filter kategori"
            className="w-full rounded-lg bg-surface-sunken px-3 py-2 text-sm text-ink ring-1 ring-line focus-ring"
          >
            <option value="all">Semua kategori</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        )}
        <ul className="space-y-2">
          {filtered.length === 0 && (
            <li className="py-4 text-center text-sm text-ink-faint">Tidak ada temuan pada filter ini.</li>
          )}
          {filtered.map((iss) => {
            const sev = SEVERITY[iss.severity];
            const selected = iss.id === selectedIssueId;
            const isStale = iss.status === "stale";
            return (
              <li
                key={iss.id}
                className={cx(
                  "rounded-xl p-3 ring-1 transition-colors",
                  selected ? "bg-accent-soft ring-accent dark:bg-accent/10" : "bg-surface-raised ring-line",
                )}
              >
                <button
                  className="w-full text-left focus-ring"
                  onClick={() => onSelectIssue(iss)}
                  aria-label={`Temuan ${sev.label}: ${iss.explanation}`}
                >
                  <div className="flex items-center gap-2">
                    <Badge tone={sev.tone}>{sev.label}</Badge>
                    <span className="text-xs text-ink-faint">{iss.category}</span>
                    {iss.status === "accepted" && <Badge tone="positive">diterapkan</Badge>}
                    {iss.status === "dismissed" && <Badge tone="neutral">diabaikan</Badge>}
                    {isStale && <Badge tone="warning">kedaluwarsa</Badge>}
                  </div>
                  <p className="mt-1.5 text-sm text-ink">{iss.explanation}</p>
                  {iss.originalQuote && (
                    <p className="mt-1 truncate text-xs italic text-ink-faint">“{iss.originalQuote}”</p>
                  )}
                  {iss.replacement && (
                    <p className="mt-1 rounded-md bg-emerald-500/5 px-2 py-1 text-xs text-emerald-700 dark:text-emerald-300">
                      → {iss.replacement}
                    </p>
                  )}
                </button>
                <div className="mt-2 flex flex-wrap gap-2">
                  {iss.replacement && undoable.has(iss.id) ? (
                    <Button size="sm" variant="ghost" onClick={() => onUndo(iss)}>
                      Urungkan
                    </Button>
                  ) : (
                    iss.replacement && (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={isStale}
                        onClick={() => onApply(iss)}
                      >
                        Terapkan
                      </Button>
                    )
                  )}
                  {iss.status !== "dismissed" && (
                    <Button size="sm" variant="ghost" onClick={() => onDismiss(iss)}>
                      Abaikan
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Fact-check */}
      <Card className="space-y-3 p-5">
        <SectionTitle>
          Fact-check ({result.factCoverage.checked} dari {result.factCoverage.detected} klaim material)
        </SectionTitle>
        {result.factChecks.length === 0 && (
          <p className="text-sm text-ink-faint">Tidak ada klaim material untuk diperiksa.</p>
        )}
        {result.factChecks.map((fc) => {
          const st = FACT_STATUS[fc.status];
          return (
            <div key={fc.id} className="space-y-1.5 rounded-xl bg-surface-raised p-3 ring-1 ring-line">
              <div className="flex items-center gap-2">
                <Badge tone={st.tone}>{st.label}</Badge>
                <span className="text-xs text-ink-faint">{fc.importance}</span>
              </div>
              <p className="text-sm text-ink">{fc.claim}</p>
              <p className="text-xs text-ink-muted">{fc.rationale}</p>
              {fc.sources.map((s) => (
                <a
                  key={s.id}
                  href={s.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="block truncate text-xs text-accent hover:underline focus-ring"
                >
                  {s.title} — {s.domain}
                </a>
              ))}
            </div>
          );
        })}
        <p className="rounded-lg bg-surface-sunken p-2 text-xs text-ink-muted">
          Sumber web membantu verifikasi, tetapi keputusan publikasi tetap memerlukan penilaian editor.
        </p>
      </Card>
    </div>
  );
}
