import { describe, expect, it } from "vitest";
import { stripDocumentFurniture, stripNoiseBlocks } from "./noise";
import { plainTextToBlocks } from "./blocks";
import type { ArticleBlock } from "@/lib/domain/types";

function block(text: string, type: ArticleBlock["type"] = "paragraph"): ArticleBlock {
  return { id: Math.random().toString(36).slice(2), type, text };
}

describe("stripNoiseBlocks", () => {
  it("drops known junk phrases (share/nav/cookie prompts)", () => {
    const blocks = [
      block("Judul Artikel", "heading"),
      block("Bagikan"),
      block("Share this"),
      block("Baca juga: artikel lain"),
      block("Ini adalah isi artikel yang sesungguhnya dan cukup panjang."),
      block("Kami menggunakan cookie untuk pengalaman lebih baik."),
    ];
    const cleaned = stripNoiseBlocks(blocks);
    const texts = cleaned.map((b) => b.text);
    expect(texts).toContain("Judul Artikel");
    expect(texts).toContain("Ini adalah isi artikel yang sesungguhnya dan cukup panjang.");
    expect(texts).not.toContain("Bagikan");
    expect(texts).not.toContain("Share this");
    expect(texts.some((t) => t.toLowerCase().startsWith("baca juga"))).toBe(false);
    expect(texts.some((t) => t.toLowerCase().includes("cookie"))).toBe(false);
  });

  it("drops standalone page-number-like blocks", () => {
    const blocks = [block("12"), block("Page 3"), block("Halaman 4 dari 10"), block("Isi artikel yang panjang dan bermakna.")];
    const cleaned = stripNoiseBlocks(blocks);
    expect(cleaned).toHaveLength(1);
    expect(cleaned[0].text).toBe("Isi artikel yang panjang dan bermakna.");
  });

  it("removes every copy of a running header/footer repeated 3+ times", () => {
    const blocks = [
      block("Laporan Tahunan 2026 — Rahasia Perusahaan"),
      block("Paragraf pertama yang unik dan berisi konten sebenarnya."),
      block("Laporan Tahunan 2026 — Rahasia Perusahaan"),
      block("Paragraf kedua yang juga unik dan bermakna."),
      block("Laporan Tahunan 2026 — Rahasia Perusahaan"),
      block("Paragraf ketiga sebagai penutup artikel ini."),
    ];
    const cleaned = stripNoiseBlocks(blocks);
    const headerCount = cleaned.filter((b) => b.text === "Laporan Tahunan 2026 — Rahasia Perusahaan").length;
    expect(headerCount).toBe(0);
    expect(cleaned).toHaveLength(3);
  });

  it("does not touch normal repeated content that appears fewer than 3 times", () => {
    const blocks = [block("Poin penting."), block("Konten unik."), block("Poin penting.")];
    const cleaned = stripNoiseBlocks(blocks);
    expect(cleaned.filter((b) => b.text === "Poin penting.")).toHaveLength(2);
  });

  it("drops empty/whitespace-only blocks", () => {
    const blocks = [block("   "), block(""), block("Konten nyata di sini.")];
    expect(stripNoiseBlocks(blocks)).toHaveLength(1);
  });
});

describe("stripDocumentFurniture", () => {
  it("removes the perfume PDF header/page marker and keeps article text", () => {
    const source = [
      "perbandingan-perfume-dior",
      "PROFESSEUR : M.DA ROSBTS SIO BORDEAUX - LYCÉE GUSTAVE EIFFEL ✦ 1 / 4 ✦ Perbedaan Dior Sauvage EDT, EDP, Parfum, dan Elixir",
      "Isi halaman pertama.",
      "PROFESSEUR : M.DA ROSBTS SIO BORDEAUX - LYCÉE GUSTAVE EIFFEL ✦ 2 / 4 ✦ Isi halaman kedua.",
    ].join("\n");
    const result = stripDocumentFurniture(source);
    expect(result.text).not.toContain("PROFESSEUR");
    expect(result.text).not.toContain("1 / 4");
    expect(result.text).toContain("Perbedaan Dior Sauvage EDT, EDP, Parfum, dan Elixir");
    expect(result.text).toContain("Isi halaman kedua.");
    expect(result.removedCount).toBeGreaterThanOrEqual(2);
  });
});

describe("plainTextToBlocks dehyphenation", () => {
  it("merges a word wrapped with a hyphen across a line break", () => {
    const text = "Ini adalah contoh infor-\nmasi yang terpotong oleh baris.";
    const blocks = plainTextToBlocks(text);
    expect(blocks[0].text).toContain("informasi");
    expect(blocks[0].text).not.toContain("infor-");
  });

  it("still merges normal mid-paragraph line wraps without a hyphen", () => {
    const text = "Baris pertama tanpa tanda hubung\nlanjut ke baris kedua yang sama.";
    const blocks = plainTextToBlocks(text);
    expect(blocks).toHaveLength(1);
    expect(blocks[0].text).toBe("Baris pertama tanpa tanda hubung lanjut ke baris kedua yang sama.");
  });
});
