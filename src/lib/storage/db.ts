// IndexedDB storage — PRD §6.6. Drafts, reviews, issue states, UI prefs stay
// in the browser only. No server persistence of article content.
"use client";

import type { ArticleDraft, ReviewResult } from "@/lib/domain/types";

const DB_NAME = "erza-reviewer";
const DB_VERSION = 1;
const STORE_DRAFTS = "drafts";
const STORE_REVIEWS = "reviews";
const STORE_PREFS = "prefs";

export type StoredReview = {
  draftId: string;
  result: ReviewResult;
  // Issue status overrides applied locally (id -> status).
  issueStatus: Record<string, "open" | "accepted" | "dismissed" | "stale">;
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("IndexedDB tidak tersedia"));
  }
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_DRAFTS))
        db.createObjectStore(STORE_DRAFTS, { keyPath: "id" });
      if (!db.objectStoreNames.contains(STORE_REVIEWS))
        db.createObjectStore(STORE_REVIEWS, { keyPath: "draftId" });
      if (!db.objectStoreNames.contains(STORE_PREFS))
        db.createObjectStore(STORE_PREFS, { keyPath: "key" });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(
  store: string,
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export async function saveDraft(draft: ArticleDraft): Promise<void> {
  await tx(STORE_DRAFTS, "readwrite", (s) => s.put(draft));
}

export async function getDraft(id: string): Promise<ArticleDraft | undefined> {
  return tx<ArticleDraft | undefined>(STORE_DRAFTS, "readonly", (s) => s.get(id));
}

export async function listDrafts(): Promise<ArticleDraft[]> {
  const all = await tx<ArticleDraft[]>(STORE_DRAFTS, "readonly", (s) => s.getAll());
  return all.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}

export async function deleteDraft(id: string): Promise<void> {
  await tx(STORE_DRAFTS, "readwrite", (s) => s.delete(id));
  await tx(STORE_REVIEWS, "readwrite", (s) => s.delete(id));
}

export async function saveReview(review: StoredReview): Promise<void> {
  await tx(STORE_REVIEWS, "readwrite", (s) => s.put(review));
}

export async function getReview(draftId: string): Promise<StoredReview | undefined> {
  return tx<StoredReview | undefined>(STORE_REVIEWS, "readonly", (s) => s.get(draftId));
}

export async function getPref<T>(key: string): Promise<T | undefined> {
  const rec = await tx<{ key: string; value: T } | undefined>(
    STORE_PREFS,
    "readonly",
    (s) => s.get(key),
  );
  return rec?.value;
}

export async function setPref<T>(key: string, value: T): Promise<void> {
  await tx(STORE_PREFS, "readwrite", (s) => s.put({ key, value }));
}

export async function clearAllData(): Promise<void> {
  await tx(STORE_DRAFTS, "readwrite", (s) => s.clear());
  await tx(STORE_REVIEWS, "readwrite", (s) => s.clear());
  await tx(STORE_PREFS, "readwrite", (s) => s.clear());
}
