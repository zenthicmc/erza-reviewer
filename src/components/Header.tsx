"use client";

import { Button } from "./ui";

export function Header({
  saveStatus,
  demoMode,
  onToggleTheme,
  onOpenHistory,
  onClearData,
}: {
  saveStatus: "idle" | "saving" | "saved" | "error";
  demoMode: boolean;
  onToggleTheme: () => void;
  onOpenHistory: () => void;
  onClearData: () => void;
}) {
  const saveLabel = {
    idle: "",
    saving: "Menyimpan…",
    saved: "Tersimpan lokal",
    error: "Autosave gagal",
  }[saveStatus];

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface-base/80 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4">
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent text-sm font-bold text-white">
            E
          </span>
          <span className="font-semibold text-ink">Erza AI Reviewer</span>
          {demoMode && (
            <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-600 ring-1 ring-amber-500/20 dark:text-amber-300">
              Demo mode
            </span>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span
            aria-live="polite"
            className={saveStatus === "error" ? "text-xs text-rose-500" : "text-xs text-ink-faint"}
          >
            {saveLabel}
          </span>
          <Button size="sm" variant="ghost" onClick={onOpenHistory}>
            Riwayat
          </Button>
          <Button size="sm" variant="ghost" onClick={onToggleTheme} aria-label="Ganti tema terang/gelap">
            ◐
          </Button>
          <Button size="sm" variant="ghost" onClick={onClearData}>
            Data lokal
          </Button>
        </div>
      </div>
    </header>
  );
}
