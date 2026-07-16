import { describe, expect, it } from "vitest";
import { plainTextToBlocks } from "./blocks";
import { stripDocumentFurniture } from "./noise";
import { removeDuplicateTitle, resolvePdfTitle, resolveUrlTitle } from "./title";
import { parseImportedContent } from "@/lib/security/sanitize";

describe("import title resolution", () => {
  it("prefers H1 over conflicting metadata", () => {
    const raw = `<meta property="og:title" content="Judul metadata"><h1>Judul artikel asli</h1><p>Isi.</p>`;
    const blocks = parseImportedContent(raw).blocks;
    const result = resolveUrlTitle({ rawContent: raw, blocks, tavilyTitle: "Judul Tavily", url: "https://example.com/post" });
    expect(result.title).toBe("Judul artikel asli");
    expect(result.titleSource).toBe("h1");
    expect(result.warnings).toHaveLength(1);
  });

  it("resolves the perfume fixture title after removing repeated PDF furniture", () => {
    const source = [
      "perbandingan-perfume-dior",
      "PROFESSEUR : M.DA ROSBTS SIO BORDEAUX - LYCÉE GUSTAVE EIFFEL ✦ 1 / 4 ✦ Perbedaan Dior Sauvage EDT, EDP, Parfum, dan Elixir Memilih antara keempat varian bisa membingungkan.",
      "PROFESSEUR : M.DA ROSBTS SIO BORDEAUX - LYCÉE GUSTAVE EIFFEL ✦ 2 / 4 ✦ Profil dan komposisi.",
    ].join("\n");
    const cleaned = stripDocumentFurniture(source).text;
    const result = resolvePdfTitle({
      cleanedText: cleaned,
      blocks: plainTextToBlocks(cleaned),
      metadataTitle: "perbandingan-perfume-dior",
      fileName: "perbandingan-perfume-dior.pdf",
    });
    expect(result.title).toBe("Perbedaan Dior Sauvage EDT, EDP, Parfum, dan Elixir");
    expect(result.titleSource).toBe("pdf_heading");
  });

  it("prefers a reconstructed PDF heading over an incomplete raw text line", () => {
    const blocks = [
      {
        id: "title",
        type: "heading" as const,
        level: 1 as const,
        text: "Perbedaan Dior Sauvage EDT, EDP, Parfum, dan Elixir",
      },
      { id: "body", type: "paragraph" as const, text: "Isi artikel dimulai di sini." },
    ];
    const result = resolvePdfTitle({
      cleanedText: "Perbedaan Dior Sauvage EDT\nEDP, Parfum, dan Elixir\nIsi artikel dimulai di sini.",
      blocks,
      fileName: "artikel.pdf",
    });
    expect(result.title).toBe("Perbedaan Dior Sauvage EDT, EDP, Parfum, dan Elixir");
  });

  it("removes a duplicate title split across multiple leading PDF blocks", () => {
    const blocks = [
      { id: "t1", type: "heading" as const, level: 1 as const, text: "Perbedaan Dior Sauvage" },
      { id: "t2", type: "heading" as const, level: 1 as const, text: "EDT, EDP, Parfum, dan Elixir" },
      { id: "body", type: "paragraph" as const, text: "Memilih antara keempat varian membutuhkan perbandingan." },
    ];
    const result = removeDuplicateTitle(
      blocks,
      "Perbedaan Dior Sauvage EDT, EDP, Parfum, dan Elixir",
    );
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe("body");
  });

  it("keeps introductory text that follows a duplicate title in the same block", () => {
    const blocks = [{
      id: "mixed",
      type: "heading" as const,
      level: 1 as const,
      text: "Judul Artikel Sangat Lengkap Isi artikel dimulai di sini.",
    }];
    const result = removeDuplicateTitle(blocks, "Judul Artikel Sangat Lengkap");
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      id: "mixed",
      type: "paragraph",
      text: "Isi artikel dimulai di sini.",
    });
  });
});
