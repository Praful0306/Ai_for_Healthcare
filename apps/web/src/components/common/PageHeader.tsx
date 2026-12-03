import React from "react";
import { cn } from "@/lib/utils";
import { StatusGlyph, type GlyphTone } from "@/components/common/MotionKit";

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  tone?: GlyphTone;
  actions?: React.ReactNode;
  className?: string;
}

const ASCII_WORD_RE = /^[A-Za-z0-9°+.-]+$/;

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  tone = "teal",
  actions,
  className,
}: PageHeaderProps) {
  const words = title.trim().split(/\s+/);
  const hasTail = words.length > 1;
  const lead = hasTail ? words.slice(0, -1).join(" ") : title;
  const tail = hasTail ? words[words.length - 1] : null;
  const tailIsLatin = Boolean(tail && ASCII_WORD_RE.test(tail));

  return (
    <div
      className={cn(
        "relative flex flex-col gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end sm:justify-between",
        className,
      )}
    >
      <div className="space-y-1.5">
        {eyebrow && (
          <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-[11px] font-bold tracking-[0.12em] uppercase text-[var(--sand)] shadow-sm">
            <StatusGlyph tone={tone} />
            <span>{eyebrow}</span>
          </div>
        )}
        <h1 className="font-display text-3xl font-bold leading-[1.04] tracking-wide uppercase text-[var(--fg)] sm:text-4xl">
          <span>{lead}</span>
          {tail && (
            <>
              {" "}
              <span className={tailIsLatin ? "text-outline" : "text-[var(--primary)]"}>{tail}</span>
            </>
          )}
        </h1>
        {subtitle && <p className="max-w-2xl text-sm text-[var(--muted)]">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
