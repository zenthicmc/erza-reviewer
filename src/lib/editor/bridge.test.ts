import { describe, expect, it } from "vitest";
import { blocksToTiptapJSON, tiptapDocToBlocks } from "./bridge";
import type { ArticleBlock } from "@/lib/domain/types";

describe("blocksToTiptapJSON -> tiptapDocToBlocks round trip", () => {
  it("preserves id, type, and text for each block type", () => {
    const blocks: ArticleBlock[] = [
      { id: "b1", type: "heading", text: "Judul Artikel" },
      { id: "b2", type: "paragraph", text: "Paragraf pembuka yang menjelaskan konteks." },
      { id: "b3", type: "quote", text: "Ini adalah kutipan penting." },
      { id: "b4", type: "list", text: "Item pertama\nItem kedua\nItem ketiga" },
    ];
    const doc = blocksToTiptapJSON(blocks);
    const roundTripped = tiptapDocToBlocks(doc);

    expect(roundTripped).toHaveLength(4);
    expect(roundTripped[0]).toMatchObject({ id: "b1", type: "heading", text: "Judul Artikel" });
    expect(roundTripped[1]).toMatchObject({
      id: "b2",
      type: "paragraph",
      text: "Paragraf pembuka yang menjelaskan konteks.",
    });
    expect(roundTripped[2]).toMatchObject({ id: "b3", type: "quote", text: "Ini adalah kutipan penting." });
    expect(roundTripped[3]).toMatchObject({
      id: "b4",
      type: "list",
      text: "Item pertama\nItem kedua\nItem ketiga",
    });
  });

  it("produces a valid doc node shape Tiptap/ProseMirror expects", () => {
    const doc = blocksToTiptapJSON([{ id: "x", type: "paragraph", text: "Halo" }]);
    expect(doc.type).toBe("doc");
    expect(doc.content?.[0]).toMatchObject({
      type: "paragraph",
      attrs: { blockId: "x" },
      content: [{ type: "text", text: "Halo" }],
    });
  });

  it("falls back to a single empty paragraph for an empty article", () => {
    const doc = blocksToTiptapJSON([]);
    expect(doc.content).toHaveLength(1);
    expect(doc.content?.[0].type).toBe("paragraph");
  });

  it("omits the content key entirely for an empty text block (valid ProseMirror shape)", () => {
    const doc = blocksToTiptapJSON([{ id: "e1", type: "paragraph", text: "" }]);
    expect(doc.content?.[0].content).toBeUndefined();
  });

  it("round-trips an empty paragraph back to empty text (not dropped)", () => {
    const blocks: ArticleBlock[] = [{ id: "e1", type: "paragraph", text: "" }];
    const roundTripped = tiptapDocToBlocks(blocksToTiptapJSON(blocks));
    expect(roundTripped).toHaveLength(1);
    expect(roundTripped[0]).toMatchObject(blocks[0]);
  });

  it("preserves heading level, inline marks, link, ordered list, and table", () => {
    const blocks: ArticleBlock[] = [
      {
        id: "h1",
        type: "heading",
        level: 3,
        text: "Profil penting",
        content: [
          { text: "Profil ", marks: ["bold"] },
          { text: "penting", href: "https://example.com/" },
        ],
      },
      {
        id: "l1",
        type: "list",
        ordered: true,
        text: "Satu\nDua",
        items: [[{ text: "Satu", marks: ["italic"] }], [{ text: "Dua" }]],
      },
      {
        id: "t1",
        type: "table",
        text: "Varian\tHarga\nEDT\t100",
        rows: [
          [
            { kind: "header", text: "Varian", content: [{ text: "Varian" }] },
            { kind: "header", text: "Harga", content: [{ text: "Harga" }] },
          ],
          [
            { kind: "data", text: "EDT", content: [{ text: "EDT" }] },
            { kind: "data", text: "100", content: [{ text: "100" }] },
          ],
        ],
      },
    ];
    const result = tiptapDocToBlocks(blocksToTiptapJSON(blocks));
    expect(result[0]).toMatchObject(blocks[0]);
    expect(result[1]).toMatchObject(blocks[1]);
    expect(result[2]).toMatchObject(blocks[2]);
  });

  it("generates a fresh id when a top-level node has no blockId attr", () => {
    const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "hi" }] }] };
    const blocks = tiptapDocToBlocks(doc);
    expect(blocks[0].id).toBeTruthy();
    expect(blocks[0].text).toBe("hi");
  });
});
