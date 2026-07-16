import { describe, expect, it } from "vitest";
import { Schema } from "@tiptap/pm/model";
import type { ReviewIssue } from "@/lib/domain/types";
import { buildIssueDecorations } from "./highlight";

const schema = new Schema({
  nodes: {
    doc: { content: "block+" },
    paragraph: {
      group: "block",
      content: "inline*",
      attrs: { blockId: { default: null } },
    },
    text: { group: "inline" },
  },
});

function issue(overrides: Partial<ReviewIssue> = {}): ReviewIssue {
  return {
    id: "issue-1",
    severity: "major",
    category: "Ejaan",
    blockId: "block-1",
    originalQuote: "kalimat editor",
    explanation: "Perbaiki frasa ini.",
    replacement: "kalimat editorial",
    criterionIds: ["language"],
    status: "open",
    ...overrides,
  };
}

describe("buildIssueDecorations", () => {
  it("highlights only the exact quote inside its referenced block", () => {
    const text = "Ini kalimat editor yang perlu diperbaiki.";
    const doc = schema.node("doc", null, [
      schema.node("paragraph", { blockId: "block-1" }, [schema.text(text)]),
      schema.node("paragraph", { blockId: "block-2" }, [schema.text("kalimat editor lain")]),
    ]);
    const set = buildIssueDecorations(doc, {
      issues: [issue()],
      selectedIssueId: "issue-1",
    });
    const found = set.find();

    expect(found).toHaveLength(1);
    expect(found[0].from).toBe(1 + text.indexOf("kalimat editor"));
    expect(found[0].to).toBe(found[0].from + "kalimat editor".length);
  });

  it("does not decorate accepted, dismissed, stale, or unmatched findings", () => {
    const doc = schema.node("doc", null, [
      schema.node("paragraph", { blockId: "block-1" }, [schema.text("Ini kalimat editor.")]),
    ]);
    const set = buildIssueDecorations(doc, {
      issues: [
        issue({ id: "accepted", status: "accepted" }),
        issue({ id: "dismissed", status: "dismissed" }),
        issue({ id: "stale", status: "stale" }),
        issue({ id: "missing", originalQuote: "teks yang tidak ada" }),
      ],
      selectedIssueId: null,
    });
    expect(set.find()).toHaveLength(0);
  });
});
