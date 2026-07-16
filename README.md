# Erza AI Reviewer

Workspace editorial berbasis web untuk memeriksa kualitas artikel **sebelum diterbitkan**:
proofreading, penilaian berbobot per tipe artikel, sinyal AI-likeness, dan fact-check berbasis
sumber. Implementasi dari [`prd2.md`](./prd2.md) (v2.1).

**Tech stack:** Next.js (App Router) · TypeScript · Tailwind CSS · Azure AI Foundry · Tavily.
Desain: clean, modern, minimalist, SaaS-like (mode terang & gelap).

## Menjalankan

```bash
npm install
cp .env.example .env.local   # isi kredensial (opsional — lihat Demo mode)
npm run dev                  # http://localhost:3000
```

- `npm run build` — build produksi
- `npm test` — unit test scoring (bobot rubric, batas readiness, blend AI-likeness, hard gate)

## Demo mode

Jika `AZURE_AI_*` kosong, aplikasi berjalan dalam **demo mode**: analisis dilakukan oleh
heuristik lokal deterministik (`src/lib/server/heuristics.ts`), tanpa fact-check web. Ini membuat
seluruh alur dapat dijalankan tanpa kredensial. Isi kredensial Azure (dan Tavily untuk impor URL
+ pencarian sumber) untuk analisis penuh.

## Peta kode

| Area | Lokasi |
|---|---|
| Tipe domain & rubric | `src/lib/domain/` |
| Scoring deterministik (§7) | `src/lib/scoring/score.ts` (+ `score.test.ts`) |
| Pipeline review (§10.5) | `src/lib/server/review.ts` |
| Azure / Tavily clients | `src/lib/server/{azure,tavily}.ts` |
| Heuristik demo | `src/lib/server/heuristics.ts` |
| Guard SSRF & sanitasi | `src/lib/security/` |
| Penyimpanan IndexedDB | `src/lib/storage/db.ts` |
| Laporan Markdown | `src/lib/report/markdown.ts` |
| API routes | `src/app/api/{import,import-pdf,review}/route.ts` |
| PDF extraction | `src/lib/server/pdf.ts`, `plainTextToBlocks` in `src/lib/text/blocks.ts` |
| UI workspace | `src/app/page.tsx`, `src/components/` |

> Catatan: impor PDF (`/api/import-pdf`) adalah perluasan lingkup di luar non-sasaran MVP
> `prd2.md` §3.3 ("Impor DOCX/PDF..."), ditambahkan atas permintaan langsung. Batas: 15 MB,
> 60 halaman, teks murni (PDF hasil pindai/gambar tanpa lapisan teks akan ditolak dengan pesan
> yang jelas). Karena PDF tidak membawa struktur heading/daftar, hasil impor selalu berupa blok
> paragraf — pengguna dapat mengubah tipe blok manual di editor.

## Prinsip penting (dari PRD)

- Skor akhir dihitung **deterministik di backend**, bukan di model. Model hanya memberi nilai
  per kriteria + alasan.
- `rawScore = qualityScore × 0.85 + (100 − aiLikeness) × 0.15`; saat `insufficient_text`,
  `rawScore = qualityScore`.
- AI-likeness **bukan** bukti kepengarangan, tidak mengaktifkan hard gate, dan selalu disertai
  disclaimer + bukti kutipan.
- Kegagalan Tavily/Azure **tidak** memfabrikasi hasil; klaim tanpa bukti → `unverified`.
- Konten artikel disimpan **hanya di browser** (IndexedDB), tidak di server.
