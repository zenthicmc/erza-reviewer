"use client";

import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TableKit } from "@tiptap/extension-table";
import { Placeholder } from "@tiptap/extensions";
import { useEffect, useRef, useState } from "react";
import type { ArticleBlock, ReviewIssue } from "@/lib/domain/types";
import { BlockId } from "@/lib/editor/blockId";
import { IssueHighlights, issueHighlightPluginKey } from "@/lib/editor/highlight";
import { blocksToTiptapJSON, tiptapDocToBlocks } from "@/lib/editor/bridge";
import { SEVERITY } from "@/lib/ui/labels";
import { Badge, Button, cx } from "./ui";

function isSafeLinkUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
}

function ToolbarButton({
  active,
  onClick,
  label,
  children,
}: {
  active?: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      onMouseDown={(e) => e.preventDefault()} // keep editor selection/focus
      onClick={onClick}
      className={cx(
        "grid h-8 w-8 place-items-center rounded-md text-sm font-medium transition-colors focus-ring",
        active ? "bg-accent text-white" : "text-ink-muted hover:bg-surface-sunken hover:text-ink",
      )}
    >
      {children}
    </button>
  );
}

function IssuePopover({
  issue,
  canUndo,
  onApply,
  onUndo,
  onDismiss,
  onClose,
}: {
  issue: ReviewIssue;
  canUndo: boolean;
  onApply: () => void;
  onUndo: () => void;
  onDismiss: () => void;
  onClose: () => void;
}) {
  const severity = SEVERITY[issue.severity];
  return (
    <div
      className="review-issue-popover overflow-hidden rounded-xl bg-surface-raised shadow-raised ring-1 ring-line"
      role="dialog"
      aria-modal="false"
      aria-label={`Detail temuan ${issue.category}`}
      onMouseDown={(event) => event.stopPropagation()}
    >
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={severity.tone}>{severity.label}</Badge>
          <span className="text-sm font-medium text-ink">{issue.category}</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup detail temuan"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-lg text-ink-faint transition-colors hover:bg-surface-sunken hover:text-ink focus-ring"
        >
          ×
        </button>
      </div>

      <div className="space-y-3 px-4 pb-4 pt-3">
        {issue.replacement ? (
          <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr] sm:items-start">
            <p className="break-words rounded-lg bg-rose-500/[0.07] px-3 py-2 text-sm leading-relaxed text-rose-600 line-through decoration-rose-400 dark:text-rose-300">
              {issue.originalQuote}
            </p>
            <span className="hidden pt-2 text-ink-faint sm:block" aria-hidden="true">→</span>
            <p className="break-words rounded-lg bg-emerald-500/[0.08] px-3 py-2 text-sm leading-relaxed text-emerald-700 dark:text-emerald-300">
              {issue.replacement}
            </p>
          </div>
        ) : (
          <p className="break-words rounded-lg bg-surface-sunken px-3 py-2 text-sm italic leading-relaxed text-ink-muted">
            “{issue.originalQuote}”
          </p>
        )}
        <p className="text-sm leading-relaxed text-ink-muted">{issue.explanation}</p>
      </div>

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
        <Button size="sm" variant="ghost" onClick={onDismiss}>
          × Abaikan
        </Button>
        {canUndo ? (
          <Button size="sm" variant="secondary" onClick={onUndo}>
            Urungkan
          </Button>
        ) : (
          issue.replacement && (
            <Button size="sm" variant="primary" onClick={onApply}>
              ✓ Terapkan
            </Button>
          )
        )}
      </div>
    </div>
  );
}

export function TiptapEditor({
  blocks,
  issues,
  selectedIssueId,
  undoable,
  onChange,
  onSelectIssue,
  onApplyIssue,
  onUndoIssue,
  onDismissIssue,
  placeholder = "Tulis atau tempel artikel di sini…",
}: {
  blocks: ArticleBlock[];
  issues: ReviewIssue[];
  selectedIssueId: string | null;
  undoable: Set<string>;
  onChange: (blocks: ArticleBlock[]) => void;
  onSelectIssue: (issue: ReviewIssue) => void;
  onApplyIssue: (issue: ReviewIssue) => void;
  onUndoIssue: (issue: ReviewIssue) => void;
  onDismissIssue: (issue: ReviewIssue) => void;
  placeholder?: string;
}) {
  // Stable refs so the editor instance (created once) always calls the
  // latest callbacks without needing to be recreated on every parent render
  // (recreating it would reset cursor position and undo history).
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  // Signature of the blocks WE last emitted via onChange — lets the resync
  // effect below tell apart "the parent echoed our own change back down"
  // (skip, would reset cursor) from "blocks changed externally" (resync).
  const lastEmittedRef = useRef<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [popoverPosition, setPopoverPosition] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [popoverIssueId, setPopoverIssueId] = useState<string | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [1, 2, 3, 4, 5, 6] },
        link: { protocols: ["http", "https"], autolink: true, linkOnPaste: true, openOnClick: false },
        codeBlock: false,
      }),
      TableKit.configure({
        table: { resizable: false, HTMLAttributes: { class: "editor-table" } },
      }),
      BlockId,
      IssueHighlights,
      Placeholder.configure({ placeholder }),
    ],
    content: blocksToTiptapJSON(blocks),
    editorProps: {
      attributes: {
        class: "prose-editor focus:outline-none",
        "aria-label": "Editor artikel",
      },
    },
    onUpdate: ({ editor }) => {
      const newBlocks = tiptapDocToBlocks(editor.getJSON());
      lastEmittedRef.current = JSON.stringify(newBlocks);
      onChangeRef.current(newBlocks);
    },
  });

  // Resync editor content when `blocks` changes for reasons other than our
  // own onUpdate (import, history load, apply/undo suggestion, draft switch).
  useEffect(() => {
    if (!editor) return;
    const incoming = JSON.stringify(blocks);
    if (incoming === lastEmittedRef.current) return;
    editor.commands.setContent(blocksToTiptapJSON(blocks), { emitUpdate: false });
    lastEmittedRef.current = incoming;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [blocks, editor]);

  // Keep review decorations in ProseMirror plugin state. They are visual-only
  // and therefore never alter the article document or trigger autosave.
  useEffect(() => {
    if (!editor) return;
    editor.view.dispatch(
      editor.state.tr.setMeta(issueHighlightPluginKey, { issues, selectedIssueId }),
    );
  }, [editor, issues, selectedIssueId, blocks]);

  // Selecting a finding in the inspector scrolls to and emphasizes its quote.
  // The popover remains closed until the user explicitly clicks that quote.
  useEffect(() => {
    if (!selectedIssueId || !containerRef.current) {
      setPopoverPosition(null);
      setPopoverIssueId(null);
      return;
    }
    const container = containerRef.current;
    let firstFrame = 0;
    let secondFrame = 0;

    const locate = (scroll: boolean) => {
      const escaped = window.CSS?.escape
        ? window.CSS.escape(selectedIssueId)
        : selectedIssueId.replace(/["\\]/g, "\\$&");
      const annotation = container.querySelector<HTMLElement>(
        `[data-review-issue-id="${escaped}"]`,
      );
      if (!annotation) {
        setPopoverPosition(null);
        return;
      }
      if (scroll) annotation.scrollIntoView({ behavior: "smooth", block: "center" });
      if (popoverIssueId !== selectedIssueId) {
        setPopoverPosition(null);
        return;
      }
      const rects = annotation.getClientRects();
      const quoteRect = rects[rects.length - 1] ?? annotation.getBoundingClientRect();
      const containerRect = container.getBoundingClientRect();
      const width = Math.min(520, Math.max(280, containerRect.width - 16));
      const desiredLeft = quoteRect.left - containerRect.left;
      const left = Math.max(8, Math.min(desiredLeft, containerRect.width - width - 8));
      setPopoverPosition({
        top: quoteRect.bottom - containerRect.top + 10,
        left,
        width,
      });
    };

    firstFrame = requestAnimationFrame(() => {
      locate(true);
      secondFrame = requestAnimationFrame(() => locate(false));
    });
    const onResize = () => locate(false);
    window.addEventListener("resize", onResize);
    return () => {
      cancelAnimationFrame(firstFrame);
      cancelAnimationFrame(secondFrame);
      window.removeEventListener("resize", onResize);
    };
  }, [selectedIssueId, popoverIssueId, issues, blocks]);

  useEffect(() => {
    if (!popoverIssueId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setPopoverIssueId(null);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [popoverIssueId]);

  if (!editor) {
    return <div className="min-h-[200px] animate-pulse rounded-lg bg-surface-sunken" />;
  }

  const setLink = () => {
    const previous = editor.getAttributes("link").href as string | undefined;
    const url = window.prompt("Masukkan URL tautan (http/https):", previous ?? "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    if (!isSafeLinkUrl(url)) {
      window.alert("Hanya tautan http/https yang diperbolehkan.");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  const activateIssueFromTarget = (target: EventTarget | null): boolean => {
    const element = target instanceof Element
      ? target.closest<HTMLElement>("[data-review-issue-id]")
      : null;
    const issue = element
      ? issues.find((candidate) => candidate.id === element.dataset.reviewIssueId)
      : undefined;
    if (!issue) return false;
    onSelectIssue(issue);
    setPopoverIssueId(issue.id);
    return true;
  };

  const selectedIssue = popoverIssueId
    ? issues.find((issue) => issue.id === popoverIssueId) ?? null
    : null;

  return (
    <div className="min-w-0 max-w-full">
      <div className="mb-2 flex flex-wrap items-center gap-1 border-b border-line pb-2" role="toolbar" aria-label="Format teks">
        <ToolbarButton label="Tebal" active={editor.isActive("bold")} onClick={() => editor.chain().focus().toggleBold().run()}>
          B
        </ToolbarButton>
        <ToolbarButton label="Miring" active={editor.isActive("italic")} onClick={() => editor.chain().focus().toggleItalic().run()}>
          <span className="italic">I</span>
        </ToolbarButton>
        <ToolbarButton label="Garis bawah" active={editor.isActive("underline")} onClick={() => editor.chain().focus().toggleUnderline().run()}>
          <span className="underline">U</span>
        </ToolbarButton>
        <ToolbarButton label="Coret" active={editor.isActive("strike")} onClick={() => editor.chain().focus().toggleStrike().run()}>
          <span className="line-through">S</span>
        </ToolbarButton>
        <ToolbarButton
          label="Heading"
          active={editor.isActive("heading", { level: 2 })}
          onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()}
        >
          H
        </ToolbarButton>
        <ToolbarButton
          label="Daftar"
          active={editor.isActive("bulletList")}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          •
        </ToolbarButton>
        <ToolbarButton
          label="Daftar bernomor"
          active={editor.isActive("orderedList")}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          1.
        </ToolbarButton>
        <ToolbarButton
          label="Kutipan"
          active={editor.isActive("blockquote")}
          onClick={() => editor.chain().focus().toggleBlockquote().run()}
        >
          "
        </ToolbarButton>
        <ToolbarButton label="Tautan" active={editor.isActive("link")} onClick={setLink}>
          🔗
        </ToolbarButton>
        <ToolbarButton
          label={editor.isActive("table") ? "Hapus tabel" : "Sisipkan tabel"}
          active={editor.isActive("table")}
          onClick={() => {
            if (editor.isActive("table")) editor.chain().focus().deleteTable().run();
            else editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
          }}
        >
          ▦
        </ToolbarButton>
        <span className="mx-1 h-5 w-px bg-line" aria-hidden="true" />
        <ToolbarButton label="Urungkan" onClick={() => editor.chain().focus().undo().run()}>
          ↺
        </ToolbarButton>
        <ToolbarButton label="Ulangi" onClick={() => editor.chain().focus().redo().run()}>
          ↻
        </ToolbarButton>
      </div>
      <div
        ref={containerRef}
        className="relative min-w-0 max-w-full"
        onClick={(event) => activateIssueFromTarget(event.target)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          if (activateIssueFromTarget(event.target)) event.preventDefault();
        }}
      >
        <EditorContent editor={editor} />
        {selectedIssue && popoverPosition && (
          <div
            className="absolute z-20"
            style={{
              top: popoverPosition.top,
              left: popoverPosition.left,
              width: popoverPosition.width,
            }}
          >
            <IssuePopover
              issue={selectedIssue}
              canUndo={undoable.has(selectedIssue.id)}
              onApply={() => onApplyIssue(selectedIssue)}
              onUndo={() => onUndoIssue(selectedIssue)}
              onDismiss={() => onDismissIssue(selectedIssue)}
              onClose={() => setPopoverIssueId(null)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
