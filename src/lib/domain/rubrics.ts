// Rubric definitions per article type — PRD §7.3–§7.7. Bobot tiap tipe wajib berjumlah 100.
import type { ArticleType } from "./types";

export type RubricCriterion = {
  id: string;
  label: string;
  weight: number;
  measures: string;
};

export const RUBRICS: Record<ArticleType, RubricCriterion[]> = {
  news: [
    { id: "accuracy", label: "Akurasi dan kredibilitas sumber", weight: 30, measures: "Kesesuaian klaim dengan bukti, ketepatan atribusi, kualitas sumber, dan pembedaan fakta dari dugaan." },
    { id: "completeness", label: "Kelengkapan 5W1H dan konteks", weight: 20, measures: "Siapa, apa, kapan, di mana, mengapa, bagaimana, serta konteks yang diperlukan pembaca." },
    { id: "neutrality", label: "Netralitas dan keberimbangan", weight: 15, measures: "Bahasa tidak menghakimi, proporsi perspektif, dan representasi pihak relevan." },
    { id: "structure", label: "Struktur dan kejelasan", weight: 15, measures: "Lead, piramida terbalik bila sesuai, transisi, fokus, dan keterbacaan." },
    { id: "language", label: "Kebahasaan", weight: 10, measures: "Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah." },
    { id: "timeliness", label: "Aktualitas dan transparansi", weight: 10, measures: "Kejelasan waktu, pembaruan, koreksi, keterbatasan informasi, dan status klaim berkembang." },
  ],
  review: [
    { id: "evidence", label: "Bukti pengalaman/metode pengujian", weight: 25, measures: "Kejelasan cara, durasi, kondisi, sampel, atau basis penilaian tanpa mengarang pengalaman personal." },
    { id: "depth", label: "Kedalaman pembahasan", weight: 20, measures: "Cakupan fitur, performa, konteks penggunaan, perbandingan, dan batas produk." },
    { id: "balance", label: "Keseimbangan kelebihan-kekurangan", weight: 15, measures: "Proporsi penilaian positif-negatif dan kesesuaian rekomendasi dengan target pengguna." },
    { id: "claim_accuracy", label: "Akurasi klaim produk", weight: 15, measures: "Spesifikasi, harga, kompatibilitas, kebijakan, dan klaim performa yang dapat diverifikasi." },
    { id: "structure", label: "Struktur dan keterbacaan", weight: 10, measures: "Alur pembahasan, heading, ringkasan keputusan, dan kemudahan pemindaian." },
    { id: "language", label: "Kebahasaan", weight: 10, measures: "Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah." },
    { id: "disclosure", label: "Disclosure dan konflik kepentingan", weight: 5, measures: "Transparansi sponsor, afiliasi, unit pinjaman, atau hubungan komersial jika disebut/terindikasi." },
  ],
  seo: [
    { id: "intent", label: "Pemenuhan search intent", weight: 25, measures: "Kesesuaian isi dengan pertanyaan/topik utama dan kebutuhan pembaca yang diinferensikan." },
    { id: "depth", label: "Kedalaman dan akurasi", weight: 20, measures: "Kelengkapan penjelasan, kebenaran klaim, serta dukungan bukti." },
    { id: "originality", label: "Orisinalitas dan nilai tambah", weight: 20, measures: "Insight, contoh, sintesis, atau sudut yang melampaui rangkuman generik." },
    { id: "structure", label: "Struktur dan keterbacaan", weight: 15, measures: "Heading logis, paragraf efektif, daftar yang berguna, dan kemudahan menemukan jawaban." },
    { id: "optimization", label: "Optimasi topik/keyword alami", weight: 10, measures: "Konsistensi topik, istilah relevan, judul/heading, dan ketiadaan keyword stuffing." },
    { id: "language", label: "Kebahasaan", weight: 10, measures: "Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah." },
  ],
  opinion: [
    { id: "thesis", label: "Kejelasan tesis dan kekuatan argumen", weight: 25, measures: "Posisi utama, relevansi alasan, dan kemampuan artikel mempertahankan tesis." },
    { id: "evidence", label: "Dukungan bukti", weight: 20, measures: "Data, contoh, sumber, dan pemisahan antara fakta dengan pendapat." },
    { id: "logic", label: "Logika dan koherensi", weight: 20, measures: "Hubungan premis-kesimpulan, konsistensi, transisi, dan ketiadaan sesat pikir material." },
    { id: "nuance", label: "Nuansa dan tanggapan terhadap argumen lain", weight: 15, measures: "Pengakuan keterbatasan, konteks, kontra-argumen, dan sikap terhadap ketidakpastian." },
    { id: "voice", label: "Suara dan orisinalitas", weight: 10, measures: "Sudut pandang khas, ketepatan nada, dan nilai gagasan tanpa mengorbankan kejelasan." },
    { id: "language", label: "Kebahasaan", weight: 10, measures: "Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah." },
  ],
  tutorial: [
    { id: "steps", label: "Ketepatan dan kelengkapan langkah", weight: 30, measures: "Kebenaran instruksi, tidak ada langkah penting hilang, dan hasil sesuai janji." },
    { id: "actionability", label: "Urutan dan actionability", weight: 20, measures: "Langkah berurutan, dapat dilakukan, punya aksi jelas, dan tidak ambigu." },
    { id: "safety", label: "Prasyarat dan keamanan", weight: 15, measures: "Alat, izin, pengetahuan awal, backup, peringatan, dan risiko." },
    { id: "structure", label: "Struktur dan kejelasan", weight: 15, measures: "Heading, penomoran, pemisahan konsep dari aksi, dan keterbacaan." },
    { id: "troubleshooting", label: "Contoh dan troubleshooting", weight: 10, measures: "Contoh hasil, kondisi gagal, cara memeriksa keberhasilan, dan pemulihan." },
    { id: "language", label: "Kebahasaan", weight: 10, measures: "Ejaan, tata bahasa, tanda baca, diksi, dan konsistensi istilah." },
  ],
};

// AI-likeness indicators — PRD §7.8. Total bobot = 100.
export type AILikenessIndicatorDef = {
  id: string;
  label: string;
  weight: number;
  measures: string;
};

export const AI_LIKENESS_INDICATORS: AILikenessIndicatorDef[] = [
  { id: "generic_phrases", label: "Frasa generik dan formulais", weight: 25, measures: "Pembuka/penutup klise, pernyataan aman tanpa muatan, dan konstruksi yang cocok hampir semua topik." },
  { id: "repetition", label: "Repetisi dan struktur terlalu prediktif", weight: 20, measures: "Pengulangan gagasan, pola paragraf seragam, rangkuman berulang, atau urutan yang terasa mekanis." },
  { id: "vagueness", label: "Kurangnya kekhususan dan bukti konkret", weight: 20, measures: "Klaim abstrak tanpa nama, angka, contoh, pengalaman, observasi, sumber, atau konteks." },
  { id: "uniform_rhythm", label: "Keseragaman ritme dan suara", weight: 15, measures: "Panjang kalimat, nada, sintaks, dan intensitas yang sangat seragam sehingga suara editorial datar." },
  { id: "excessive_transitions", label: "Transisi dan daftar yang berlebihan", weight: 10, measures: "Penghubung eksplisit, enumerasi, atau heading yang dipakai mekanis tanpa membantu alur." },
  { id: "filler", label: "Filler, meta-commentary, dan penegasan klise", weight: 10, measures: "Ungkapan pentingnya memahami topik, kesimpulan generik, atau penjelasan tentang apa yang akan/baru dibahas." },
];

export const AI_LIKENESS_DISCLAIMER =
  "Skor ini menilai pola gaya, bukan membuktikan bahwa artikel ditulis oleh AI.";
