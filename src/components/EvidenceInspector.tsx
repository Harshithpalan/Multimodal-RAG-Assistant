"use client";

import React from "react";
import { BookOpen, Sparkles, FileText, Image as ImageIcon, Music, FileCode2 } from "lucide-react";
import { RetrievedCitation, Modality } from "@/lib/types";

interface EvidenceInspectorProps {
  citations: RetrievedCitation[];
  activeRank: number | null;
  onSelectRank: (rank: number) => void;
}

function ModalityPill({ modality }: { modality: Modality }) {
  const map: Record<Modality, { icon: React.ReactNode; label: string; cls: string }> = {
    text: {
      icon: <FileText className="h-3 w-3" />,
      label: "TEXT",
      cls: "text-sky-300 bg-sky-500/15 border-sky-500/30",
    },
    image: {
      icon: <ImageIcon className="h-3 w-3" />,
      label: "IMAGE",
      cls: "text-emerald-300 bg-emerald-500/15 border-emerald-500/30",
    },
    pdf: {
      icon: <FileCode2 className="h-3 w-3" />,
      label: "PDF",
      cls: "text-amber-300 bg-amber-500/15 border-amber-500/30",
    },
    audio: {
      icon: <Music className="h-3 w-3" />,
      label: "AUDIO",
      cls: "text-fuchsia-300 bg-fuchsia-500/15 border-fuchsia-500/30",
    },
  };
  const cfg = map[modality];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${cfg.cls}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

export function EvidenceInspector({
  citations,
  activeRank,
  onSelectRank,
}: EvidenceInspectorProps) {
  return (
    <aside className="flex h-full flex-col border-l border-slate-800/80 bg-[#0b0e14]">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-cyan-500/15 text-cyan-400 ring-1 ring-cyan-500/30">
            <BookOpen className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Evidence Inspector</h2>
            <p className="text-[11px] text-slate-400">
              {citations.length
                ? `${citations.length} grounded citations`
                : "Ask a question to inspect sources"}
            </p>
          </div>
        </div>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {!citations.length ? (
          <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-900/20 p-6 text-center">
            <Sparkles className="h-6 w-6 text-slate-600" />
            <p className="mt-2 text-xs font-medium text-slate-300">
              No active citations yet
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Retrieved text chunks, PDF excerpts, image previews, and audio transcripts appear here with relevance scores.
            </p>
          </div>
        ) : (
          citations.map((c) => {
            const isSelected = activeRank === c.rank;
            const pct = Math.round(c.score * 100);
            return (
              <div
                key={c.chunkId}
                onClick={() => onSelectRank(c.rank)}
                className={`cursor-pointer rounded-xl border p-3 transition ${
                  isSelected
                    ? "border-indigo-400/70 bg-indigo-950/25 shadow-[0_0_0_1px_rgba(129,140,248,0.3)]"
                    : "border-slate-800/80 bg-slate-900/45 hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded bg-indigo-500/20 px-1.5 font-mono text-[11px] font-bold text-indigo-300">
                      [{c.rank}]
                    </span>
                    <ModalityPill modality={c.modality} />
                  </div>
                  <span className="font-mono text-[11px] text-cyan-300">
                    {pct}% match
                  </span>
                </div>

                <p className="mt-2 truncate text-xs font-semibold text-slate-100">
                  {c.documentName}
                </p>
                {c.location && (
                  <p className="text-[10px] text-slate-500">{c.location}</p>
                )}

                <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400"
                    style={{ width: `${Math.max(pct, 8)}%` }}
                  />
                </div>

                {c.modality === "image" && c.previewDataUrl && (
                  <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={c.previewDataUrl}
                      alt={c.documentName}
                      className="max-h-40 w-full object-contain"
                    />
                  </div>
                )}

                {c.modality === "audio" && c.previewDataUrl && (
                  <audio
                    controls
                    src={c.previewDataUrl}
                    className="mt-2.5 h-8 w-full"
                  />
                )}

                <p className="mt-2.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-300">
                  {c.content}
                </p>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
