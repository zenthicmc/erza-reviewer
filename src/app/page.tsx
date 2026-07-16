"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TiptapEditor } from "@/components/TiptapEditor";
import { Header } from "@/components/Header";
import { Inspector } from "@/components/Inspector";
import { Button, Card, cx } from "@/components/ui";
import {
  ARTICLE_TYPE_LABELS,
  MAX_WORDS,
  MIN_WORDS,
  type ArticleBlock,
  type ArticleDraft,
  type ArticleType,
  type ReviewIssue,
  type ReviewResult,
} from "@/lib/domain/types";
import {
  articleWordCount,
  blocksToHtml,
  blocksToText,
  contentHash,
  replaceTextInBlock,
  shortId,
  slugify,
} from "@/lib/text/blocks";
import { buildMarkdownReport, reportFileName } from "@/lib/report/markdown";
import {
  clearAllData,
  deleteDraft,
  getDraft,
  getPref,
  getReview,
  listDrafts,
  saveDraft,
  saveReview,
  setPref,
} from "@/lib/storage/db";

const ARTICLE_TYPES: ArticleType[] = ["news", "review", "seo", "opinion", "tutorial"];
const STAGES = [
  "Menganalisis struktur dan bahasa…",
  "Mengidentifikasi klaim faktual…",
  "Mencari sumber pendukung…",
  "Menghitung skor dan menyusun rekomendasi…",
];

function newDraft(): ArticleDraft {
  const now = new Date().toISOString();
  const blocks: ArticleBlock[] = [{ id: shortId("b"), type: "paragraph", text: "" }];
  return {
    id: shortId("draft"),
    title: "",
    blocks,
    createdAt: now,
    updatedAt: now,
    contentHash: contentHash("", blocks),
  };
}

export default function Page() {
  const [draft, setDraft] = useState<ArticleDraft>(() => newDraft());
  const [articleType, setArticleType] = useState<ArticleType | undefined>();
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [issues, setIssues] = useState<ReviewIssue[]>([]);
  const [undoStack, setUndoStack] = useState<Record<string, { prevBlock: ArticleBlock }>>({});
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [tab, setTab] = useState<"article" | "review">("article");
  const [importUrl, setImportUrl] = useState("");
  const [importing, setImporting] = useState(false);
  const [importingPdf, setImportingPdf] = useState(false);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<ArticleDraft[]>([]);
  const [pendingPrivacy, setPendingPrivacy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const restored = useRef(false);

  const currentHash = useMemo(
    () => contentHash(draft.title, draft.blocks),
    [draft.title, draft.blocks],
  );
  const wordCount = useMemo(() => articleWordCount(draft.blocks), [draft.blocks]);
  const isStale = result != null && result.contentHash !== currentHash;

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3000);
  };

  // ---- Restore last session ----
  useEffect(() => {
    (async () => {
      try {
        const lastId = await getPref<string>("lastDraftId");
        if (lastId) {
          const d = await getDraft(lastId);
          if (d) {
            setDraft(d);
            setArticleType(d.articleType);
            const rev = await getReview(d.id);
            if (rev) {
              setResult(rev.result);
              setIssues(
                rev.result.issues.map((i) => ({ ...i, status: rev.issueStatus[i.id] ?? i.status })),
              );
            }
          }
        }
      } catch {
        /* IndexedDB unavailable — start fresh */
      } finally {
        restored.current = true;
      }
    })();
  }, []);

  // ---- Autosave (debounced) ----
  useEffect(() => {
    if (!restored.current) return;
    setSaveStatus("saving");
    const t = setTimeout(async () => {
      try {
        const toSave: ArticleDraft = {
          ...draft,
          articleType,
          updatedAt: new Date().toISOString(),
          contentHash: currentHash,
        };
        await saveDraft(toSave);
        await setPref("lastDraftId", draft.id);
        setSaveStatus("saved");
      } catch {
        setSaveStatus("error");
      }
    }, 700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.title, draft.blocks, articleType, currentHash]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && restored.current) {
        saveDraft({ ...draft, articleType, updatedAt: new Date().toISOString(), contentHash: currentHash }).catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, [draft, articleType, currentHash]);

  // ---- Progress stage animation ----
  useEffect(() => {
    if (!loading) return;
    setStage(0);
    const t = setInterval(() => setStage((s) => Math.min(s + 1, STAGES.length - 1)), 1200);
    return () => clearInterval(t);
  }, [loading]);

  const toggleTheme = () => {
    const dark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    try {
      localStorage.setItem("erza-theme", dark ? "dark" : "light");
    } catch {}
  };

  // ---- Validation ----
  const validation = useMemo(() => {
    if (!articleType) return "Pilih tipe artikel terlebih dahulu.";
    if (!draft.title.trim()) return "Judul tidak boleh kosong.";
    if (wordCount < MIN_WORDS) return `Artikel minimal ${MIN_WORDS} kata (kini ${wordCount}).`;
    if (wordCount > MAX_WORDS) return `Artikel maksimal ${MAX_WORDS} kata (kini ${wordCount}).`;
    return null;
  }, [articleType, draft.title, wordCount]);

  // ---- Run review ----
  const runReview = useCallback(async () => {
    if (validation || !articleType) return;
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          articleType,
          title: draft.title,
          blocks: draft.blocks,
          sourceUrl: draft.sourceUrl,
          contentHash: currentHash,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Review gagal. Draft Anda aman.");
        return;
      }
      const rr = data as ReviewResult;
      setResult(rr);
      setIssues(rr.issues.map((i) => ({ ...i })));
      setUndoStack({});
      setSelectedIssueId(null);
      setTab("review");
      await saveReview({ draftId: draft.id, result: rr, issueStatus: {} });
    } catch {
      setError("Jaringan bermasalah. Draft Anda aman — coba lagi.");
    } finally {
      setLoading(false);
    }
  }, [validation, articleType, draft, currentHash]);

  const onReviewClick = () => {
    if (validation) return;
    getPref<boolean>("privacyAck").then((ack) => {
      if (ack) runReview();
      else setPendingPrivacy(true);
    });
  };

  const acceptPrivacy = async () => {
    await setPref("privacyAck", true);
    setPendingPrivacy(false);
    runReview();
  };

  // ---- Persist issue status changes ----
  const persistIssues = useCallback(
    (next: ReviewIssue[]) => {
      if (!result) return;
      const issueStatus: Record<string, ReviewIssue["status"]> = {};
      for (const i of next) issueStatus[i.id] = i.status;
      saveReview({ draftId: draft.id, result, issueStatus }).catch(() => {});
    },
    [result, draft.id],
  );

  // ---- Two-way inline finding selection ----
  const selectIssue = (issue: ReviewIssue) => {
    setSelectedIssueId(issue.id);
    setTab("article");
  };

  // ---- Apply / undo / dismiss ----
  const applyIssue = (issue: ReviewIssue) => {
    if (!issue.replacement) return;
    const block = draft.blocks.find((b) => b.id === issue.blockId);
    const updatedBlock = block
      ? replaceTextInBlock(block, issue.originalQuote, issue.replacement)
      : null;
    if (!block || !updatedBlock) {
      const next = issues.map((i) => (i.id === issue.id ? { ...i, status: "stale" as const } : i));
      setIssues(next);
      persistIssues(next);
      showToast("Target sudah berubah — temuan ditandai kedaluwarsa.");
      return;
    }
    setDraft((d) => ({
      ...d,
      blocks: d.blocks.map((candidate) =>
        candidate.id === issue.blockId ? updatedBlock : candidate,
      ),
    }));
    setUndoStack((s) => ({ ...s, [issue.id]: { prevBlock: block } }));
    const next = issues.map((i) => (i.id === issue.id ? { ...i, status: "accepted" as const } : i));
    setIssues(next);
    persistIssues(next);
    setSelectedIssueId(null);
  };

  const undoIssue = (issue: ReviewIssue) => {
    const entry = undoStack[issue.id];
    if (!entry) return;
    setDraft((d) => ({
      ...d,
      blocks: d.blocks.map((block) =>
        block.id === entry.prevBlock.id ? entry.prevBlock : block,
      ),
    }));
    setUndoStack((s) => {
      const n = { ...s };
      delete n[issue.id];
      return n;
    });
    const next = issues.map((i) => (i.id === issue.id ? { ...i, status: "open" as const } : i));
    setIssues(next);
    persistIssues(next);
  };

  const dismissIssue = (issue: ReviewIssue) => {
    const next = issues.map((i) => (i.id === issue.id ? { ...i, status: "dismissed" as const } : i));
    setIssues(next);
    persistIssues(next);
    setSelectedIssueId(null);
  };

  // ---- Import URL ----
  const doImport = async () => {
    if (!importUrl.trim()) return;
    setImporting(true);
    setError(null);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: importUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Impor gagal.");
        return;
      }
      setDraft((d) => ({
        ...d,
        title: data.title ?? d.title,
        blocks: data.blocks?.length ? data.blocks : d.blocks,
        sourceUrl: data.sourceUrl,
        importMeta: {
          titleSource: data.titleSource ?? "url_fallback",
          sourceFormat: data.sourceFormat ?? "unknown",
          extractionWarnings: data.extractionWarnings ?? [],
        },
      }));
      setResult(null);
      setIssues([]);
      setUndoStack({});
      setSelectedIssueId(null);
      setImportUrl("");
      showToast(
        data.extractionWarnings?.length
          ? `Artikel diimpor dengan ${data.extractionWarnings.length} catatan.`
          : "Artikel diimpor. Periksa dan edit sebelum review.",
      );
    } catch {
      setError("Impor gagal. Tempel konten manual.");
    } finally {
      setImporting(false);
    }
  };

  // ---- Import PDF (scope extension beyond MVP non-goals, on user request) ----
  const doImportPdf = async (file: File) => {
    setImportingPdf(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/import-pdf", { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.message ?? "Impor PDF gagal.");
        return;
      }
      setDraft((d) => ({
        ...d,
        title: data.title ?? d.title,
        blocks: data.blocks?.length ? data.blocks : d.blocks,
        sourceUrl: undefined,
        importMeta: {
          titleSource: data.titleSource ?? "url_fallback",
          sourceFormat: data.sourceFormat ?? "pdf_like",
          extractionWarnings: data.extractionWarnings ?? [],
        },
      }));
      setResult(null);
      setIssues([]);
      setUndoStack({});
      setSelectedIssueId(null);
      showToast(
        data.extractionWarnings?.length
          ? `PDF diimpor dengan ${data.extractionWarnings.length} catatan untuk diperiksa.`
          : "PDF diimpor. Periksa hasil sebelum review.",
      );
    } catch {
      setError("Impor PDF gagal. Tempel konten manual.");
    } finally {
      setImportingPdf(false);
    }
  };

  const onPdfFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file later
    if (file) doImportPdf(file);
  };

  // ---- Export ----
  const copyArticle = async () => {
    const plain = `${draft.title}\n\n${blocksToText(draft.blocks)}`;
    const html = blocksToHtml([
      { id: "clipboard-title", type: "heading", level: 1, text: draft.title, content: [{ text: draft.title }] },
      ...draft.blocks,
    ]);
    try {
      if (navigator.clipboard && "write" in navigator.clipboard && typeof ClipboardItem !== "undefined") {
        await navigator.clipboard.write([
          new ClipboardItem({
            "text/html": new Blob([html], { type: "text/html" }),
            "text/plain": new Blob([plain], { type: "text/plain" }),
          }),
        ]);
      } else {
        await navigator.clipboard.writeText(plain);
      }
      showToast("Artikel disalin ke clipboard.");
    } catch {
      showToast("Izin clipboard ditolak. Pilih teks dan salin manual (Ctrl/Cmd+C).");
    }
  };

  const downloadReport = () => {
    if (!result) return;
    const md = buildMarkdownReport(draft.title || "Artikel", draft.blocks, result, isStale);
    const blob = new Blob([md], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = reportFileName(draft.title || "artikel", result.reviewedAt);
    a.click();
    URL.revokeObjectURL(url);
  };

  // ---- History ----
  const openHistory = async () => {
    setHistory(await listDrafts().catch(() => []));
    setShowHistory(true);
  };
  const openDraft = async (d: ArticleDraft) => {
    setDraft(d);
    setArticleType(d.articleType);
    const rev = await getReview(d.id);
    setResult(rev?.result ?? null);
    setIssues(rev ? rev.result.issues.map((i) => ({ ...i, status: rev.issueStatus[i.id] ?? i.status })) : []);
    setUndoStack({});
    setSelectedIssueId(null);
    setShowHistory(false);
    setTab("article");
  };
  const removeDraft = async (id: string) => {
    await deleteDraft(id);
    setHistory(await listDrafts().catch(() => []));
    if (id === draft.id) startNew();
  };
  const startNew = () => {
    const d = newDraft();
    setDraft(d);
    setArticleType(undefined);
    setResult(null);
    setIssues([]);
    setUndoStack({});
    setSelectedIssueId(null);
    setShowHistory(false);
    setTab("article");
  };

  const clearData = async () => {
    if (!confirm("Hapus SEMUA data lokal (draft, review, preferensi)? Tindakan ini tidak dapat dibatalkan.")) return;
    await clearAllData().catch(() => {});
    startNew();
    showToast("Seluruh data lokal dihapus.");
  };

  return (
    <div className="min-h-screen">
      <Header
        saveStatus={saveStatus}
        demoMode={result?.demoMode ?? false}
        onToggleTheme={toggleTheme}
        onOpenHistory={openHistory}
        onClearData={clearData}
      />

      {/* Toolbar */}
      <div className="sticky top-14 z-10 border-b border-line bg-surface-base/80 backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-2 px-4 py-2.5">
          <label className="sr-only" htmlFor="type">Tipe artikel</label>
          <select
            id="type"
            value={articleType ?? ""}
            onChange={(e) => setArticleType((e.target.value || undefined) as ArticleType | undefined)}
            className="h-9 rounded-lg bg-surface-raised px-3 text-sm text-ink ring-1 ring-line focus-ring"
          >
            <option value="">Pilih tipe…</option>
            {ARTICLE_TYPES.map((t) => (
              <option key={t} value={t}>
                {ARTICLE_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-1">
            <input
              value={importUrl}
              onChange={(e) => setImportUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doImport()}
              placeholder="Impor artikel dari URL"
              aria-label="Impor artikel dari URL"
              className="h-9 w-52 rounded-lg bg-surface-raised px-3 text-sm text-ink ring-1 ring-line focus-ring"
            />
            <Button size="sm" variant="secondary" onClick={doImport} disabled={importing}>
              {importing ? "Mengimpor…" : "Impor"}
            </Button>
          </div>

          <div>
            <input
              ref={pdfInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={onPdfFileSelected}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />
            <Button
              size="sm"
              variant="secondary"
              onClick={() => pdfInputRef.current?.click()}
              disabled={importingPdf}
              aria-label="Impor artikel dari PDF"
            >
              {importingPdf ? "Mengimpor PDF…" : "Impor PDF"}
            </Button>
          </div>

          <span className="text-xs text-ink-faint">
            {wordCount.toLocaleString("id-ID")} kata
          </span>

          <div className="ml-auto flex items-center gap-2">
            {isStale && (
              <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-600 ring-1 ring-amber-500/20 dark:text-amber-300">
                Review kedaluwarsa
              </span>
            )}
            <Button variant="primary" onClick={onReviewClick} disabled={loading || !!validation} title={validation ?? undefined}>
              {loading ? "Mereview…" : "Review artikel"}
            </Button>
          </div>
        </div>
        {validation && (
          <div className="mx-auto max-w-[1400px] px-4 pb-2">
            <p className="text-xs text-amber-600 dark:text-amber-300">{validation}</p>
          </div>
        )}
      </div>

      {/* Mobile tabs */}
      <div className="mx-auto max-w-[1400px] px-4 pt-3 lg:hidden">
        <div className="flex rounded-lg bg-surface-sunken p-1">
          {(["article", "review"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={cx(
                "flex-1 rounded-md py-1.5 text-sm font-medium focus-ring",
                tab === t ? "bg-surface-raised text-ink shadow-sm" : "text-ink-muted",
              )}
            >
              {t === "article" ? "Artikel" : "Review"}
            </button>
          ))}
        </div>
      </div>

      {/* Workspace */}
      <main className="mx-auto grid max-w-[1400px] gap-5 px-4 py-5 lg:grid-cols-[minmax(0,1fr)_minmax(360px,420px)]">
        {/* Editor column */}
        <div className={cx(tab === "article" ? "block" : "hidden", "min-w-0 lg:block")}>
          <Card className="min-w-0 p-5">
            {draft.sourceUrl && (
              <p className="mb-2 truncate text-xs text-ink-faint">Sumber: {draft.sourceUrl}</p>
            )}
            <input
              value={draft.title}
              onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
              placeholder="Judul artikel…"
              aria-label="Judul artikel"
              className="mb-3 w-full bg-transparent text-2xl font-semibold text-ink outline-none placeholder:text-ink-faint focus-ring"
            />
            {isStale && (
              <div className="mb-3 rounded-lg bg-amber-500/10 p-2.5 text-xs text-amber-700 ring-1 ring-amber-500/20 dark:text-amber-300">
                Artikel berubah sejak review terakhir. Jalankan review ulang untuk hasil terkini.
              </div>
            )}
            <TiptapEditor
              blocks={draft.blocks}
              issues={issues}
              selectedIssueId={selectedIssueId}
              undoable={new Set(Object.keys(undoStack))}
              onChange={(blocks: ArticleBlock[]) => setDraft((d) => ({ ...d, blocks }))}
              onSelectIssue={selectIssue}
              onApplyIssue={applyIssue}
              onUndoIssue={undoIssue}
              onDismissIssue={dismissIssue}
            />
          </Card>
        </div>

        {/* Inspector column */}
        <div className={cx(tab === "review" ? "block" : "hidden", "lg:block")}>
          {error && (
            <div className="mb-4 rounded-xl bg-rose-500/10 p-3 text-sm text-rose-700 ring-1 ring-rose-500/20 dark:text-rose-300">
              {error}{" "}
              <button onClick={runReview} className="font-medium underline focus-ring">
                Coba lagi
              </button>
            </div>
          )}

          {loading && (
            <Card className="space-y-3 p-5">
              <p className="text-sm font-medium text-ink">Sedang mereview…</p>
              <ol className="space-y-2" aria-live="polite">
                {STAGES.map((s, i) => (
                  <li key={i} className="flex items-center gap-2 text-sm">
                    <span
                      className={cx(
                        "grid h-5 w-5 place-items-center rounded-full text-xs",
                        i < stage
                          ? "bg-emerald-500 text-white"
                          : i === stage
                            ? "bg-accent text-white"
                            : "bg-surface-sunken text-ink-faint",
                      )}
                    >
                      {i < stage ? "✓" : i + 1}
                    </span>
                    <span className={i <= stage ? "text-ink" : "text-ink-faint"}>{s}</span>
                  </li>
                ))}
              </ol>
            </Card>
          )}

          {!loading && !result && !error && (
            <Card className="p-8 text-center">
              <p className="text-sm text-ink-muted">
                Hasil review akan muncul di sini. Pilih tipe artikel, tulis atau impor konten,
                lalu tekan <span className="font-medium text-ink">Review artikel</span>.
              </p>
            </Card>
          )}

          {!loading && result && (
            <div className="space-y-4">
              {result.language && !result.language.looksIndonesian && (
                <div className="rounded-xl bg-amber-500/10 p-3 text-xs text-amber-700 ring-1 ring-amber-500/20 dark:text-amber-300">
                  Artikel tampaknya bukan Bahasa Indonesia. Rubric MVP dikalibrasi untuk Bahasa
                  Indonesia, jadi hasil bisa kurang akurat.
                </div>
              )}
              <Inspector
                result={result}
                issues={issues}
                selectedIssueId={selectedIssueId}
                undoable={new Set(Object.keys(undoStack))}
                onSelectIssue={selectIssue}
                onApply={applyIssue}
                onUndo={undoIssue}
                onDismiss={dismissIssue}
              />
              <Card className="flex flex-wrap gap-2 p-4">
                <Button variant="secondary" onClick={copyArticle}>
                  Salin artikel
                </Button>
                <Button variant="secondary" onClick={downloadReport}>
                  Unduh laporan Markdown
                </Button>
              </Card>
            </div>
          )}
        </div>
      </main>

      {/* Privacy notice */}
      {pendingPrivacy && (
        <Modal onClose={() => setPendingPrivacy(false)} title="Sebelum mulai review">
          <p className="text-sm text-ink-muted">
            Penilaian artikel diproses oleh model AI gpt-5.6-terra. Karena sifat model AI, hasil review dapat bervariasi antar-percobaan dan
            berpotensi tidak konsisten. selalu lakukan pengecekan manual lebih lanjut sebelum
            menerbitkan artikel.
          </p>
          <div className="mt-4 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPendingPrivacy(false)}>
              Batal
            </Button>
            <Button variant="primary" onClick={acceptPrivacy}>
              Setuju & review
            </Button>
          </div>
        </Modal>
      )}

      {/* History drawer */}
      {showHistory && (
        <Modal onClose={() => setShowHistory(false)} title="Riwayat lokal">
          <div className="mb-3">
            <Button size="sm" variant="secondary" onClick={startNew}>
              + Draft baru
            </Button>
          </div>
          {history.length === 0 && <p className="text-sm text-ink-faint">Belum ada draft tersimpan.</p>}
          <ul className="max-h-80 space-y-2 overflow-y-auto thin-scroll">
            {history.map((d) => (
              <li key={d.id} className="flex items-center gap-2 rounded-lg bg-surface-sunken p-2.5">
                <button className="min-w-0 flex-1 text-left focus-ring" onClick={() => openDraft(d)}>
                  <p className="truncate text-sm font-medium text-ink">{d.title || "(tanpa judul)"}</p>
                  <p className="text-xs text-ink-faint">
                    {d.articleType ? ARTICLE_TYPE_LABELS[d.articleType] : "—"} ·{" "}
                    {new Date(d.updatedAt).toLocaleString("id-ID")}
                  </p>
                </button>
                <button
                  onClick={() => removeDraft(d.id)}
                  aria-label="Hapus draft"
                  className="h-8 w-8 rounded-md text-ink-faint hover:bg-rose-500/10 hover:text-rose-500 focus-ring"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-ink-faint">
            Data lokal tidak tersinkron dan dapat hilang jika data situs browser dibersihkan.
          </p>
        </Modal>
      )}

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2 rounded-lg bg-ink px-4 py-2 text-sm text-surface-base shadow-raised"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      className="fixed inset-0 z-30 grid place-items-center bg-black/40 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-surface-raised p-5 shadow-raised ring-1 ring-line"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="mb-3 text-base font-semibold text-ink">{title}</h2>
        {children}
      </div>
    </div>
  );
}
