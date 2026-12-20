"use client";

import React, { useRef, useState } from "react";
import {
  FileText,
  Image as ImageIcon,
  FileCode2,
  Music,
  Upload,
  Trash2,
  Plus,
  RotateCcw,
  Loader2,
  Database,
} from "lucide-react";
import { Modality } from "@/lib/types";

export interface DocumentListItem {
  id: string;
  name: string;
  modality: Modality;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  summary: string;
  chunkCount: number;
  previewDataUrl?: string;
}

interface KnowledgeSidebarProps {
  documents: DocumentListItem[];
  totalChunks: number;
  activeFilter: Modality | "all";
  onFilterChange: (filter: Modality | "all") => void;
  onUploadFiles: (files: FileList | File[]) => Promise<void>;
  onAddNote: (title: string, content: string) => Promise<void>;
  onDeleteDocument: (id: string) => Promise<void>;
  onResetSamples: () => Promise<void>;
  onClearAll: () => Promise<void>;
  isIngesting: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function ModalityBadge({ modality }: { modality: Modality }) {
  const styles: Record<Modality, { label: string; cls: string; icon: React.ReactNode }> = {
    text: {
      label: "TEXT",
      cls: "bg-sky-500/15 text-sky-300 border-sky-500/30",
      icon: <FileText className="h-3 w-3" />,
    },
    image: {
      label: "IMAGE",
      cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
      icon: <ImageIcon className="h-3 w-3" />,
    },
    pdf: {
      label: "PDF",
      cls: "bg-amber-500/15 text-amber-300 border-amber-500/30",
      icon: <FileCode2 className="h-3 w-3" />,
    },
    audio: {
      label: "AUDIO",
      cls: "bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/30",
      icon: <Music className="h-3 w-3" />,
    },
  };
  const cfg = styles[modality];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${cfg.cls}`}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
}

export function KnowledgeSidebar({
  documents,
  totalChunks,
  activeFilter,
  onFilterChange,
  onUploadFiles,
  onAddNote,
  onDeleteDocument,
  onResetSamples,
  onClearAll,
  isIngesting,
}: KnowledgeSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showNoteForm, setShowNoteForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState("");
  const [noteContent, setNoteContent] = useState("");

  const filteredDocs =
    activeFilter === "all"
      ? documents
      : documents.filter((d) => d.modality === activeFilter);

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      await onUploadFiles(e.dataTransfer.files);
    }
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteContent.trim()) return;
    await onAddNote(noteTitle.trim() || "quick-note.md", noteContent.trim());
    setNoteTitle("");
    setNoteContent("");
    setShowNoteForm(false);
  };

  return (
    <aside className="flex h-full flex-col border-r border-slate-800/80 bg-[#0b0e14]">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
            <Database className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white">Knowledge Base</h2>
            <p className="text-[11px] text-slate-400">
              {documents.length} assets · {totalChunks} chunks
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setShowNoteForm((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-700/80 bg-slate-800/60 px-2 py-1 text-xs font-medium text-slate-200 transition hover:bg-slate-700 cursor-pointer"
        >
          <Plus className="h-3.5 w-3.5" />
          Note
        </button>
      </div>

      {/* Dropzone */}
      <div className="p-3">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-3 py-4 text-center transition ${
            isDragging
              ? "border-indigo-400 bg-indigo-500/10"
              : "border-slate-700/80 bg-slate-900/40 hover:border-slate-600 hover:bg-slate-900/70"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".txt,.md,.csv,.json,.pdf,.png,.jpg,.jpeg,.webp,.gif,.svg,.mp3,.wav,.m4a,.ogg"
            className="hidden"
            onChange={(e) => {
              if (e.target.files?.length) {
                void onUploadFiles(e.target.files);
                e.target.value = "";
              }
            }}
          />
          {isIngesting ? (
            <Loader2 className="h-5 w-5 animate-spin text-indigo-400" />
          ) : (
            <Upload className="h-5 w-5 text-slate-400" />
          )}
          <p className="mt-1.5 text-xs font-medium text-slate-200">
            {isIngesting ? "Indexing multimodal asset..." : "Drop files or click to upload"}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Docs, PDF, Images, Audio
          </p>
        </div>

        {showNoteForm && (
          <form
            onSubmit={handleNoteSubmit}
            className="mt-3 space-y-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3"
          >
            <input
              type="text"
              placeholder="Title (e.g. meeting-notes.md)"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <textarea
              rows={4}
              placeholder="Paste text, markdown, JSON, or transcript..."
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNoteForm(false)}
                className="rounded-md px-2.5 py-1 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isIngesting || !noteContent.trim()}
                className="rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50 cursor-pointer"
              >
                Index Note
              </button>
            </div>
          </form>
        )}

        {/* Modality Filters */}
        <div className="mt-3 flex flex-wrap gap-1">
          {(["all", "text", "image", "pdf", "audio"] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => onFilterChange(m)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium capitalize transition cursor-pointer ${
                activeFilter === m
                  ? "bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/40"
                  : "bg-slate-900/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* Document List */}
      <div className="flex-1 space-y-2 overflow-y-auto px-3 pb-3">
        {filteredDocs.length === 0 ? (
          <div className="rounded-xl border border-slate-800/70 bg-slate-900/30 p-4 text-center text-xs text-slate-500">
            No {activeFilter === "all" ? "" : activeFilter} assets indexed.
          </div>
        ) : (
          filteredDocs.map((doc) => (
            <div
              key={doc.id}
              className="group rounded-xl border border-slate-800/80 bg-slate-900/45 p-2.5 transition hover:border-slate-700 hover:bg-slate-900/80"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <ModalityBadge modality={doc.modality} />
                    <span className="text-[10px] text-slate-500">
                      {doc.chunkCount}c · {formatBytes(doc.sizeBytes)}
                    </span>
                  </div>
                  <p
                    className="mt-1.5 truncate text-xs font-medium text-slate-100"
                    title={doc.name}
                  >
                    {doc.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteDocument(doc.id)}
                  title="Remove asset"
                  className="rounded p-1 text-slate-500 opacity-70 transition hover:bg-rose-500/15 hover:text-rose-400 group-hover:opacity-100 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              {doc.modality === "image" && doc.previewDataUrl && (
                <div className="mt-2 overflow-hidden rounded-lg border border-slate-800 bg-slate-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={doc.previewDataUrl}
                    alt={doc.name}
                    className="h-20 w-full object-cover"
                  />
                </div>
              )}

              <p className="mt-1.5 line-clamp-2 text-[11px] leading-snug text-slate-400">
                {doc.summary}
              </p>
            </div>
          ))
        )}
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between border-t border-slate-800/80 px-3 py-2.5 text-[11px]">
        <button
          type="button"
          onClick={() => void onResetSamples()}
          className="inline-flex items-center gap-1 text-slate-400 transition hover:text-indigo-300 cursor-pointer"
        >
          <RotateCcw className="h-3 w-3" />
          Load Samples
        </button>
        <button
          type="button"
          onClick={() => void onClearAll()}
          className="text-slate-500 transition hover:text-rose-400 cursor-pointer"
        >
          Clear All
        </button>
      </div>
    </aside>
  );
}
