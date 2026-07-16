// Lightweight Indonesian-language heuristic — PRD §13 (non-blocking warning).
// Not a classifier; just a stopword-ratio signal to nudge the user.
const ID_STOPWORDS = [
  "yang", "dan", "di", "ini", "itu", "dengan", "untuk", "tidak", "dari", "dalam",
  "akan", "pada", "juga", "saya", "kita", "atau", "adalah", "karena", "sebagai",
  "oleh", "tersebut", "bisa", "sudah", "lebih", "agar", "para", "mereka", "kami",
];

export function looksIndonesian(text: string): boolean {
  const words = text.toLowerCase().match(/[a-zà-ÿ]+/g);
  if (!words || words.length < 30) return true; // too short to judge — don't warn
  const stop = new Set(ID_STOPWORDS);
  let hits = 0;
  for (const w of words) if (stop.has(w)) hits++;
  return hits / words.length >= 0.03;
}
