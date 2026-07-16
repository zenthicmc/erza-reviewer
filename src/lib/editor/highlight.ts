// Inline review annotations for Tiptap. Findings are rendered as ephemeral
// ProseMirror decorations, so they never become part of the article content
// or leak into copy/export/scoring.
import { Extension } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { ReviewIssue } from "@/lib/domain/types";
import { BLOCK_ID_ATTR } from "./blockId";

export type IssueHighlightState = {
  issues: ReviewIssue[];
  selectedIssueId: string | null;
};

export const issueHighlightPluginKey = new PluginKey<IssueHighlightState>("issueHighlights");

function quoteRangeInBlock(
  block: ProseMirrorNode,
  blockPosition: number,
  quote: string,
): { from: number; to: number } | null {
  const findInTextBlock = (
    node: ProseMirrorNode,
    contentPosition: number,
  ): { from: number; to: number } | null => {
    const offset = node.textContent.indexOf(quote);
    return offset < 0
      ? null
      : { from: contentPosition + offset, to: contentPosition + offset + quote.length };
  };

  if (block.isTextblock) return findInTextBlock(block, blockPosition + 1);

  let match: { from: number; to: number } | null = null;
  block.descendants((node, relativePosition) => {
    if (match || !node.isTextblock) return !match;
    // descendant positions are relative to the block's content start.
    match = findInTextBlock(node, blockPosition + 1 + relativePosition + 1);
    return match ? false : true;
  });
  return match;
}

export function buildIssueDecorations(
  doc: ProseMirrorNode,
  highlightState: IssueHighlightState,
): DecorationSet {
  const decorations: Decoration[] = [];
  const openIssues = highlightState.issues.filter(
    (issue) => issue.status === "open" && issue.originalQuote.trim().length > 0,
  );
  const issuesByBlock = new Map<string, ReviewIssue[]>();
  for (const issue of openIssues) {
    const group = issuesByBlock.get(issue.blockId) ?? [];
    group.push(issue);
    issuesByBlock.set(issue.blockId, group);
  }

  doc.descendants((node, position, parent) => {
    if (parent !== doc) return true;
    const blockId = node.attrs[BLOCK_ID_ATTR] as string | undefined;
    if (!blockId) return false;
    for (const issue of issuesByBlock.get(blockId) ?? []) {
      const range = quoteRangeInBlock(node, position, issue.originalQuote);
      if (!range) continue;
      const selected = issue.id === highlightState.selectedIssueId;
      decorations.push(
        Decoration.inline(
          range.from,
          range.to,
          {
            class: `review-issue-highlight review-issue-${issue.severity}${selected ? " is-selected" : ""}`,
            "data-review-issue-id": issue.id,
            "data-review-severity": issue.severity,
            role: "button",
            tabindex: "0",
            "aria-label": `Buka detail temuan ${issue.category}`,
          },
          { inclusiveStart: false, inclusiveEnd: false },
        ),
      );
    }
    return false;
  });

  return DecorationSet.create(doc, decorations);
}

export const IssueHighlights = Extension.create({
  name: "issueHighlights",

  addProseMirrorPlugins() {
    return [
      new Plugin<IssueHighlightState>({
        key: issueHighlightPluginKey,
        state: {
          init: () => ({ issues: [], selectedIssueId: null }),
          apply(transaction, value) {
            const meta = transaction.getMeta(issueHighlightPluginKey) as
              | IssueHighlightState
              | undefined;
            return meta ?? value;
          },
        },
        props: {
          decorations(state) {
            return buildIssueDecorations(
              state.doc,
              issueHighlightPluginKey.getState(state) ?? { issues: [], selectedIssueId: null },
            );
          },
        },
      }),
    ];
  },
});
