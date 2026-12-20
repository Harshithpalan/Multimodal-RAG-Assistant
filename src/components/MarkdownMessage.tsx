"use client";

import React from "react";

interface MarkdownMessageProps {
  content: string;
  onCitationClick?: (rank: number) => void;
}

function renderInline(
  text: string,
  onCitationClick?: (rank: number) => void
): React.ReactNode[] {
  // Split on inline code, bold, and [N] citation markers
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\[\d+\])/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith("`") && part.endsWith("`") && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-800/90 px-1.5 py-0.5 font-mono text-xs text-cyan-300 border border-slate-700/70"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith("**") && part.endsWith("**") && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }

    const citationMatch = part.match(/^\[(\d+)\]$/);
    if (citationMatch) {
      const rank = Number(citationMatch[1]);
      return (
        <button
          key={idx}
          type="button"
          onClick={() => onCitationClick?.(rank)}
          title={`Inspect source [${rank}]`}
          className="mx-0.5 inline-flex items-center rounded-md bg-indigo-500/20 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-300 ring-1 ring-inset ring-indigo-400/40 transition hover:bg-indigo-500/35 hover:text-white cursor-pointer"
        >
          [{rank}]
        </button>
      );
    }

    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function MarkdownMessage({
  content,
  onCitationClick,
}: MarkdownMessageProps) {
  const blocks = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-slate-200">
      {blocks.map((block, bIdx) => {
        if (block.startsWith("```") && block.endsWith("```")) {
          const inner = block.slice(3, -3);
          const firstNewline = inner.indexOf("\n");
          const code = firstNewline >= 0 ? inner.slice(firstNewline + 1) : inner;
          return (
            <pre
              key={bIdx}
              className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950/90 p-3 font-mono text-xs text-slate-200"
            >
              <code>{code}</code>
            </pre>
          );
        }

        const lines = block.split("\n");
        return (
          <div key={bIdx} className="space-y-1.5">
            {lines.map((line, lIdx) => {
              const trimmed = line.trim();
              if (!trimmed) return <div key={lIdx} className="h-1" />;

              if (trimmed.startsWith("### ")) {
                return (
                  <h4
                    key={lIdx}
                    className="pt-1 text-sm font-semibold text-white"
                  >
                    {renderInline(trimmed.slice(4), onCitationClick)}
                  </h4>
                );
              }
              if (trimmed.startsWith("## ")) {
                return (
                  <h3
                    key={lIdx}
                    className="pt-1 text-base font-semibold text-white"
                  >
                    {renderInline(trimmed.slice(3), onCitationClick)}
                  </h3>
                );
              }
              if (trimmed.startsWith("# ")) {
                return (
                  <h2
                    key={lIdx}
                    className="pt-1 text-lg font-bold text-white"
                  >
                    {renderInline(trimmed.slice(2), onCitationClick)}
                  </h2>
                );
              }
              if (trimmed.startsWith("> ")) {
                return (
                  <blockquote
                    key={lIdx}
                    className="border-l-2 border-indigo-400/70 bg-indigo-950/30 pl-3 py-1.5 pr-2 rounded-r-md text-xs text-slate-300"
                  >
                    {renderInline(trimmed.slice(2), onCitationClick)}
                  </blockquote>
                );
              }
              if (/^[-*]\s+/.test(trimmed)) {
                return (
                  <div key={lIdx} className="flex gap-2 pl-1">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-cyan-400/80" />
                    <div className="flex-1">
                      {renderInline(
                        trimmed.replace(/^[-*]\s+/, ""),
                        onCitationClick
                      )}
                    </div>
                  </div>
                );
              }
              if (/^\d+\.\s+/.test(trimmed)) {
                const num = trimmed.match(/^(\d+)\.\s+/)?.[1];
                return (
                  <div key={lIdx} className="flex gap-2 pl-1">
                    <span className="font-mono text-xs font-semibold text-cyan-400 pt-0.5">
                      {num}.
                    </span>
                    <div className="flex-1">
                      {renderInline(
                        trimmed.replace(/^\d+\.\s+/, ""),
                        onCitationClick
                      )}
                    </div>
                  </div>
                );
              }

              return (
                <p key={lIdx}>{renderInline(line, onCitationClick)}</p>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
