# Product Requirements Document — Erza AI Reviewer (v2.2)

| Atribut | Nilai |
|---|---|
| Status | Draft siap implementasi |
| Versi | 2.2 |
| Tanggal | 15 Juli 2026 |
| Pemilik | Product & Engineering |
| Platform | Web responsif |
| Bahasa MVP | Bahasa Indonesia |
| Tech stack | Next.js (App Router) · TypeScript · Tailwind CSS · Azure AI Foundry · Tavily |
| Gaya desain | Clean · modern · minimalist · SaaS-like (mendukung mode terang & gelap) |

> Catatan: dokumen ini adalah versi 2 yang berdiri sendiri. `prd.md` (v1.1) tetap dipertahankan sebagai referensi/pembanding. Perbedaan utama v2 dirangkum di [Lampiran A](#lampiran-a--perubahan-dari-v11); perubahan v2.0 → v2.1 di [Lampiran B](#lampiran-b--perubahan-v20--v21); perubahan impor v2.1 → v2.2 di [Lampiran C](#lampiran-c--perubahan-v21--v22).

---

## 1. Ringkasan produk

Erza AI Reviewer adalah workspace editorial berbasis web untuk memeriksa kualitas artikel **sebelum diterbitkan**. Pengguna menulis, menempel, atau mengimpor artikel dari URL, memilih tipe artikel, lalu meminta agent melakukan **proofreading**, **penilaian berbobot (scoring)**, dan **verifikasi klaim faktual**.

Produk memberikan skor kesiapan terbit, alasan per kriteria, temuan yang terhubung ke bagian artikel, saran pengganti yang dapat diterapkan satu per satu, sinyal gaya AI (AI-likeness), serta bukti dari sumber web. **Keputusan akhir tetap berada pada pengguna**; agent tidak menerbitkan artikel dan tidak menulis ulang keseluruhan artikel secara otomatis.

Alur inti:

```text
Tulis / tempel / impor URL  →  pilih tipe artikel  →  Review artikel
      →  skor + status kesiapan + kriteria + temuan + fact-check + AI-likeness
      →  terapkan saran satu per satu  →  salin artikel / unduh laporan Markdown
```

MVP dibangun dengan **Next.js, TypeScript, dan Tailwind CSS**. **Azure AI Foundry** digunakan untuk analisis terstruktur (structured output JSON Schema); **Tavily** digunakan untuk impor URL dan pencarian sumber. Artikel dan hasil review disimpan **hanya di browser** pengguna (IndexedDB), tanpa akun dan tanpa penyimpanan artikel di server.

## 2. Masalah dan peluang

### 2.1 Masalah

Proses review artikel sering tidak konsisten karena setiap editor punya fokus dan standar berbeda. Proofreading manual memakan waktu, dan alat koreksi umum biasanya hanya mendeteksi kesalahan bahasa tanpa memahami kebutuhan spesifik artikel berita, review, SEO, opini, atau tutorial.

Masalah utama:

- Tidak ada rubric tunggal yang menjelaskan **mengapa** artikel siap atau belum siap terbit.
- Kesalahan bahasa, struktur, argumentasi, dan klaim faktual tersebar di banyak tahap pemeriksaan.
- Saran AI sering generik, tidak merujuk bagian artikel, atau mengubah suara penulis berlebihan.
- Hasil fact-check sering tidak transparan karena tidak menyertakan sumber yang dapat dibuka.
- Tim editorial butuh alat cepat tanpa mengubah CMS atau alur penerbitan yang sudah ada.

### 2.2 Peluang

Erza AI Reviewer menggabungkan **proofreading + rubric per tipe artikel + fact-check berbasis sumber** dalam satu workspace. Hasil review dibuat dapat ditindaklanjuti dan dapat diaudit, bukan sekadar skor atau teks hasil rewrite.

## 3. Tujuan dan indikator keberhasilan

### 3.1 Tujuan MVP

1. Standar review yang konsisten untuk **lima tipe artikel** berbahasa Indonesia.
2. Menjelaskan skor melalui kriteria, temuan, dan bukti yang dapat diperiksa pengguna.
3. Mempercepat revisi dengan saran pengganti yang dapat diterapkan dan dibatalkan satu per satu.
4. Memverifikasi maksimal **10 klaim objektif** paling material tanpa menganggap ketiadaan hasil pencarian sebagai bukti kesalahan.
5. Menjaga draft pengguna ketika layanan AI atau pencarian gagal.
6. Membantu editor menemukan bagian yang terasa generik/berpola seperti keluaran AI **tanpa** mengklaim siapa penulisnya.

### 3.2 Indikator keberhasilan

- ≥80% pengguna uji menyelesaikan alur input hingga menyalin artikel revisi tanpa bantuan.
- ≥90% temuan yang ditampilkan menavigasikan pengguna ke bagian artikel yang benar.
- 100% skor akhir dapat ditelusuri ke nilai dan bobot per kriteria serta komponen kealamian gaya (AI-likeness).
- 100% sitasi yang ditampilkan berasal dari hasil Tavily pada review yang sama.
- 100% hasil AI-likeness menyertakan indikator tekstual, kutipan pendukung, dan disclaimer keterbatasan.
- ≥95% review artikel ≤2.000 kata selesai dalam **90 detik** saat layanan eksternal sehat; artikel 2.000–5.000 kata selesai dalam **150 detik** (lihat [§11.3](#113-reliability)).
- Tidak ada kehilangan draft akibat kegagalan Azure, Tavily, atau refresh halaman.

### 3.3 Non-sasaran MVP

- Akun, role, workspace tim, komentar, atau kolaborasi real-time.
- Rubric yang dapat dibuat/diubah pengguna.
- Artikel selain Bahasa Indonesia (lihat penanganan di [§13](#13-error-states)).
- Unggah file DOCX/PDF langsung atau ekspor laporan PDF/JSON. Pipeline tetap membersihkan artefak bergaya PDF jika artefak itu muncul pada konten hasil ekstraksi URL atau paste.
- Penulisan ulang otomatis untuk keseluruhan artikel.
- Deteksi plagiarisme atau pelanggaran hak cipta.
- Penentuan definitif apakah artikel ditulis manusia atau AI, identifikasi model pembuat, atau penggunaan skor AI-likeness sebagai bukti pelanggaran.
- Publikasi langsung ke CMS.
- Pemeriksaan gambar, video, atau audio.
- Jaminan kebenaran absolut; hasil agent tetap alat bantu editorial.

## 4. Pengguna sasaran

### 4.1 Persona utama: editor

Editor memastikan artikel memenuhi standar publikasi. Ia butuh ringkasan kesiapan, prioritas perbaikan, alasan yang dapat diaudit, dan sumber untuk memeriksa klaim penting.

### 4.2 Persona sekunder: writer

Writer memeriksa draf mandiri sebelum menyerahkannya ke editor. Ia butuh koreksi bahasa spesifik, saran yang tidak menghilangkan suara tulisan, dan cara cepat menghasilkan versi yang lebih siap.

### 4.3 Batasan persona MVP

Meski ditujukan untuk tim editorial, setiap perangkat bertindak sebagai **workspace mandiri**. Tidak ada identitas pengguna, status approval personal, atau sinkronisasi lintas perangkat.

## 5. User stories

- Sebagai writer, saya ingin menempel artikel dan memilih tipenya agar review memakai standar yang sesuai.
- Sebagai editor, saya ingin mengimpor artikel dari URL agar tidak perlu menyalin isi halaman manual.
- Sebagai editor, saya ingin tahu alasan di balik skor agar dapat menilai apakah rekomendasi agent masuk akal.
- Sebagai writer, saya ingin memilih saran satu per satu agar suara tulisan tidak berubah tanpa persetujuan saya.
- Sebagai editor, saya ingin membuka sumber fact-check agar dapat mengonfirmasi klaim mandiri.
- Sebagai editor, saya ingin melihat bagian yang terasa generik/berpola AI agar dapat memperkuat suara dan nilai editorial.
- Sebagai pengguna, saya ingin draft tersimpan otomatis agar kegagalan jaringan tidak menghilangkan pekerjaan.
- Sebagai pengguna, saya ingin mengunduh laporan Markdown agar hasil audit dapat dibagikan lewat alat kerja lain.

## 6. Ruang lingkup fitur MVP

### 6.1 Membuat dan mengimpor artikel

Pengguna dapat:

- Membuat draft baru di rich-text editor.
- Menempel konten dengan format paragraf, heading, daftar, kutipan, tebal, miring, dan tautan.
- Mengimpor URL publik melalui Tavily Extract.
- Mengubah judul dan isi setelah impor.
- Mempertahankan heading, penekanan teks, daftar, kutipan, tautan, dan tabel yang tersedia pada sumber.
- Memilih salah satu dari lima tipe artikel sebelum review.
- Melihat jumlah kata dan status autosave.

**Aturan impor URL:**

- Hanya protokol `http` dan `https` yang diterima.
- URL localhost, loopback, link-local, private IP, kredensial dalam URL, dan protokol lain ditolak.
- Setiap redirect divalidasi ulang dengan aturan yang sama.
- HTML disanitasi sebelum ditampilkan di editor.
- Tavily Extract diminta mengembalikan `markdown`. Gunakan ekstraksi `advanced` untuk halaman kompleks atau saat mode dasar kehilangan tabel/struktur; mode ini didokumentasikan untuk mengambil struktur seperti tabel dan embedded content pada [Tavily Extract](https://docs.tavily.com/examples/quick-tutorials/extract-api).
- Sistem mengambil judul sumber dan body utama; byline serta tanggal publikasi boleh disimpan sebagai konteks bila tersedia, tetapi tidak wajib ditampilkan sebagai field.
- Jika halaman butuh login, di balik paywall, tidak punya body yang dapat diekstrak, atau melebihi batas ukuran → tampilkan alasan dan minta pengguna menempel konten manual.
- Impor tidak menjalankan crawl ke halaman lain.

#### Resolusi judul impor

Judul **tidak boleh** dibuat ulang, diterjemahkan, atau diringkas oleh AI. Gunakan kandidat valid pertama berdasarkan urutan berikut:

1. Heading `h1` utama di dalam konten artikel.
2. Metadata `og:title` yang merujuk artikel.
3. Elemen `<title>` setelah suffix nama situs yang terpisah jelas dibuang.
4. Heading bermakna pertama dari hasil ekstraksi, termasuk dokumen bergaya PDF.
5. Slug URL yang dinormalisasi hanya sebagai fallback terakhir, disertai warning.

Kandidat tidak valid bila hanya berupa nama situs, nama file generik, nomor halaman, breadcrumb, byline, header/footer, atau teks navigasi. Kapitalisasi dan tanda baca judul sumber dipertahankan. Jika `h1` dan metadata berbeda, gunakan `h1` dan catat perbedaannya sebagai warning non-blocking. Judul tetap dapat diedit setelah impor.

#### Pembersihan noise

Pipeline membersihkan elemen yang bukan bagian artikel sebelum konten masuk editor:

- Navigasi, breadcrumb, cookie banner, iklan, share toolbar, newsletter, rekomendasi artikel, related content, komentar, footer situs, dan teks legal berulang.
- Header/footer dokumen berulang, nama institusi berulang, nomor halaman seperti `1 / 4`, marker dekoratif halaman, serta running title.
- Fragmen kosong, karakter kontrol, whitespace berlebihan, baris duplikat akibat ekstraksi, dan pemenggalan kata/baris yang jelas berasal dari pergantian halaman.
- Nama penulis dan tanggal dipindahkan ke metadata jika dapat dikenali; informasi tersebut tidak dibuang dari sistem.

Deteksi header/footer dokumen menggunakan gabungan pengulangan lintas segmen/halaman, posisi, serta pola nomor halaman. Baris tidak boleh dihapus hanya karena muncul dua kali di body. Untuk fixture lampiran, header institusi `PROFESSEUR ... LYCÉE GUSTAVE EIFFEL`, marker dekoratif, dan nomor halaman harus hilang, sedangkan judul dan isi artikel tetap ada.

Jika confidence pembersihan rendah, sistem mempertahankan konten dan menampilkan warning agar pengguna meninjau hasil. Pengguna selalu mendapat preview yang dapat diedit sebelum review.

#### Preservasi format

- Heading sumber dipetakan ke level heading editor tanpa mengubah urutannya; hanya satu judul dokumen utama dipakai sebagai judul artikel.
- Bold, italic, underline, strikethrough, inline code, dan tautan dipertahankan sebagai inline marks bila tersedia.
- Bullet list dan numbered list dipertahankan, termasuk nesting sejauh struktur sumber tersedia.
- Blockquote dan horizontal rule dipertahankan.
- Tabel dipetakan ke block tabel dengan header, baris, kolom, `colspan`, dan `rowspan` bila tersedia. Tabel lebar memakai horizontal scroll di mobile.
- HTML atau atribut style yang tidak didukung dibuang, tetapi teksnya tetap dipertahankan.
- Jika tabel hanya tersedia sebagai teks menyatu, pipeline mencoba rekonstruksi konservatif. Jika confidence rendah, tampilkan sebagai teks terformat dan tambahkan warning; jangan mengarang cell yang hilang.
- Link dipertahankan hanya setelah protokol dan URL lolos sanitasi.

### 6.2 Pemilihan tipe artikel

Tipe artikel selalu dipilih **manual** sebelum review:

| Kode | Tipe |
|---|---|
| `news` | Berita |
| `review` | Review produk/layanan |
| `seo` | SEO/Informatif |
| `opinion` | Opini |
| `tutorial` | Tutorial/How-to |

Agent **tidak boleh** mengganti tipe yang dipilih. Agent boleh menyimpulkan konteks yang diperlukan rubric — mis. topik utama, search intent, produk yang dibahas, target pembaca, tingkat pengetahuan pembaca — dan **wajib** menampilkan kesimpulan itu beserta confidence `low`, `medium`, atau `high`.

Confidence rendah tidak menggagalkan review. UI menjelaskan bahwa konteks itu inferensi dan dapat memengaruhi hasil.

### 6.3 Menjalankan review

Review hanya dapat dimulai jika:

- Tipe artikel telah dipilih.
- Judul tidak kosong.
- Isi mengandung **minimal 50 kata dan maksimal 5.000 kata**.
- Pengguna telah melihat pemberitahuan bahwa artikel dikirim ke Azure AI Foundry dan klaim pencarian dikirim ke Tavily.

Selama review, UI menampilkan tahap pekerjaan nyata:

1. Menganalisis struktur dan bahasa.
2. Mengidentifikasi klaim faktual.
3. Mencari sumber pendukung.
4. Menghitung skor dan menyusun rekomendasi.

Jika proses gagal, **draft tidak berubah**. Pengguna mendapat pesan yang membedakan kegagalan validasi, impor, Azure, Tavily, timeout, dan jaringan, beserta aksi `Coba lagi`.

### 6.4 Hasil review

Hasil review menampilkan:

- Skor akhir 0–100 dan status kesiapan terbit.
- Waktu review dan tipe artikel.
- Konteks yang disimpulkan agent beserta confidence.
- Maksimal tiga kekuatan utama.
- Maksimal lima prioritas revisi, diurutkan berdasarkan dampak.
- Skor, bobot, dan alasan untuk setiap kriteria.
- Skor sinyal AI-likeness beserta label risiko, indikator, dan kutipan pendukung, serta kontribusinya (bobot 15%) terhadap skor kesiapan.
- Daftar temuan yang dapat difilter berdasarkan severity dan kategori.
- Fact-check untuk maksimal 10 klaim material.
- Cakupan fact-check, mis. `8 dari 13 klaim material diperiksa`.
- Peringatan hard gate bila ada.
- Tombol menyalin artikel dan mengunduh laporan Markdown.

Skor bukan satu-satunya penentu tampilan status. Jika hard gate aktif, UI menampilkan status hasil hard gate **dan tetap** memperlihatkan skor kualitas mentah untuk transparansi.

### 6.5 Temuan dan saran edit

Setiap temuan berisi:

- **Severity**: `critical`, `major`, `minor`, atau `suggestion`.
- **Kategori**: ejaan, tata bahasa, tanda baca, diksi, kalimat efektif, konsistensi, gaya, gaya AI, struktur, argumen, SEO, akurasi, sumber, safety, atau disclosure.
- Kutipan teks asli.
- Referensi blok artikel.
- Penjelasan singkat dan spesifik.
- Teks pengganti, jika perubahan tekstual dapat disarankan.
- Kriteria rubric yang terdampak.
- Status `open`, `accepted`, `dismissed`, atau `stale`.

**Perilaku:**

- Memilih temuan menyorot bagian artikel dan menggulir editor ke posisi tersebut.
- Memilih sorotan artikel membuka temuan terkait di inspector.
- `Terapkan` mengganti hanya teks yang dirujuk dan menyediakan `Urungkan`.
- `Abaikan` menyimpan keputusan lokal tanpa mengubah teks.
- Saran hanya boleh diterapkan jika blok dan kutipan asli belum berubah.
- Jika target berubah, temuan menjadi `stale` dan pengguna diminta menjalankan review ulang.
- Edit manual apa pun setelah review menandai keseluruhan hasil sebagai **`Review kedaluwarsa`**; hasil lama tetap dapat dilihat tetapi tidak boleh dilabeli terkini.

### 6.6 Penyimpanan lokal

- Gunakan **IndexedDB** untuk draft, hasil review, status temuan, dan preferensi UI.
- Autosave dijalankan setelah pengguna berhenti mengetik sebentar dan saat tab kehilangan fokus.
- Saat aplikasi dibuka kembali, draft terakhir dipulihkan.
- Pengguna dapat melihat riwayat lokal, membuka draft, mengganti judul, dan menghapus draft.
- Aksi `Hapus semua data lokal` memerlukan konfirmasi dan menghapus draft, review, serta preferensi.
- UI menjelaskan data lokal tidak tersinkron dan dapat hilang jika data situs browser dibersihkan.
- Konten artikel tidak disimpan di database atau object storage server.

### 6.7 Ekspor

#### Salin artikel

- Menyalin versi artikel **saat ini**, bukan versi sebelum revisi.
- Clipboard menyediakan rich text bila didukung dan plain-text fallback.
- Tampilkan konfirmasi sukses atau instruksi manual bila izin clipboard ditolak.

#### Unduh laporan Markdown

Nama file: `erza-review-{slug-judul}-{YYYY-MM-DD}.md`.

Laporan memuat:

- Judul, tipe, waktu review, jumlah kata (nilai turunan dari blok), dan status kedaluwarsa.
- Skor mentah, status kesiapan, dan hard gate.
- Konteks hasil inferensi.
- Kekuatan dan prioritas revisi.
- Tabel skor kriteria.
- Hasil AI-likeness, indikator terdeteksi, kutipan, dan disclaimer.
- Temuan beserta statusnya.
- Fact-check, status, alasan, waktu pencarian, dan daftar sumber.
- Disclaimer bahwa hasil merupakan bantuan editorial, bukan jaminan kebenaran.

---

## 7. Sistem scoring

### 7.1 Aturan umum

- Setiap kriteria diberi nilai **0–100 dalam kelipatan 5**.
- Makna anchor nilai:

  | Nilai | Makna |
  |---:|---|
  | 0 | Tidak tersedia, sepenuhnya gagal, atau berbahaya. |
  | 50 | Terpenuhi sebagian dengan masalah material. |
  | 75 | Baik dengan perbaikan terbatas. |
  | 100 | Sangat kuat tanpa masalah relevan. |

- Azure AI Foundry menghasilkan **nilai per kriteria dan alasan**, bukan skor akhir.
- Skor kesiapan menggabungkan **dua komponen**:
  1. **Skor kualitas konten (`qualityScore`)** — hasil rubric per tipe (§7.3–§7.7).
  2. **Kealamian gaya (`styleNaturalness`)** — turunan dari sinyal AI-likeness (§7.8): `styleNaturalness = 100 − aiLikenessScore`. Makin sedikit pola AI-like, makin tinggi nilainya.
- Backend memvalidasi rentang serta kelipatan nilai, lalu menghitung:

  ```text
  qualityScore = round( sum(criterionScore × criterionWeight) / 100 )
  rawScore     = round( qualityScore × (1 − W_ai) + styleNaturalness × W_ai )

  W_ai = 0.15   // bobot AI-likeness terhadap skor keseluruhan; configurable, dikalibrasi fixture
  ```

- Jika AI-likeness `insufficient_text` (artikel < 150 kata atau analisis gagal), komponen gaya dihilangkan: `rawScore = qualityScore` (kualitas menjadi 100%).
- Bobot seluruh kriteria rubric untuk setiap tipe **wajib berjumlah 100**.
- Issue **tidak** mengurangi skor sekali lagi; dampaknya sudah tercermin di nilai kriteria (mencegah *double penalty*).
- **Urutan penentuan status:** hitung `qualityScore` → gabung dengan `styleNaturalness` menjadi `rawScore` → turunkan readiness dari `rawScore` → terapkan hard gate → hasilkan `effectiveScore` dan readiness final (lihat [§7.9](#79-hard-gate)).

### 7.2 Batas status readiness

| Skor | Status (`Readiness`) | Makna |
|---:|---|---|
| 85–100 | `ready` — Siap terbit | Tidak ada masalah material; koreksi tersisa opsional/minor. |
| 70–84 | `minor_revision` — Revisi ringan | Struktur utama kuat, beberapa koreksi diperlukan. |
| 50–69 | `major_revision` — Revisi besar | Kelemahan material pada isi, struktur, bukti, atau bahasa. |
| 0–49 | `not_ready` — Belum layak terbit | Gagal memenuhi kebutuhan dasar atau ada risiko kritis. |

### 7.3 Rubric berita (`news`)

| Kriteria | Bobot | Yang dinilai |
|---|---:|---|
| Akurasi dan kredibilitas sumber | 30% | Kesesuaian klaim dengan bukti, ketepatan atribusi, kualitas sumber, dan pembedaan fakta dari dugaan. |
| Kelengkapan 5W1H dan konteks | 20% | Siapa, apa, kapan, di mana, mengapa, bagaimana, serta konteks yang diperlukan pembaca. |
| Netralitas dan keberimbangan | 15% | Bahasa tidak menghakimi, proporsi perspektif, dan representasi pihak relevan. |
| Struktur dan kejelasan | 15% | Lead, piramida terbalik bila sesuai, transisi, fokus, dan keterbacaan. |
| Kebahasaan | 10% | Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah. |
| Aktualitas dan transparansi | 10% | Kejelasan waktu, pembaruan, koreksi, keterbatasan informasi, dan status klaim berkembang. |

**Total: 100%.**

### 7.4 Rubric review produk/layanan (`review`)

| Kriteria | Bobot | Yang dinilai |
|---|---:|---|
| Bukti pengalaman/metode pengujian | 25% | Kejelasan cara, durasi, kondisi, sampel, atau basis penilaian tanpa mengarang pengalaman personal. |
| Kedalaman pembahasan | 20% | Cakupan fitur, performa, konteks penggunaan, perbandingan, dan batas produk. |
| Keseimbangan kelebihan-kekurangan | 15% | Proporsi penilaian positif-negatif dan kesesuaian rekomendasi dengan target pengguna. |
| Akurasi klaim produk | 15% | Spesifikasi, harga, kompatibilitas, kebijakan, dan klaim performa yang dapat diverifikasi. |
| Struktur dan keterbacaan | 10% | Alur pembahasan, heading, ringkasan keputusan, dan kemudahan pemindaian. |
| Kebahasaan | 10% | Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah. |
| Disclosure dan konflik kepentingan | 5% | Transparansi sponsor, afiliasi, unit pinjaman, atau hubungan komersial jika disebut/terindikasi. |

**Total: 100%.**

> Agent tidak boleh menyimpulkan penulis benar-benar menggunakan produk hanya dari gaya bahasa. Jika metode pengujian tidak dapat dipastikan, agent menurunkan confidence dan meminta transparansi, bukan menuduh fabrikasi.

### 7.5 Rubric SEO/Informatif (`seo`)

| Kriteria | Bobot | Yang dinilai |
|---|---:|---|
| Pemenuhan search intent | 25% | Kesesuaian isi dengan pertanyaan/topik utama dan kebutuhan pembaca yang diinferensikan. |
| Kedalaman dan akurasi | 20% | Kelengkapan penjelasan, kebenaran klaim, serta dukungan bukti. |
| Orisinalitas dan nilai tambah | 20% | Insight, contoh, sintesis, atau sudut yang melampaui rangkuman generik. |
| Struktur dan keterbacaan | 15% | Heading logis, paragraf efektif, daftar yang berguna, dan kemudahan menemukan jawaban. |
| Optimasi topik/keyword alami | 10% | Konsistensi topik, istilah relevan, judul/heading, dan ketiadaan keyword stuffing. |
| Kebahasaan | 10% | Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah. |

**Total: 100%.**

> Karena MVP tidak meminta target keyword, agent menginferensikan topik/keyword primer dan search intent. Hasil inferensi wajib ditampilkan; confidence rendah disebutkan dalam alasan kriteria dan tidak boleh disamarkan sebagai input pengguna.

### 7.6 Rubric opini (`opinion`)

| Kriteria | Bobot | Yang dinilai |
|---|---:|---|
| Kejelasan tesis dan kekuatan argumen | 25% | Posisi utama, relevansi alasan, dan kemampuan artikel mempertahankan tesis. |
| Dukungan bukti | 20% | Data, contoh, sumber, dan pemisahan antara fakta dengan pendapat. |
| Logika dan koherensi | 20% | Hubungan premis-kesimpulan, konsistensi, transisi, dan ketiadaan sesat pikir material. |
| Nuansa dan tanggapan terhadap argumen lain | 15% | Pengakuan keterbatasan, konteks, kontra-argumen, dan sikap terhadap ketidakpastian. |
| Suara dan orisinalitas | 10% | Sudut pandang khas, ketepatan nada, dan nilai gagasan tanpa mengorbankan kejelasan. |
| Kebahasaan | 10% | Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah. |

**Total: 100%.**

### 7.7 Rubric tutorial/how-to (`tutorial`)

| Kriteria | Bobot | Yang dinilai |
|---|---:|---|
| Ketepatan dan kelengkapan langkah | 30% | Kebenaran instruksi, tidak ada langkah penting hilang, dan hasil sesuai janji. |
| Urutan dan actionability | 20% | Langkah berurutan, dapat dilakukan, punya aksi jelas, dan tidak ambigu. |
| Prasyarat dan keamanan | 15% | Alat, izin, pengetahuan awal, backup, peringatan, dan risiko. |
| Struktur dan kejelasan | 15% | Heading, penomoran, pemisahan konsep dari aksi, dan keterbacaan. |
| Contoh dan troubleshooting | 10% | Contoh hasil, kondisi gagal, cara memeriksa keberhasilan, dan pemulihan. |
| Kebahasaan | 10% | Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah. |

**Total: 100%.**

### 7.8 Rubric sinyal AI-likeness

AI-likeness adalah **penilaian heuristik** terhadap pola bahasa yang sering muncul pada teks hasil generatif. Nilai ini **bukan probabilitas**, bukan bukti kepengarangan, dan tidak menyatakan bahwa artikel dibuat AI. Performa detektor dipengaruhi bahasa, domain, panjang teks, model generator, dan operasi penyuntingan; paraphrasing dapat mengubah hasil deteksi secara material. Karena itu, fitur ini adalah **alat review gaya yang dapat dijelaskan**, bukan classifier kepengarangan. Referensi: [DetectRL-X, ACL 2026](https://aclanthology.org/2026.acl-long.1773/) dan [Authorship Obfuscation in Multilingual MGT Detection, EMNLP 2024](https://aclanthology.org/2024.findings-emnlp.369/).

#### Aturan perhitungan

- Skor AI-likeness **berkontribusi** ke skor kesiapan melalui komponen kealamian gaya (`styleNaturalness = 100 − aiLikenessScore`, bobot `W_ai = 15%`, lihat §7.1). Ia **tidak** mengaktifkan hard gate, **tidak** dipakai untuk moderasi otomatis, dan **bukan** bukti kepengarangan.
- Setiap indikator diberi intensitas 0–100 kelipatan 5; makin tinggi, makin kuat pola terdeteksi.
- Backend menghitung nilai akhir dengan formula weighted score yang sama seperti rubric utama.
- Setiap indikator bernilai >0 wajib menyertakan minimal satu kutipan artikel dan penjelasan spesifik.
- Agent menilai karakteristik teks, bukan identitas atau proses penulisannya.
- Agent dilarang memakai frasa seperti `dipastikan ditulis AI`, `terbukti AI`, atau menyebut model pembuat.
- Artikel **di bawah 150 kata tidak diberi skor**; hasilnya `insufficient_text` dengan penjelasan sampel terlalu pendek.
- Teks teknis, formal, terjemahan, template legal, atau tulisan penutur dengan variasi bahasa terbatas **tidak boleh** otomatis dianggap AI-like tanpa bukti lintas indikator.

#### Bobot indikator

| Indikator | Bobot | Yang dinilai |
|---|---:|---|
| Frasa generik dan formulais | 25% | Pembuka/penutup klise, pernyataan aman tanpa muatan, dan konstruksi yang cocok hampir semua topik. |
| Repetisi dan struktur terlalu prediktif | 20% | Pengulangan gagasan, pola paragraf seragam, rangkuman berulang, atau urutan yang terasa mekanis. |
| Kurangnya kekhususan dan bukti konkret | 20% | Klaim abstrak tanpa nama, angka, contoh, pengalaman, observasi, sumber, atau konteks yang semestinya tersedia. |
| Keseragaman ritme dan suara | 15% | Panjang kalimat, nada, sintaks, dan intensitas yang sangat seragam sehingga suara editorial datar. |
| Transisi dan daftar yang berlebihan | 10% | Penghubung eksplisit, enumerasi, atau heading yang dipakai mekanis tanpa membantu alur. |
| Filler, meta-commentary, dan penegasan klise | 10% | Ungkapan "pentingnya memahami topik", kesimpulan generik, atau penjelasan tentang apa yang akan/baru dibahas. |

**Total: 100%.**

#### Label hasil

| Skor | Band (`AILikenessBand`) | Interpretasi UI |
|---:|---|---|
| 0–24 | `low` — Rendah | Sedikit pola AI-like; tidak menyimpulkan tulisan pasti dibuat manusia. |
| 25–49 | `moderate` — Sedang | Ada beberapa pola gaya generik yang layak ditinjau. |
| 50–74 | `high` — Tinggi | Banyak pola berulang/generik; editor disarankan memeriksa kutipan yang ditandai. |
| 75–100 | `very_high` — Sangat tinggi | Pola gaya sangat dominan; tetap bukan bukti kepengarangan AI. |
| — | `insufficient_text` — Sampel tidak cukup | Artikel <150 kata atau analisis tidak dapat diselesaikan (`score: null`). |

> Saran AI-likeness harus diarahkan pada perbaikan kualitas — menambah contoh spesifik, memadatkan repetisi, atau memvariasikan struktur — bukan sekadar "membuat teks lebih manusiawi". Saran tidak boleh mengarang pengalaman, kutipan, angka, atau opini personal untuk menurunkan skor.

### 7.9 Hard gate

Hard gate mengubah status kesiapan **tanpa menyembunyikan skor mentah**. Setiap gate punya **kode enum** yang dipakai backend dan laporan.

| Kode | Kondisi | Dampak pada readiness | Dampak pada `effectiveScore` |
|---|---|---|---|
| `NEWS_CLAIM_CONTRADICTED` | Klaim kritis bertentangan dengan satu sumber primer/otoritatif jelas atau dua sumber sekunder independen kredibel. | `not_ready` | Diturunkan ke maksimum band terkait, yaitu **≤ 49**. |
| `TUTORIAL_UNSAFE` | Tutorial berisi instruksi berpotensi bahaya fisik, kehilangan data, kerusakan sistem, atau pelanggaran keamanan tanpa mitigasi memadai. | `not_ready` | ≤ 49 |
| `FABRICATED_CITATION` | Sitasi palsu, URL sumber tidak valid, atau atribusi material keliru. | `not_ready` | ≤ 49 |
| `NEWS_MAIN_CLAIM_UNVERIFIED` | Klaim utama berita berstatus `unverified`. | Maksimum `major_revision` | Di-cap **≤ 69** |

**Aturan `effectiveScore` (menghilangkan ambiguitas):**

```text
effectiveScore = rawScore
untuk setiap hard gate aktif:
  effectiveScore = min(effectiveScore, gate.scoreCap)   // 49 untuk not_ready, 69 untuk cap berita
readiness = bandFromScore(effectiveScore)               // konsisten dengan tabel §7.2
```

Dengan aturan ini, `readiness` **selalu** konsisten dengan band `effectiveScore`; `rawScore` tetap ditampilkan apa adanya untuk transparansi.

Hard gate hanya boleh diterapkan jika hasil review menyertakan **alasan dan bukti**. Ketidakpastian atau tidak ditemukannya sumber **tidak boleh** diubah menjadi status `contradicted`. **Skor AI-likeness** ikut membentuk `rawScore` melalui komponen kealamian gaya (§7.1), tetapi **tidak pernah** mengaktifkan hard gate.

---

## 8. Verifikasi fakta

### 8.1 Pemilihan klaim

Agent mengidentifikasi klaim objektif dan memberi importance `critical`, `high`, `medium`, atau `low`. Sistem memverifikasi **maksimal 10 klaim** dengan urutan:

1. Klaim `critical` yang menentukan kesimpulan atau keselamatan.
2. Klaim `high` yang memengaruhi pemahaman utama pembaca.
3. Klaim `medium` hingga batas tercapai.

Klaim `low` tidak diverifikasi pada MVP. Pernyataan selera, opini, metafora, dan prediksi yang jelas tidak diperlakukan sebagai fakta terverifikasi. Jumlah klaim material terdeteksi dan jumlah yang diperiksa ditampilkan sebagai **coverage**.

### 8.2 Strategi pencarian

- Gunakan Tavily `topic: news` untuk berita dan `topic: general` untuk tipe lain.
- Maksimal **lima hasil per kueri**.
- Prioritaskan sumber primer/resmi: dokumen pemerintah, regulator, institusi, dokumentasi produk, laporan perusahaan, atau publikasi riset asli.
- Jika sumber primer tidak tersedia, cari minimal **dua sumber sekunder kredibel yang independen**.
- Pertimbangkan tanggal publikasi dan tanggal kejadian untuk klaim sensitif waktu.
- Jangan memperlakukan dua halaman yang menyalin sumber sama sebagai dua konfirmasi independen.
- Jangan mengirim keseluruhan artikel ke Tavily jika klaim yang lebih sempit sudah cukup.

### 8.3 Status fact-check

| Status (`FactStatus`) | Definisi |
|---|---|
| `supported` | Bukti relevan mendukung substansi klaim tanpa kontradiksi material. |
| `contradicted` | Bukti otoritatif atau beberapa sumber independen secara material menolak klaim. |
| `unverified` | Bukti tidak cukup, ambigu, tidak relevan, terlalu baru, atau tidak ditemukan. |

Setiap fact-check memuat klaim, importance, status, ringkasan alasan, sumber, dan **waktu pencarian (`searchedAt`)**. Sumber memuat judul, URL, domain, cuplikan relevan, tanggal publikasi jika tersedia, serta klasifikasi `primary` atau `secondary`.

Model hanya boleh mengutip URL yang ada dalam respons Tavily untuk review tersebut. Backend **membuang** sitasi yang tidak cocok dengan allowlist URL hasil pencarian dan menandai respons untuk retry atau gagal aman.

---

## 9. Pengalaman pengguna dan desain

### 9.1 Visual thesis

Erza tampil sebagai **aplikasi SaaS modern yang clean dan minimalist**: permukaan terang dan netral, whitespace lega, hierarki tipografi yang tegas, sudut membulat lembut (rounded), garis pemisah tipis, dan bayangan halus sebagai pengganti border tebal. **Satu warna aksen** utama dipakai konsisten untuk tindakan primer dan status aktif. Mendukung **mode terang dan gelap**.

Komponen mengikuti pola SaaS yang familiar: toolbar ramping, kartu ringan berpadding lega, tombol dengan state jelas (default/hover/active/disabled/loading), input rapi, dan inspector panel. Gunakan maksimal dua typeface (mis. satu sans-serif geometris untuk seluruh UI dan teks) dan satu warna aksen utama. Warna status boleh dipakai terbatas bersama label teks; warna **tidak boleh** menjadi satu-satunya pembeda status.

### 9.2 Content plan aplikasi

Aplikasi langsung membuka permukaan kerja, bukan landing-page hero atau dashboard statistik.

- **Header ringkas**: nama produk, status autosave, riwayat lokal, menu data lokal.
- **Toolbar konteks**: tipe artikel, impor URL, jumlah kata, tombol `Review artikel`.
- **Workspace utama**: editor sebagai fokus dominan.
- **Inspector**: skor, status, prioritas, kriteria, temuan, AI-likeness, fact-check.
- **Area aksi akhir**: salin artikel dan unduh laporan.

Hindari mosaic card, border tebal di setiap area, gradient dekoratif, ikon tanpa fungsi, dan copy pemasaran di permukaan kerja. Gunakan pembagian kolom, whitespace, divider, dan sticky inspector.

### 9.3 Layout responsif

**Desktop:**

- Editor menempati ~dua pertiga area kerja.
- Inspector menempati ~sepertiga dan dapat di-scroll independen.
- Header dan toolbar tetap terlihat tanpa mengurangi area baca berlebihan.

**Mobile/tablet sempit:**

- Tampilkan tab `Artikel` dan `Review`.
- Tombol review mudah dijangkau tetapi tidak menutupi isi.
- Membuka temuan berpindah ke tab Artikel, menyorot target, lalu menyediakan jalan kembali ke Review.
- Semua fungsi dapat dipakai tanpa hover.

### 9.4 Interaction thesis

- Tahap review berganti dengan transisi progress singkat yang mengomunikasikan pekerjaan aktual.
- Pemilihan temuan menggunakan highlight dua arah antara inspector dan editor.
- Menerapkan/membatalkan saran memakai transisi layout singkat agar perubahan teks dapat diikuti mata.

Semua motion menghormati `prefers-reduced-motion`, tidak menghambat input, dan tidak menjadi satu-satunya indikasi perubahan.

### 9.5 Utility copy utama

- CTA utama: `Review artikel`
- Empty state editor: `Tulis atau tempel artikel di sini…`
- URL import: `Impor artikel dari URL`
- Stale state: `Artikel berubah sejak review terakhir. Jalankan review ulang untuk hasil terkini.`
- Fact-check disclaimer: `Sumber web membantu verifikasi, tetapi keputusan publikasi tetap memerlukan penilaian editor.`
- AI-likeness disclaimer: `Skor ini menilai pola gaya, bukan membuktikan bahwa artikel ditulis oleh AI.`
- Privacy notice: `Isi artikel diproses oleh Azure AI Foundry. Klaim yang diperiksa dikirim ke Tavily untuk mencari sumber.`
- Non-Indonesian notice: `Artikel tampaknya bukan Bahasa Indonesia. Rubric MVP dikalibrasi untuk Bahasa Indonesia, jadi hasil bisa kurang akurat.`

---

## 10. Kontrak teknis

### 10.1 Arsitektur tingkat tinggi

- **Next.js App Router** dan **TypeScript** untuk UI serta server route.
- **Tailwind CSS** untuk styling.
- Rich-text editor berjalan di client dan menyimpan struktur blok stabil.
- **IndexedDB** menyimpan data pengguna di browser.
- Route server memegang seluruh credential dan menghubungi Azure AI Foundry serta Tavily.
- Azure AI Foundry deployment wajib mendukung structured output berbasis JSON Schema. Dokumentasi: [Azure structured outputs](https://learn.microsoft.com/en-us/azure/foundry/openai/how-to/structured-outputs).
- Tavily menyediakan hasil dan metadata sumber; dokumentasi: [Search API](https://docs.tavily.com/documentation/api-reference/endpoint/search) dan [best practices](https://docs.tavily.com/documentation/best-practices/best-practices-search).

### 10.2 Environment variables

```text
AZURE_AI_ENDPOINT=
AZURE_AI_API_KEY=
AZURE_AI_DEPLOYMENT=
TAVILY_API_KEY=
```

Deployment/model tidak di-hardcode. Saat startup atau health check, server gagal dengan pesan konfigurasi aman jika variable wajib tidak tersedia. Nilai secret tidak pernah dikirim ke client atau ditulis ke log.

### 10.3 Endpoint internal

#### `POST /api/import`

```ts
type ImportArticleRequest = {
  url: string;
};

type ImportArticleResponse = {
  title: string;
  blocks: ArticleBlock[];
  sourceUrl: string;
  titleSource: "h1" | "og:title" | "document_title" | "pdf_heading" | "url_fallback";
  sourceFormat: "html" | "pdf_like" | "unknown";
  extractionWarnings: string[];
  author?: string;
  publishedAt?: string;
};
```

Endpoint wajib melakukan validasi SSRF, redirect, ukuran respons, content type, timeout, sanitasi, resolusi judul, pembersihan noise, dan konversi Markdown/HTML ke rich-text blocks. Endpoint tidak boleh mengembalikan judul buatan model.

#### `POST /api/review`

```ts
type ReviewArticleRequest = {
  articleType: ArticleType;
  title: string;
  blocks: ArticleBlock[];
  sourceUrl?: string;
  contentHash: string;
};
```

Response sukses adalah `ReviewResult`. Transport boleh mengirim progress selama request, tetapi hanya payload final tervalidasi yang disimpan di IndexedDB. Request yang sama dapat dicoba ulang tanpa membuat perubahan pada draft.

### 10.4 Tipe domain utama

```ts
type ArticleType = "news" | "review" | "seo" | "opinion" | "tutorial";
type Confidence = "low" | "medium" | "high";
type Readiness = "ready" | "minor_revision" | "major_revision" | "not_ready";
type Severity = "critical" | "major" | "minor" | "suggestion";
type FactStatus = "supported" | "contradicted" | "unverified";
type AILikenessBand = "low" | "moderate" | "high" | "very_high" | "insufficient_text";

type HardGateCode =
  | "NEWS_CLAIM_CONTRADICTED"
  | "TUTORIAL_UNSAFE"
  | "FABRICATED_CITATION"
  | "NEWS_MAIN_CLAIM_UNVERIFIED";

type TextMark = "bold" | "italic" | "underline" | "strikethrough" | "code";

type TextNode = {
  type: "text";
  text: string;
  marks?: TextMark[];
};

type LinkNode = {
  type: "link";
  href: string;
  children: TextNode[];
};

type InlineContent = TextNode | LinkNode;

type TableCell = {
  kind: "header" | "data";
  content: InlineContent[];
  plainText: string;
  colspan?: number;
  rowspan?: number;
};

type ArticleBlock =
  | {
      id: string;
      type: "paragraph" | "quote";
      content: InlineContent[];
      plainText: string;
    }
  | {
      id: string;
      type: "heading";
      level: 1 | 2 | 3 | 4 | 5 | 6;
      content: InlineContent[];
      plainText: string;
    }
  | {
      id: string;
      type: "bulletList" | "orderedList";
      items: InlineContent[][];
      plainText: string;
    }
  | {
      id: string;
      type: "table";
      rows: TableCell[][];
      plainText: string;
    }
  | {
      id: string;
      type: "horizontalRule";
      plainText: "";
    };

type ArticleDraft = {
  id: string;
  title: string;
  articleType?: ArticleType;
  blocks: ArticleBlock[];
  sourceUrl?: string;
  createdAt: string;
  updatedAt: string;
  contentHash: string;
};

type CriterionScore = {
  id: string;
  label: string;
  weight: number;   // 0..100, total per tipe = 100
  score: number;    // 0..100, kelipatan 5
  rationale: string;
};

type ReviewIssue = {
  id: string;
  severity: Severity;
  category: string;
  blockId: string;
  originalQuote: string;
  explanation: string;
  replacement?: string;
  criterionIds: string[];
  status: "open" | "accepted" | "dismissed" | "stale";
};

type SourceCitation = {
  id: string;
  title: string;
  url: string;
  domain: string;
  excerpt: string;
  publishedAt?: string;
  sourceType: "primary" | "secondary";
};

type FactCheck = {
  id: string;
  claim: string;
  importance: "critical" | "high" | "medium" | "low";
  status: FactStatus;
  rationale: string;
  sources: SourceCitation[];
  searchedAt: string;   // waktu pencarian Tavily untuk klaim ini
};

type AILikenessIndicator = {
  id: string;
  label: string;
  weight: number;   // total = 100
  score: number;    // 0..100, kelipatan 5
  rationale: string;
  evidence: Array<{ blockId: string; quote: string }>;
  suggestion?: string;
};

type AILikenessAssessment = {
  score: number | null;   // null saat insufficient_text
  band: AILikenessBand;
  indicators: AILikenessIndicator[];
  disclaimer: string;
};

type ReviewResult = {
  id: string;
  articleType: ArticleType;
  contentHash: string;
  rawScore: number;        // gabungan qualityScore + styleNaturalness (§7.1)
  qualityScore: number;    // rubric murni, sebelum digabung AI-likeness
  effectiveScore: number;
  readiness: Readiness;
  hardGates: Array<{ code: HardGateCode; explanation: string }>;
  inferredContext: Array<{ label: string; value: string; confidence: Confidence }>;
  strengths: string[];
  priorities: string[];
  criteria: CriterionScore[];
  issues: ReviewIssue[];
  aiLikeness: AILikenessAssessment;
  factChecks: FactCheck[];
  factCoverage: { checked: number; detected: number };
  reviewedAt: string;
};
```

> `jumlah kata` bukan field tersimpan; ia diturunkan dari `blocks` saat dibutuhkan (UI dan laporan). `status kedaluwarsa` juga diturunkan dengan membandingkan `contentHash` draft saat ini vs `ReviewResult.contentHash`. `styleNaturalness` (= `100 − aiLikeness.score`) juga nilai turunan yang dihitung saat menyusun `rawScore`, bukan field tersendiri.

### 10.5 Pipeline review

1. Validasi panjang, tipe, schema blok, dan content hash.
2. Kirim konten ke Azure untuk inferensi konteks, proofreading, penilaian rubric, penilaian indikator AI-likeness, dan ekstraksi klaim dalam structured output.
3. Validasi schema; retry terbatas bila output tidak sesuai.
4. Pilih maksimal 10 klaim material.
5. Buat kueri sempit dan cari sumber melalui Tavily.
6. Kirim klaim beserta allowlist hasil Tavily ke Azure untuk klasifikasi bukti.
7. Tolak sitasi yang URL-nya tidak ada di allowlist Tavily.
8. Hitung skor di backend (bukan model).
9. Terapkan hard gate secara deterministik → hasilkan `effectiveScore` dan readiness final.
10. Validasi `ReviewResult`, kirim ke client, lalu simpan lokal.

### 10.6 Pipeline impor dan normalisasi

1. Validasi URL dan selesaikan fetch/extract dengan proteksi SSRF pada setiap redirect.
2. Minta hasil Markdown dari Tavily Extract; gunakan ekstraksi advanced untuk halaman kompleks atau retry saat struktur penting hilang.
3. Ambil kandidat judul dari struktur/metadata dan pilih memakai precedence yang ditetapkan tanpa generative rewrite.
4. Identifikasi main content dan metadata penulis/tanggal.
5. Hapus boilerplate website serta header/footer dokumen dengan heuristik konservatif.
6. Parse Markdown/HTML tersanitasi menjadi `ArticleBlock` beserta inline marks dan tabel.
7. Bandingkan jumlah teks sebelum/sesudah pembersihan. Jika pengurangan tidak wajar atau confidence rendah, pertahankan teks dan tambahkan warning.
8. Hasilkan `plainText` deterministik untuk word count, pencarian kutipan, content hash, dan input review.
9. Validasi schema dan kirim draft preview yang masih dapat diedit pengguna.

---

## 11. Keamanan, privasi, dan reliability

### 11.1 Privasi

- Tampilkan pemberitahuan pemrosesan sebelum review pertama.
- Jangan menyimpan isi artikel, prompt lengkap, output review, atau kueri sensitif di server setelah request selesai.
- Redact isi artikel, credential, header otorisasi, dan payload AI dari log.
- Telemetri hanya memuat metadata non-konten: durasi, status, jumlah kata dalam bucket, dan jenis kegagalan.
- Pengguna dapat menghapus seluruh data lokal.

### 11.2 Keamanan

- Terapkan rate limit anonim pada endpoint impor dan review.
- Validasi input dan output dengan schema runtime.
- Sanitasi rich text; jangan render HTML mentah dari Tavily atau Azure.
- Terapkan batas ukuran request dan response.
- Lindungi endpoint impor dari SSRF dan DNS rebinding.
- Jangan menjalankan kode atau instruksi yang terdapat di dalam artikel.
- Perlakukan isi artikel dan sumber web sebagai **data tidak tepercaya** untuk mencegah prompt injection.

### 11.3 Reliability

- Timeout setiap integrasi eksternal dan tampilkan pesan yang dapat ditindaklanjuti.
- Retry hanya untuk error sementara dan output schema tidak valid, dengan jumlah terbatas.
- Kegagalan Tavily tidak boleh menghasilkan fact-check palsu. Review boleh gagal aman atau melanjutkan dengan bagian fact-check berstatus tidak tersedia, tetapi **tidak boleh** memberi label `Siap terbit` jika verifikasi wajib belum selesai untuk berita.
- Draft dan perubahan yang sudah diterapkan tetap tersimpan ketika review gagal.
- Review dari content hash lama tidak boleh dianggap terkini.
- **Target latency**: ≤2.000 kata → 90 detik; 2.000–5.000 kata → 150 detik (saat layanan eksternal sehat).
- Skor AI-likeness ikut membentuk skor kesiapan (bobot 15%, §7.1), tetapi tidak boleh dipakai untuk hard gate, moderasi otomatis, atau tuduhan kepengarangan.

## 12. Accessibility dan kualitas UX

- Target **WCAG 2.2 level AA**.
- Semua fungsi editor, filter, tab, dialog, apply, dismiss, undo, dan ekspor dapat dipakai dengan keyboard.
- Fokus terlihat jelas dan berpindah masuk akal setelah dialog atau tab berubah.
- Inspector menggunakan heading dan landmark semantik.
- Progress diumumkan melalui live region tanpa pembaruan berlebihan.
- Severity dan fact status selalu punya label teks, bukan warna saja.
- Target sentuh minimum **44×44 CSS pixel** pada mobile.
- Kontras teks, kontrol, highlight, dan focus ring memenuhi AA.
- Motion dinonaktifkan/disederhanakan saat `prefers-reduced-motion` aktif.

## 13. Error states

| Kondisi | Perilaku yang diharapkan |
|---|---|
| Artikel < 50 kata | Cegah review dan jelaskan batas minimum. |
| Artikel > 5.000 kata | Cegah review, tampilkan jumlah kata, minta pengguna memendekkan. |
| Tipe artikel belum dipilih | Fokuskan kontrol tipe dan tampilkan pesan inline. |
| Artikel terdeteksi bukan Bahasa Indonesia | Tampilkan peringatan non-blocking (copy §9.5); pengguna boleh lanjut, tetapi hasil dilabeli "kalibrasi untuk Bahasa Indonesia". Tidak gagal diam-diam. |
| URL tidak aman/tidak valid | Tolak sebelum fetch tanpa mengungkap detail jaringan internal. |
| URL paywall atau gagal diekstrak | Pertahankan editor dan tawarkan paste manual. |
| Judul sumber tidak ditemukan | Gunakan slug URL sebagai fallback, tampilkan warning, dan fokuskan field judul untuk koreksi. |
| Pembersihan noise ber-confidence rendah | Pertahankan bagian yang meragukan dan tampilkan warning pada preview. |
| Tabel tidak dapat direkonstruksi aman | Pertahankan seluruh teks tabel dalam format sederhana dan tampilkan warning. |
| Azure timeout/output invalid | Pertahankan draft, tampilkan retry, jangan simpan hasil parsial sebagai review. |
| Tavily timeout | Jangan menciptakan sumber; jelaskan verifikasi belum selesai. |
| Tidak ada sumber relevan | Tandai klaim `unverified`, bukan `contradicted`. |
| Izin clipboard ditolak | Tampilkan instruksi memilih dan menyalin teks manual. |
| IndexedDB tidak tersedia/penuh | Beri peringatan autosave gagal dan sarankan menyalin artikel. |
| Target saran sudah berubah | Tandai temuan `stale` dan nonaktifkan apply. |

## 14. Acceptance criteria

### 14.1 Scoring

- [ ] Bobot setiap rubric tepat 100%.
- [ ] Skor kriteria di luar 0–100 atau bukan kelipatan 5 ditolak.
- [ ] Skor akhir dihitung deterministik di backend.
- [ ] Batas 49/50, 69/70, dan 84/85 menghasilkan status yang benar.
- [ ] Hard gate mengalahkan status berbasis skor, tetapi `rawScore` tetap terlihat.
- [ ] `readiness` selalu konsisten dengan band `effectiveScore` setelah hard gate.
- [ ] `rawScore` menggabungkan `qualityScore` (rubric) dan kealamian gaya (`100 − AI-likeness`) dengan bobot AI-likeness 15%; saat `insufficient_text`, `rawScore = qualityScore`.
- [ ] Issue tidak mengurangi nilai untuk kedua kalinya.

### 14.2 Artikel dan penyimpanan

- [ ] Pengguna dapat membuat, mengedit, dan memulihkan draft lokal.
- [ ] Paste mempertahankan format dasar tanpa memasukkan script/style berbahaya.
- [ ] Autosave tidak mengganggu pengetikan dan menampilkan statusnya.
- [ ] Perubahan artikel setelah review menandai hasil sebagai kedaluwarsa.
- [ ] Menghapus seluruh data lokal benar-benar menghapus draft dan review setelah konfirmasi.

### 14.3 Impor URL

- [ ] URL publik yang didukung menghasilkan judul dan body yang dapat diedit.
- [ ] Localhost, private IP, protokol non-HTTP, dan redirect berbahaya ditolak.
- [ ] HTML hasil impor disanitasi.
- [ ] Paywall, timeout, body kosong, dan konten terlalu besar memiliki pesan jelas.
- [ ] Judul hasil impor sama dengan `h1` utama; metadata dan slug hanya digunakan sesuai precedence.
- [ ] Judul tidak pernah diringkas, diterjemahkan, atau ditulis ulang oleh model.
- [ ] Header/footer berulang, nomor halaman, navigasi, iklan, dan boilerplate website tidak muncul di editor.
- [ ] Pembersihan noise tidak menghapus heading, paragraf, tabel, FAQ, atau kesimpulan artikel.
- [ ] Heading, bold, italic, daftar, quote, link, dan tabel yang valid tetap terformat.
- [ ] Tabel lebar dapat dibaca dengan horizontal scroll di mobile.
- [ ] Struktur yang tidak dapat dipulihkan tidak menghilangkan teks dan menghasilkan warning.

### 14.4 Review dan saran

- [ ] Kelima tipe artikel menggunakan rubric yang benar.
- [ ] Hasil mencakup skor, status, alasan, kekuatan, prioritas, temuan, dan fact-check.
- [ ] Pemilihan temuan menyorot blok yang benar.
- [ ] Saran dapat diterapkan dan di-undo satu per satu.
- [ ] Saran tidak dapat diterapkan jika kutipan sumber sudah berubah.
- [ ] Kegagalan review tidak menghilangkan draft atau perubahan yang sudah disimpan.

### 14.5 Fact-check

- [ ] Maksimal 10 klaim material diperiksa dan coverage ditampilkan.
- [ ] Berita menggunakan topik pencarian `news`; tipe lain `general`.
- [ ] Setiap URL sitasi cocok dengan URL dari respons Tavily pada review yang sama.
- [ ] Setiap fact-check memuat `searchedAt`.
- [ ] Tidak adanya bukti menghasilkan `unverified`, bukan `contradicted`.
- [ ] Klaim critical diprioritaskan sebelum klaim lain.
- [ ] Klaim utama berita yang tidak terverifikasi mengaktifkan score cap 69.

### 14.6 AI-likeness

- [ ] Enam bobot indikator berjumlah tepat 100%.
- [ ] Skor AI-likeness digabung ke `rawScore` via komponen kealamian gaya berbobot 15% (§7.1).
- [ ] Batas 24/25, 49/50, dan 74/75 menghasilkan label yang benar.
- [ ] Artikel < 150 kata menghasilkan `insufficient_text` dan `score: null`.
- [ ] Setiap indikator aktif memiliki kutipan yang cocok dengan blok artikel.
- [ ] UI dan laporan selalu menampilkan disclaimer bahwa skor bukan bukti kepengarangan AI.
- [ ] Mengubah skor AI-likeness mengubah `rawScore`/`effectiveScore`/readiness sesuai bobot 15%, tetapi tidak mengubah hasil hard gate.
- [ ] Saran memperbaiki kekhususan, repetisi, ritme, atau struktur tanpa mengarang pengalaman/fakta.

### 14.7 Ekspor dan aksesibilitas

- [ ] Salin artikel menggunakan versi terkini dan menyediakan fallback plain text.
- [ ] Laporan Markdown memuat seluruh komponen audit dan sumber.
- [ ] Alur utama dapat diselesaikan hanya dengan keyboard.
- [ ] Progress, error, readiness, severity, dan fact status dapat dipahami tanpa warna atau motion.
- [ ] Layout berfungsi pada desktop, tablet, dan mobile tanpa kehilangan fitur.

## 15. Strategi pengujian

### 15.1 Unit test

- Total bobot rubric dan formula weighted score.
- Batas readiness dan seluruh hard gate (termasuk konsistensi `readiness` ↔ `effectiveScore`).
- Validasi schema domain dan structured output.
- Pencocokan URL sitasi dengan allowlist Tavily.
- Content hash dan stale-state detection.
- Generator laporan Markdown.
- Validasi URL, IP, redirect, dan ukuran konten.
- Precedence judul, normalisasi suffix situs, deteksi header/footer berulang, serta parser Markdown/HTML ke rich-text blocks.
- Formula, batas label, bukti kutipan, kontribusi skor AI-likeness ke `rawScore` (bobot 15%), dan penanganan `insufficient_text`.

### 15.2 Integration test

- Mock Azure output valid, schema invalid, timeout, rate limit, dan error upstream.
- Mock Tavily dengan sumber pendukung, bertentangan, duplikat, kosong, invalid URL, dan timeout.
- Pipeline lengkap untuk masing-masing tipe artikel.
- Impor URL, sanitasi, dan fallback paste manual.
- Preservasi heading/inline marks/list/table serta fallback aman ketika struktur sumber rusak.
- Penyimpanan dan pemulihan IndexedDB.
- Mock hasil AI-likeness valid, sampel tidak cukup, bukti kutipan tidak cocok, dan respons yang membuat klaim kepengarangan terlarang.

### 15.3 Fixture editorial Bahasa Indonesia

Minimal dua fixture per tipe artikel yang mencakup:

- Berita dengan 5W1H tidak lengkap, bahasa bias, dan klaim utama tidak terverifikasi.
- Review dengan klaim spesifikasi salah, metode uji tidak jelas, dan disclosure hilang.
- Artikel SEO dengan search intent meleset, keyword stuffing, dan isi generik.
- Opini dengan tesis kabur, sesat pikir, dan fakta yang dicampur dengan pendapat.
- Tutorial dengan langkah hilang, urutan keliru, dan instruksi berbahaya tanpa peringatan.
- Kesalahan ejaan, tanda baca, kalimat tidak efektif, istilah tidak konsisten, dan tautan palsu.
- Teks manusia formal/teknis, teks terjemahan, teks AI-like generik, teks campuran hasil edit, dan teks dengan struktur sengaja berulang untuk mengukur false positive Bahasa Indonesia.
- Fixture `perbandingan-perfume-dior` dengan header institusi dan nomor halaman berulang; judul hasil harus persis `Perbedaan Dior Sauvage EDT, EDP, Parfum, dan Elixir`, seluruh noise halaman dibuang, serta heading, FAQ, dan kedua tabel dipertahankan.

### 15.4 End-to-end test

- Membuat draft → memilih tipe → review → membuka sumber → menerapkan saran → undo → salin → ekspor.
- Mengimpor URL → mengedit artikel → review → refresh → memulihkan hasil lokal.
- Mengimpor artikel kompleks → memeriksa judul → memastikan format heading/bold/italic/tabel → membandingkan preview dengan sumber.
- Mengubah artikel setelah review → melihat stale state → menjalankan review ulang.
- Menjalankan alur mobile dengan tab Artikel/Review dan keyboard/screen reader dasar.
- Membuka indikator AI-likeness → menavigasi ke kutipan → menerapkan saran → memastikan skor hanya berubah setelah review ulang (hasil ditandai kedaluwarsa), bukan otomatis.

## 16. Risiko dan mitigasi

| Risiko | Mitigasi |
|---|---|
| Model memberi skor tidak konsisten | Rubric eksplisit, nilai kelipatan 5, structured output, fixture evaluasi, dan perhitungan backend. |
| AI-likeness false positive menurunkan skor / menuduh penulis | Bobot dibatasi **15%** terhadap skor keseluruhan, wajib bukti lintas indikator + disclaimer, teks formal/teknis/terjemahan tidak di-flag otomatis, larang tuduhan kepengarangan & keputusan otomatis, kalibrasi fixture Bahasa Indonesia lintas domain. |
| Model mengarang sitasi | Allowlist URL Tavily dan validasi server sebelum hasil diterima. |
| Hasil pencarian bias/tidak cukup | Prioritas sumber primer, dua sumber independen, status `unverified`, coverage transparan. |
| Latency tinggi karena banyak klaim | Batasi 10 klaim, prioritaskan importance, batasi lima hasil per kueri, tampilkan progress. |
| Artikel sensitif masuk log | Redaction, larangan payload logging, telemetri hanya metadata non-konten. |
| Data lokal hilang | Autosave, peringatan penyimpanan lokal, salin artikel, laporan unduhan. |
| Prompt injection dari artikel/sumber | Perlakukan semua konten sebagai data, schema ketat, tanpa tool authority ke teks artikel. |
| Pembersihan noise menghapus isi artikel | Gunakan beberapa sinyal, bandingkan rasio teks sebelum/sesudah, pertahankan bagian ber-confidence rendah, tampilkan warning, dan uji fixture lintas situs. |
| Format sumber rusak saat impor | Gunakan output Markdown, rich-text schema eksplisit, fallback text-preserving, dan pengujian visual tabel responsif. |
| Skor dianggap keputusan final | Alasan transparan, bukti yang dapat dibuka, disclaimer, keputusan penerbitan tetap pada editor. |

## 17. Urutan implementasi yang disarankan

1. Fondasi Next.js/TypeScript/Tailwind, tipe domain, rubric, dan scoring deterministik.
2. Editor, pemilihan tipe, autosave IndexedDB, serta stale-state detection.
3. Integrasi Azure structured output untuk proofreading, scoring, dan AI-likeness tanpa fact-check.
4. Tavily Extract untuk impor URL dengan proteksi SSRF, resolusi judul, pembersihan noise, preservasi rich text, dan sanitasi.
5. Pipeline ekstraksi klaim, Tavily Search, validasi sitasi, dan hard gate.
6. Inspector, highlight dua arah, apply/dismiss/undo, copy, dan ekspor Markdown.
7. Accessibility, observability non-konten, rate limit, fixture evaluasi, dan pengujian end-to-end.

## 18. Keputusan final MVP

- Nama kerja: **Erza AI Reviewer**.
- Bahasa UI dan artikel: Bahasa Indonesia.
- Tipe artikel dipilih manual; konteks tambahan diinferensikan agent.
- AI: Azure AI Foundry dengan deployment configurable yang mendukung structured output.
- Web search dan impor URL: Tavily.
- Impor wajib mempertahankan judul sumber dan rich formatting serta membuang boilerplate website/header-footer dokumen.
- Penyimpanan artikel: IndexedDB di browser, tanpa akun dan tanpa persistensi server.
- Batas artikel: 50–5.000 kata.
- Batas fact-check: 10 klaim material dan lima hasil per kueri.
- Output: saran per temuan, sinyal AI-likeness (digabung ke skor, bobot 15%), salin artikel, dan laporan Markdown.
- AI-likeness **digabung** ke skor kesiapan dengan bobot 15% (komponen kealamian gaya), tetapi tidak mengaktifkan hard gate dan bukan bukti kepengarangan.
- Keputusan publikasi selalu berada pada pengguna.

---

## Lampiran A — Perubahan dari v1.1

Enam perbaikan yang dibawa v2 dibanding `prd.md`:

1. **`FactCheck.searchedAt`** ditambahkan agar konsisten dengan deskripsi "waktu pencarian" ([§8.3](#83-status-fact-check), [§10.4](#104-tipe-domain-utama)).
2. **Relasi `effectiveScore` ↔ `readiness` di bawah hard gate** ditegaskan dengan aturan `min(scoreCap)` yang deterministik, sehingga `readiness` selalu konsisten dengan band skor ([§7.9](#79-hard-gate)).
3. **Kode hard gate dienumerasi** melalui tipe `HardGateCode` ([§7.9](#79-hard-gate), [§10.4](#104-tipe-domain-utama)).
4. **Perilaku artikel non-Bahasa-Indonesia** didefinisikan sebagai peringatan non-blocking, bukan gagal diam-diam ([§9.5](#95-utility-copy-utama), [§13](#13-error-states)).
5. **Target performa** kini mencakup rentang penuh: ≤2.000 kata (90 s) dan 2.000–5.000 kata (150 s) ([§3.2](#32-indikator-keberhasilan), [§11.3](#113-reliability)).
6. **`jumlah kata` dan `status kedaluwarsa`** ditegaskan sebagai nilai turunan, bukan field tersimpan ([§10.4](#104-tipe-domain-utama)).

## Lampiran B — Perubahan v2.0 → v2.1

1. **AI-likeness kini digabung ke skor kesiapan.** Skor keseluruhan menjadi kombinasi `qualityScore` (rubric per tipe) dan `styleNaturalness = 100 − aiLikenessScore`, dengan bobot AI-likeness **15%** (`W_ai`, configurable dan dikalibrasi fixture). Saat `insufficient_text` (< 150 kata), `rawScore = qualityScore` ([§7.1](#71-aturan-umum), [§7.8](#78-rubric-sinyal-ai-likeness), [§10.4](#104-tipe-domain-utama)). Guardrail keamanan dipertahankan: AI-likeness tetap **tidak** mengaktifkan hard gate, **tidak** dipakai untuk moderasi otomatis, dan **bukan** bukti kepengarangan; teks formal/teknis/terjemahan tidak boleh di-flag otomatis.

## Lampiran C — Perubahan v2.1 → v2.2

1. **Noise removal diperketat.** Pipeline menghapus boilerplate website, header/footer dokumen berulang, marker dekoratif, dan nomor halaman dengan heuristik konservatif serta warning saat confidence rendah.
2. **Judul mengikuti sumber.** Precedence judul ditetapkan dari `h1`, `og:title`, `<title>`, heading dokumen, lalu slug sebagai fallback; model dilarang membuat ulang judul.
3. **Rich formatting dipertahankan.** Model `ArticleBlock` mendukung heading bertingkat, inline marks, link, list, quote, horizontal rule, serta tabel dengan fallback yang tidak menghilangkan teks.
4. **Fixture regresi ditambahkan.** Dokumen `perbandingan-perfume-dior` menjadi fixture untuk memastikan noise halaman hilang, judul benar, dan struktur artikel/tabel tetap terjaga.
2. **Gaya desain** diperjelas menjadi **clean, modern, minimalist, SaaS-like** dengan dukungan mode terang & gelap ([§9.1](#91-visual-thesis)).
