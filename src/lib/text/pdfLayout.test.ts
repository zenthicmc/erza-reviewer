import { describe, expect, it } from "vitest";
import { pdfLayoutToBlocks, type PdfLayoutLine, type PdfLayoutSpan } from "./pdfLayout";

function span(
  text: string,
  x: number,
  options: Partial<PdfLayoutSpan> = {},
): PdfLayoutSpan {
  const fontSize = options.fontSize ?? 10;
  return {
    text,
    x,
    width: options.width ?? text.length * fontSize * 0.48,
    fontSize,
    fontFamily: options.fontFamily ?? "Arial",
    bold: options.bold ?? false,
    italic: options.italic ?? false,
  };
}

function line(
  page: number,
  y: number,
  spans: PdfLayoutSpan[],
): PdfLayoutLine {
  return { page, y, spans, text: spans.map((item) => item.text).join(" ") };
}

describe("pdfLayoutToBlocks", () => {
  it("imports larger PDF text as a heading instead of merging it into prose", () => {
    const result = pdfLayoutToBlocks([
      line(1, 740, [span("Profil dan Komposisi Empat Varian", 50, { fontSize: 17, bold: true })]),
      line(1, 710, [span("Label konsentrasi membantu pembaca memahami karakter setiap varian.", 50)]),
      line(1, 696, [span("Penjelasan berikut tetap menjadi bagian dari paragraf yang sama.", 50)]),
    ]);

    expect(result.detectedHeadings).toBe(1);
    expect(result.blocks[0]).toMatchObject({
      type: "heading",
      level: 1,
      text: "Profil dan Komposisi Empat Varian",
    });
    expect(result.blocks[1].type).toBe("paragraph");
    expect(result.blocks[1].text).toContain("Label konsentrasi");
    expect(result.blocks[1].text).toContain("bagian dari paragraf yang sama");
  });

  it("reconstructs columns into a native editor table", () => {
    const result = pdfLayoutToBlocks([
      line(1, 720, [
        span("Aspek", 40, { bold: true }),
        span("EDT", 160, { bold: true }),
        span("EDP", 250, { bold: true }),
        span("Parfum", 340, { bold: true }),
        span("Elixir", 445, { bold: true }),
      ]),
      line(1, 700, [
        span("Top notes", 40),
        span("Bergamot", 160),
        span("Bergamot", 250),
        span("Mandarin", 340),
        span("Rempah", 445),
      ]),
      line(1, 680, [
        span("Kesan", 40),
        span("Segar", 160),
        span("Hangat", 250),
        span("Lembut", 340),
        span("Pekat", 445),
      ]),
      line(1, 640, [span("Perjalanan Aroma", 40, { fontSize: 16, bold: true })]),
    ]);

    const table = result.blocks.find((block) => block.type === "table");
    expect(result.detectedTables).toBe(1);
    expect(table?.rows).toHaveLength(3);
    expect(table?.rows?.[0].map((cell) => cell.text)).toEqual([
      "Aspek", "EDT", "EDP", "Parfum", "Elixir",
    ]);
    expect(table?.rows?.[1].map((cell) => cell.text)).toEqual([
      "Top notes", "Bergamot", "Bergamot", "Mandarin", "Rempah",
    ]);
    expect(result.blocks.at(-1)).toMatchObject({ type: "heading", text: "Perjalanan Aroma" });
  });

  it("merges a table continued on the next page with the same repeated header", () => {
    const header = (page: number, y: number) => line(page, y, [
      span("Aspek", 40, { bold: true }),
      span("EDT", 160, { bold: true }),
      span("EDP", 270, { bold: true }),
    ]);
    const result = pdfLayoutToBlocks([
      header(1, 120),
      line(1, 100, [span("Konsentrasi", 40), span("Eau de Toilette", 160), span("Eau de Parfum", 270)]),
      header(2, 720),
      line(2, 700, [span("Top notes", 40), span("Bergamot", 160), span("Bergamot", 270)]),
    ]);

    expect(result.detectedTables).toBe(1);
    expect(result.blocks).toHaveLength(1);
    expect(result.blocks[0].rows).toHaveLength(3);
    expect(result.blocks[0].rows?.map((row) => row[0].text)).toEqual([
      "Aspek", "Konsentrasi", "Top notes",
    ]);
  });

  it("keeps bold and italic marks found in the PDF text layer", () => {
    const result = pdfLayoutToBlocks([
      line(1, 700, [
        span("Catatan:", 40, { bold: true, width: 44 }),
        span("aroma ini perlu diuji langsung karena hasilnya dapat berbeda pada setiap kulit.", 89, {
          italic: true,
        }),
      ]),
    ]);

    const content = result.blocks[0].content ?? [];
    expect(content[0]).toMatchObject({ text: "Catatan:", marks: ["bold"] });
    expect(content[1].marks).toEqual(["italic"]);
  });

  it("keeps long cell values in their left-edge column and joins wrapped rows", () => {
    const result = pdfLayoutToBlocks([
      line(1, 720, [
        span("Aspek", 40, { bold: true }),
        span("EDT", 160, { bold: true }),
        span("EDP", 270, { bold: true }),
      ]),
      line(1, 700, [
        span("Keluarg", 40, { width: 35 }),
        span("a", 75),
        span("Aromatic", 160, { width: 42 }),
        span("fougere", 204),
        span("Oriental", 270, { width: 38 }),
        span("fougere", 310),
      ]),
      line(1, 688, [
        span("aroma", 40),
        span("woody", 160),
        span("hangat", 270),
      ]),
      line(1, 666, [
        span("Tahun", 40, { width: 28 }),
        span("rilis", 70),
        span("2015", 160),
        span("2018", 270),
      ]),
    ]);

    const table = result.blocks[0];
    expect(table.type).toBe("table");
    expect(table.rows).toHaveLength(3);
    expect(table.rows?.[1].map((cell) => cell.text)).toEqual([
      "Keluarga aroma", "Aromatic fougere woody", "Oriental fougere hangat",
    ]);
    expect(table.rows?.[2].map((cell) => cell.text)).toEqual(["Tahun rilis", "2015", "2018"]);
  });

  it("uses larger baseline gaps to preserve separate PDF paragraphs", () => {
    const result = pdfLayoutToBlocks([
      line(1, 700, [span("Kalimat pertama berada pada baris pertama paragraf.", 40)]),
      line(1, 686, [span("Baris kedua masih meneruskan paragraf pertama dengan baik.", 40)]),
      line(1, 658, [span("Paragraf kedua dimulai setelah jarak vertikal yang lebih besar.", 40)]),
      line(1, 644, [span("Baris ini tetap berada dalam paragraf kedua.", 40)]),
    ]);

    expect(result.blocks.filter((block) => block.type === "paragraph")).toHaveLength(2);
    expect(result.blocks[0].text).toContain("Baris kedua");
    expect(result.blocks[1].text).toContain("Paragraf kedua");
  });

  it("restores spaces between adjacent PDF word items without splitting fragments", () => {
    const result = pdfLayoutToBlocks([
      line(1, 700, [
        span("Label", 40, { width: 25 }),
        span("konsen", 66, { width: 32 }),
        span("trasi", 98),
        span("memberi", 124, { width: 31 }),
        span("titik", 156),
        span("awal.", 181),
      ]),
    ]);

    expect(result.blocks[0].text).toBe("Label konsentrasi memberi titik awal.");
  });

  it("reassembles character-level PDF text using its explicit space glyphs", () => {
    let x = 40;
    const spans = [..."Memilih antara varian."].map((character) => {
      const item = span(character, x, { width: character === " " ? 2.2 : 5.1 });
      x += item.width + (character === " " ? 0.5 : 0.35);
      return item;
    });
    const result = pdfLayoutToBlocks([line(1, 700, spans)]);
    expect(result.blocks[0].text).toBe("Memilih antara varian.");
  });

  it("builds a multi-line table header and stops before following prose", () => {
    const result = pdfLayoutToBlocks([
      line(1, 645, [span("Label", 137), span("Rentang Konsentrasi", 213)]),
      line(1, 637, [span("Varian", 58), span("Karakteristik", 345)]),
      line(1, 629, [span("Konsentrasi", 137), span("Umum", 213)]),
      line(1, 604, [span("Dior Sauvage", 58), span("Eau de", 137), span("Cenderung lebih terang", 345)]),
      line(1, 596, [span("5-15%", 213)]),
      line(1, 588, [span("EDT", 58), span("Toilette", 137), span("dan cepat menyebar.", 345)]),
      line(1, 550, [span("Paragraf sesudah tabel harus tetap menjadi blok artikel biasa.", 58)]),
    ]);

    expect(result.blocks[0].type).toBe("table");
    expect(result.blocks[0].rows?.[0].map((cell) => cell.text)).toEqual([
      "Varian", "Label Konsentrasi", "Rentang Konsentrasi Umum", "Karakteristik",
    ]);
    expect(result.blocks[0].rows?.[1].map((cell) => cell.text)).toEqual([
      "Dior Sauvage EDT", "Eau de Toilette", "5-15%", "Cenderung lebih terang dan cepat menyebar.",
    ]);
    expect(result.blocks[1]).toMatchObject({
      type: "paragraph",
      text: "Paragraf sesudah tabel harus tetap menjadi blok artikel biasa.",
    });
  });

  it("removes repeated running headers and standalone page numbers", () => {
    const repeatedHeader = "Laporan Editorial Internal";
    const result = pdfLayoutToBlocks([
      line(1, 790, [span(repeatedHeader, 40)]),
      line(1, 760, [span("Isi halaman pertama cukup panjang dan berakhir di sini.", 40)]),
      line(1, 20, [span("1 / 3", 290)]),
      line(2, 790, [span(repeatedHeader, 40)]),
      line(2, 760, [span("Isi halaman kedua juga merupakan konten artikel.", 40)]),
      line(2, 20, [span("2 / 3", 290)]),
      line(3, 790, [span(repeatedHeader, 40)]),
      line(3, 760, [span("Isi halaman ketiga menutup keseluruhan artikel.", 40)]),
      line(3, 20, [span("3 / 3", 290)]),
      line(3, 12, [span("✦ 3 / 3 ✦", 280)]),
    ]);

    const text = result.blocks.map((block) => block.text).join(" ");
    expect(text).not.toContain(repeatedHeader);
    expect(text).not.toContain("1 / 3");
    expect(text).toContain("Isi halaman pertama");
    expect(text).toContain("Isi halaman ketiga");
  });
});
