import { describe, expect, it, vi } from "vitest";

import {
  inferSourceCategory,
  getSourceDomainPlan,
  loadTrustedSources,
  parseTrustedSources,
  searchWithDomainFallback,
  selectDomainsForQuery,
} from "./sourceRegistry";

const MARKDOWN = `
| No. | Sumber | Domain | Kategori | Cakupan Data / Keterangan |
| ---: | --- | --- | --- | --- |
| 1 | Media A | [example.com](https://www.example.com/news) | Media | Berita umum. |
| 2 | Statistik | [stats.go.id](https://stats.go.id/) | Data Ekonomi | Inflasi dan ekonomi. |
| 3 | Duplikat | [example.com](https://example.com/lain) | Media | Harus dibuang. |
`;

describe("source registry", () => {
  it("mengambil domain hanya dari baris sumber dan membuang duplikat", () => {
    expect(parseTrustedSources(MARKDOWN)).toEqual([
      {
        name: "Media A",
        domain: "example.com",
        category: "Media",
        description: "Berita umum.",
      },
      {
        name: "Statistik",
        domain: "stats.go.id",
        category: "Data Ekonomi",
        description: "Inflasi dan ekonomi.",
      },
    ]);
  });

  it("memprioritaskan domain yang relevan dengan kueri", () => {
    const sources = parseTrustedSources(MARKDOWN);
    expect(selectDomainsForQuery(sources, "data inflasi ekonomi", 1)).toEqual([
      "stats.go.id",
    ]);
  });

  it("mendeteksi niche dari isi artikel", () => {
    expect(
      inferSourceCategory(
        "news",
        "Kejaksaan menetapkan tersangka dalam perkara korupsi dan menjelaskan proses hukum.",
      ),
    ).toBe("politics");
    expect(
      inferSourceCategory("review", "Ulasan parfum membahas aroma, harga, dan kekurangan produk."),
    ).toBe("product");
  });

  it("memuat registry news dan global dengan minimal 300 domain", () => {
    const plan = getSourceDomainPlan(
      "news",
      "Peristiwa terbaru yang belum cocok dengan niche tertentu.",
      "verifikasi kronologi peristiwa",
    );

    expect(plan.category).toBe("news");
    expect(plan.primary.length).toBeGreaterThan(0);
    expect(plan.fallback.length).toBeGreaterThan(0);
    expect(loadTrustedSources("global").length).toBeGreaterThanOrEqual(300);
    expect(loadTrustedSources("news").length).toBeGreaterThanOrEqual(300);
    expect(loadTrustedSources("politics").length).toBeGreaterThanOrEqual(300);
  });
});

describe("global source fallback", () => {
  it("tidak memanggil fallback ketika niche menghasilkan sumber", async () => {
    const search = vi.fn(async (domains?: string[]) =>
      domains?.includes("niche.id") ? [{ url: "https://niche.id/a" }] : [],
    );

    const results = await searchWithDomainFallback(
      ["niche.id"],
      ["global.id"],
      search,
    );

    expect(results).toEqual([{ url: "https://niche.id/a" }]);
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith(["niche.id"]);
  });

  it("memanggil global hanya setelah hasil niche kosong", async () => {
    const search = vi.fn(async (domains?: string[]) =>
      domains?.includes("global.id") ? [{ url: "https://global.id/a" }] : [],
    );

    const results = await searchWithDomainFallback(
      ["niche.id"],
      ["global.id"],
      search,
    );

    expect(results).toEqual([{ url: "https://global.id/a" }]);
    expect(search.mock.calls).toEqual([[ ["niche.id"] ], [ ["global.id"] ]]);
  });

  it("langsung memakai global ketika file kategori kosong", async () => {
    const search = vi.fn(async () => [{ url: "https://global.id/a" }]);

    await searchWithDomainFallback([], ["global.id"], search);

    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith(["global.id"]);
  });
});
