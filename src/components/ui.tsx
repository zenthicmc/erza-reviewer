"use client";

import { type ButtonHTMLAttributes, type ReactNode } from "react";
import { TONE_CLASSES, type Tone } from "@/lib/ui/labels";

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(" ");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors focus-ring disabled:opacity-40 disabled:cursor-not-allowed";
  const sizes = { sm: "h-8 px-3 text-sm", md: "h-10 px-4 text-sm" };
  const variants = {
    primary: "bg-accent text-white hover:bg-accent-hover shadow-sm",
    secondary:
      "bg-surface-raised text-ink ring-1 ring-line hover:bg-surface-sunken",
    ghost: "text-ink-muted hover:bg-surface-sunken hover:text-ink",
    danger:
      "bg-rose-600 text-white hover:bg-rose-700 shadow-sm",
  };
  return (
    <button className={cx(base, sizes[size], variants[variant], className)} {...props} />
  );
}

export function Badge({
  tone,
  children,
}: {
  tone: Tone;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset",
        TONE_CLASSES[tone],
      )}
    >
      {children}
    </span>
  );
}

export function Card({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cx(
        "rounded-2xl bg-surface-raised ring-1 ring-line shadow-card",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[13px] font-semibold uppercase tracking-wide text-ink-faint">
      {children}
    </h2>
  );
}

/** Accessible circular score dial. */
export function ScoreDial({
  value,
  size = 84,
  tone = "info",
  label,
}: {
  value: number;
  size?: number;
  tone?: Tone;
  label?: string;
}) {
  const stroke = 8;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.max(0, Math.min(100, value)) / 100;
  const toneStroke: Record<Tone, string> = {
    positive: "#059669",
    info: "#0284c7",
    warning: "#d97706",
    critical: "#e11d48",
    neutral: "#64748b",
  };
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`${label ?? "Skor"}: ${value} dari 100`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} strokeWidth={stroke} className="fill-none stroke-line" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          strokeWidth={stroke}
          strokeLinecap="round"
          stroke={toneStroke[tone]}
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="fill-none transition-[stroke-dashoffset] duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-2xl font-semibold tabular-nums text-ink">{value}</span>
      </div>
    </div>
  );
}

export function Meter({ value, tone = "info" }: { value: number; tone?: Tone }) {
  const toneBg: Record<Tone, string> = {
    positive: "bg-emerald-500",
    info: "bg-sky-500",
    warning: "bg-amber-500",
    critical: "bg-rose-500",
    neutral: "bg-slate-400",
  };
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-sunken">
      <div
        className={cx("h-full rounded-full transition-[width] duration-500", toneBg[tone])}
        style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
      />
    </div>
  );
}
