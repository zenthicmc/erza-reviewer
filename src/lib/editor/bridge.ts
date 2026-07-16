// Bidirectional bridge between the persisted ArticleBlock model and Tiptap.
// Plain `text` stays canonical for scoring, while rich fields preserve marks,
// heading levels, list type, and tables across imports and edits.
import type { JSONContent } from "@tiptap/core";
import type {
  ArticleBlock,
  BlockType,
  InlineContent,
  TableCell,
  TextMark,
} from "@/lib/domain/types";
import { shortId } from "@/lib/text/blocks";
import { BLOCK_ID_ATTR } from "./blockId";

function marksToJSON(node: InlineContent): Array<{ type: string; attrs?: Record<string, unknown> }> | undefined {
  const marks: Array<{ type: string; attrs?: Record<string, unknown> }> = (node.marks ?? []).map((mark) => ({
    type: mark === "strikethrough" ? "strike" : mark,
  }));
  if (node.href) marks.push({ type: "link", attrs: { href: node.href } });
  return marks.length ? marks : undefined;
}

function inlineToJSON(content: InlineContent[] | undefined, fallback = ""): JSONContent[] | undefined {
  const source: InlineContent[] = content?.length ? content : fallback ? [{ text: fallback }] : [];
  const nodes = source.filter((node) => node.text.length > 0).map((node) => ({
    type: "text",
    text: node.text,
    marks: marksToJSON(node),
  }));
  return nodes.length ? nodes : undefined;
}

function paragraph(content: InlineContent[] | undefined, fallback = ""): JSONContent {
  return { type: "paragraph", content: inlineToJSON(content, fallback) };
}

function tableCellToJSON(cell: TableCell): JSONContent {
  return {
    type: cell.kind === "header" ? "tableHeader" : "tableCell",
    attrs: {
      colspan: cell.colspan ?? 1,
      rowspan: cell.rowspan ?? 1,
      colwidth: null,
    },
    content: [paragraph(cell.content, cell.text)],
  };
}

export function blocksToTiptapJSON(blocks: ArticleBlock[]): JSONContent {
  const content: JSONContent[] = blocks.map((block) => {
    const attrs = { [BLOCK_ID_ATTR]: block.id };
    if (block.type === "heading") {
      return {
        type: "heading",
        attrs: { ...attrs, level: block.level ?? 2 },
        content: inlineToJSON(block.content, block.text),
      };
    }
    if (block.type === "quote") {
      return { type: "blockquote", attrs, content: [paragraph(block.content, block.text)] };
    }
    if (block.type === "list") {
      const items = block.items?.length
        ? block.items
        : block.text.split("\n").map((text) => [{ text }]);
      return {
        type: block.ordered ? "orderedList" : "bulletList",
        attrs,
        content: (items.length ? items : [[]]).map((item) => ({
          type: "listItem",
          content: [paragraph(item)],
        })),
      };
    }
    if (block.type === "table") {
      return {
        type: "table",
        attrs,
        content: (block.rows ?? []).map((row) => ({
          type: "tableRow",
          content: row.map(tableCellToJSON),
        })),
      };
    }
    if (block.type === "horizontalRule") return { type: "horizontalRule", attrs };
    return {
      type: "paragraph",
      attrs,
      content: inlineToJSON(block.content, block.text),
    };
  });
  return {
    type: "doc",
    content: content.length
      ? content
      : [{ type: "paragraph", attrs: { [BLOCK_ID_ATTR]: shortId("b") } }],
  };
}

function markFromJSON(mark: { type?: string }): TextMark | undefined {
  if (mark.type === "strike") return "strikethrough";
  if (["bold", "italic", "underline", "code"].includes(mark.type ?? "")) return mark.type as TextMark;
  return undefined;
}

function jsonToInline(node: JSONContent): InlineContent[] {
  const result: InlineContent[] = [];
  const walk = (current: JSONContent) => {
    if (current.type === "text") {
      const link = current.marks?.find((mark) => mark.type === "link");
      const marks = (current.marks ?? []).map(markFromJSON).filter(Boolean) as TextMark[];
      const next: InlineContent = {
        text: current.text ?? "",
        marks: marks.length ? marks : undefined,
        href: typeof link?.attrs?.href === "string" ? link.attrs.href : undefined,
      };
      const previous = result[result.length - 1];
      if (
        previous &&
        JSON.stringify(previous.marks ?? []) === JSON.stringify(next.marks ?? []) &&
        previous.href === next.href
      ) previous.text += next.text;
      else if (next.text) result.push(next);
      return;
    }
    if (current.type === "hardBreak") {
      result.push({ text: "\n" });
      return;
    }
    for (const child of current.content ?? []) walk(child);
  };
  walk(node);
  return result;
}

function cleanText(value: string): string {
  return value.replace(/[ \t]{2,}/g, " ").trim();
}

function inlinePlain(content: InlineContent[]): string {
  return cleanText(content.map((node) => node.text).join(""));
}

function tableFromJSON(node: JSONContent, id: string): ArticleBlock {
  const rows: TableCell[][] = (node.content ?? []).map((row) =>
    (row.content ?? []).map((cell) => {
      const content = jsonToInline(cell);
      return {
        kind: cell.type === "tableHeader" ? "header" : "data",
        text: inlinePlain(content),
        content,
        colspan: Number(cell.attrs?.colspan ?? 1) > 1 ? Number(cell.attrs?.colspan) : undefined,
        rowspan: Number(cell.attrs?.rowspan ?? 1) > 1 ? Number(cell.attrs?.rowspan) : undefined,
      };
    }),
  );
  return {
    id,
    type: "table",
    text: rows.map((row) => row.map((cell) => cell.text).join("\t")).join("\n"),
    rows,
  };
}

export function tiptapDocToBlocks(doc: JSONContent): ArticleBlock[] {
  return (doc.content ?? []).map((node): ArticleBlock => {
    const id = (node.attrs?.[BLOCK_ID_ATTR] as string | undefined) || shortId("b");
    if (node.type === "table") return tableFromJSON(node, id);
    if (node.type === "horizontalRule") return { id, type: "horizontalRule", text: "" };
    if (node.type === "bulletList" || node.type === "orderedList") {
      const items = (node.content ?? []).map((item) => jsonToInline(item));
      return {
        id,
        type: "list",
        ordered: node.type === "orderedList",
        text: items.map(inlinePlain).filter(Boolean).join("\n"),
        items,
      };
    }
    const content = jsonToInline(node);
    let type: BlockType = "paragraph";
    if (node.type === "heading") type = "heading";
    else if (node.type === "blockquote") type = "quote";
    return {
      id,
      type,
      text: inlinePlain(content),
      content,
      level:
        type === "heading"
          ? (Number(node.attrs?.level ?? 2) as 1 | 2 | 3 | 4 | 5 | 6)
          : undefined,
    };
  });
}
