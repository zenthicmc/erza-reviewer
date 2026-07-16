import { describe, expect, it } from "vitest";
import { parseImportedContent } from "./sanitize";

describe("parseImportedContent", () => {
  it("preserves Markdown headings, marks, links, ordered lists, and tables", () => {
    const markdown = `# Judul sumber

Paragraf dengan **tebal**, *miring*, <u>garis bawah</u>, dan [tautan](https://example.com).

1. Pertama
2. Kedua

| Varian | Harga |
|---|---:|
| EDT | Rp 100 |`;
    const result = parseImportedContent(markdown);
    expect(result.sourceFormat).toBe("markdown");
    expect(result.blocks[0]).toMatchObject({ type: "heading", level: 1, text: "Judul sumber" });
    expect(result.blocks[1].content).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ text: "tebal", marks: ["bold"] }),
        expect.objectContaining({ text: "miring", marks: ["italic"] }),
        expect.objectContaining({ text: "garis bawah", marks: ["underline"] }),
        expect.objectContaining({ text: "tautan", href: "https://example.com/" }),
      ]),
    );
    expect(result.blocks[2]).toMatchObject({ type: "list", ordered: true });
    expect(result.blocks[3]).toMatchObject({ type: "table" });
    expect(result.blocks[3].rows).toHaveLength(2);
  });

  it("sanitizes HTML while retaining supported formatting and table cells", () => {
    const html = `<script>alert(1)</script><h1>Judul</h1><p><strong>Tebal</strong> dan <em>miring</em></p><table><tr><th>A</th><th>B</th></tr><tr><td>1</td><td>2</td></tr></table>`;
    const result = parseImportedContent(html);
    expect(result.sourceFormat).toBe("html");
    expect(result.blocks.map((block) => block.type)).toEqual(["heading", "paragraph", "table"]);
    expect(result.blocks[1].text).toBe("Tebal dan miring");
    expect(result.blocks[2].rows?.[0][0].kind).toBe("header");
    expect(JSON.stringify(result.blocks)).not.toContain("alert(1)");
  });
});
