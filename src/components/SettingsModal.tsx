"use client";

import React, { useState } from "react";
import { X, KeyRound, Sliders } from "lucide-react";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  model: string;
  topK: number;
  onSave: (next: { apiKey: string; model: string; topK: number }) => void;
}

export function SettingsModal({
  open,
  onClose,
  apiKey,
  model,
  topK,
  onSave,
}: SettingsModalProps) {
  const [draftKey, setDraftKey] = useState(apiKey);
  const [draftModel, setDraftModel] = useState(model);
  const [draftTopK, setDraftTopK] = useState(topK);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#0f131c] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">
              RAG &amp; Multimodal Settings
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div>
            <label className="flex items-center gap-1.5 text-xs font-medium text-slate-200">
              <KeyRound className="h-3.5 w-3.5 text-cyan-400" />
              Gemini API Key (optional — stored in browser)
            </label>
            <input
              type="password"
              value={draftKey}
              onChange={(e) => setDraftKey(e.target.value)}
              placeholder="AIza... (leave blank for Local Hybrid RAG Mode)"
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Enables Gemini 2.5 Vision, PDF/Audio transcription, dense embeddings, and grounded multimodal synthesis.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-200">
              Multimodal Model
            </label>
            <select
              value={draftModel}
              onChange={(e) => setDraftModel(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="gemini-2.5-flash">Gemini 2.5 Flash (Fast &amp; Multimodal)</option>
              <option value="gemini-2.5-pro">Gemini 2.5 Pro (Deep Reasoning)</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs font-medium text-slate-200">
              <span>Top-K Retrieved Chunks</span>
              <span className="font-mono text-cyan-300">{draftTopK}</span>
            </div>
            <input
              type="range"
              min={2}
              max={10}
              value={draftTopK}
              onChange={(e) => setDraftTopK(Number(e.target.value))}
              className="mt-2 w-full accent-indigo-500"
            />
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave({
                apiKey: draftKey.trim(),
                model: draftModel,
                topK: draftTopK,
              });
              onClose();
            }}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500 cursor-pointer"
          >
            Save Settings
          </button>
        </div>
      </div>
    </div>
  );
}
