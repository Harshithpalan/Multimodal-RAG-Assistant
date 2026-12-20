"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Send,
  ImagePlus,
  Settings,
  Sparkles,
  Bot,
  User,
  X,
  PanelLeft,
  PanelRight,
  Loader2,
  Cpu,
  Clock,
} from "lucide-react";
import {
  DocumentListItem,
  KnowledgeSidebar,
} from "@/components/KnowledgeSidebar";
import { EvidenceInspector } from "@/components/EvidenceInspector";
import { MarkdownMessage } from "@/components/MarkdownMessage";
import { SettingsModal } from "@/components/SettingsModal";
import { ChatMessage, Modality, RetrievedCitation } from "@/lib/types";

const STARTER_PROMPTS = [
  "How does the hybrid retrieval pipeline weight dense vs sparse scores?",
  "What are the Top-5 recall and latency numbers in the Q4 benchmarks?",
  "Summarize the Multimodal Hybrid RAG Pipeline diagram.",
  "Compare Local Hybrid RAG Mode with Gemini 2.5 synthesis.",
];

export default function HomePage() {
  const [documents, setDocuments] = useState<DocumentListItem[]>([]);
  const [totalChunks, setTotalChunks] = useState(0);
  const [serverGeminiReady, setServerGeminiReady] = useState(false);

  const [activeFilter, setActiveFilter] = useState<Modality | "all">("all");
  const [isIngesting, setIsIngesting] = useState(false);
  const [isQuerying, setIsQuerying] = useState(false);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [activeCitations, setActiveCitations] = useState<RetrievedCitation[]>([]);
  const [activeRank, setActiveRank] = useState<number | null>(null);

  const [input, setInput] = useState("");
  const [queryImage, setQueryImage] = useState<{
    dataUrl: string;
    base64: string;
    mimeType: string;
    name: string;
  } | null>(null);

  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gemini-2.5-flash");
  const [topK, setTopK] = useState(5);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [showLeftDrawer, setShowLeftDrawer] = useState(false);
  const [showRightDrawer, setShowRightDrawer] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const queryImageInputRef = useRef<HTMLInputElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (cancelled) return;
      try {
        const savedKey = localStorage.getItem("mrag_gemini_key") || "";
        const savedModel = localStorage.getItem("mrag_model") || "gemini-2.5-flash";
        const savedTopK = Number(localStorage.getItem("mrag_topk") || "5");
        if (savedKey) setApiKey(savedKey);
        if (savedModel) setModel(savedModel);
        if (!Number.isNaN(savedTopK) && savedTopK >= 2 && savedTopK <= 10) {
          setTopK(savedTopK);
        }
      } catch {
        // Ignore storage errors
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchDocuments = useCallback(async (keyOverride?: string) => {
    try {
      const res = await fetch("/api/documents", {
        headers: keyOverride ? { "x-gemini-api-key": keyOverride } : {},
      });
      if (!res.ok) return;
      const data = await res.json();
      setDocuments(data.documents || []);
      setTotalChunks(data.totalChunks || 0);
      setServerGeminiReady(Boolean(data.geminiConfigured));
    } catch {
      // Ignore initial fetch error
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/documents", {
          headers: apiKey ? { "x-gemini-api-key": apiKey } : {},
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (cancelled) return;
        setDocuments(data.documents || []);
        setTotalChunks(data.totalChunks || 0);
        setServerGeminiReady(Boolean(data.geminiConfigured));
      } catch {
        // Ignore initial fetch error
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [apiKey]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isQuerying]);

  const handleSaveSettings = (next: {
    apiKey: string;
    model: string;
    topK: number;
  }) => {
    setApiKey(next.apiKey);
    setModel(next.model);
    setTopK(next.topK);
    try {
      localStorage.setItem("mrag_gemini_key", next.apiKey);
      localStorage.setItem("mrag_model", next.model);
      localStorage.setItem("mrag_topk", String(next.topK));
    } catch {
      // Ignore storage errors
    }
    void fetchDocuments(next.apiKey);
  };

  const handleUploadFiles = async (files: FileList | File[]) => {
    setBannerError(null);
    setIsIngesting(true);
    try {
      const formData = new FormData();
      Array.from(files).forEach((f) => formData.append("files", f));
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: apiKey ? { "x-gemini-api-key": apiKey } : {},
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to upload files");
      }
      await fetchDocuments(apiKey);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setIsIngesting(false);
    }
  };

  const handleAddNote = async (title: string, content: string) => {
    setBannerError(null);
    setIsIngesting(true);
    try {
      const res = await fetch("/api/ingest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { "x-gemini-api-key": apiKey } : {}),
        },
        body: JSON.stringify({ title, content }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to index note");
      }
      await fetchDocuments(apiKey);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Failed to index note");
    } finally {
      setIsIngesting(false);
    }
  };

  const handleDeleteDocument = async (id: string) => {
    await fetch(`/api/documents?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    await fetchDocuments(apiKey);
  };

  const handleResetSamples = async () => {
    await fetch("/api/documents?id=all&seed=true", { method: "DELETE" });
    await fetchDocuments(apiKey);
  };

  const handleClearAll = async () => {
    await fetch("/api/documents?id=all&seed=false", { method: "DELETE" });
    await fetchDocuments(apiKey);
  };

  const handleQueryImageSelect = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      const commaIdx = dataUrl.indexOf(",");
      if (commaIdx > -1) {
        setQueryImage({
          dataUrl,
          base64: dataUrl.slice(commaIdx + 1),
          mimeType: file.type || "image/png",
          name: file.name,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text && !queryImage) return;
    if (isQuerying) return;

    setBannerError(null);
    const userMsg: ChatMessage = {
      id: `msg-${crypto.randomUUID().slice(0, 8)}-u`,
      role: "user",
      content: text || "Analyze the attached image against the knowledge base.",
      createdAt: new Date().toISOString(),
      queryImageDataUrl: queryImage?.dataUrl,
    };

    const currentHistory = messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const attachedImg = queryImage;
    setMessages((prev) => [...prev, userMsg]);
    if (!overrideText) setInput("");
    setQueryImage(null);
    setIsQuerying(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(apiKey ? { "x-gemini-api-key": apiKey } : {}),
        },
        body: JSON.stringify({
          query: text,
          topK,
          modalities: activeFilter === "all" ? undefined : [activeFilter],
          queryImageBase64: attachedImg?.base64,
          queryImageMime: attachedImg?.mimeType,
          history: currentHistory,
          model,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Query failed");
      }

      const citations: RetrievedCitation[] = data.citations || [];
      const assistantMsg: ChatMessage = {
        id: `msg-${crypto.randomUUID().slice(0, 8)}-a`,
        role: "assistant",
        content: data.answer,
        createdAt: new Date().toISOString(),
        citations,
        mode: data.mode,
        model: data.model,
        latencyMs: data.latencyMs,
      };

      setMessages((prev) => [...prev, assistantMsg]);
      setActiveCitations(citations);
      setActiveRank(citations[0]?.rank ?? null);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Failed to generate answer");
    } finally {
      setIsQuerying(false);
    }
  };

  const isGeminiActive = Boolean(apiKey.trim()) || serverGeminiReady;

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#07090e] text-slate-100">
      {/* Left Sidebar (Desktop) */}
      <div className="hidden w-80 shrink-0 lg:block">
        <KnowledgeSidebar
          documents={documents}
          totalChunks={totalChunks}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          onUploadFiles={handleUploadFiles}
          onAddNote={handleAddNote}
          onDeleteDocument={handleDeleteDocument}
          onResetSamples={handleResetSamples}
          onClearAll={handleClearAll}
          isIngesting={isIngesting}
        />
      </div>

      {/* Mobile Left Drawer */}
      {showLeftDrawer && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-80 max-w-[85vw] h-full">
            <KnowledgeSidebar
              documents={documents}
              totalChunks={totalChunks}
              activeFilter={activeFilter}
              onFilterChange={setActiveFilter}
              onUploadFiles={handleUploadFiles}
              onAddNote={handleAddNote}
              onDeleteDocument={handleDeleteDocument}
              onResetSamples={handleResetSamples}
              onClearAll={handleClearAll}
              isIngesting={isIngesting}
            />
          </div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setShowLeftDrawer(false)}
          />
        </div>
      )}

      {/* Center Workspace */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex items-center justify-between border-b border-slate-800/80 bg-[#0b0e14]/90 px-4 py-3 backdrop-blur">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowLeftDrawer(true)}
              className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 lg:hidden cursor-pointer"
              title="Open Knowledge Base"
            >
              <PanelLeft className="h-4 w-4" />
            </button>
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 text-white shadow-md shadow-indigo-500/20">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold tracking-tight text-white">
                Multimodal RAG Assistant
              </h1>
              <p className="text-[11px] text-slate-400">
                Docs · PDFs · Images · Audio · Grounded Citations
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                isGeminiActive
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
              }`}
            >
              <Cpu className="h-3 w-3" />
              {isGeminiActive ? model : "Local Hybrid RAG"}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Configure API Key & Retrieval"
              className="rounded-lg border border-slate-800 bg-slate-900/80 p-1.5 text-slate-300 transition hover:border-slate-700 hover:text-white cursor-pointer"
            >
              <Settings className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowRightDrawer(true)}
              className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-300 xl:hidden cursor-pointer"
              title="Open Evidence Inspector"
            >
              <PanelRight className="h-4 w-4" />
            </button>
          </div>
        </header>

        {bannerError && (
          <div className="flex items-center justify-between border-b border-rose-500/30 bg-rose-950/40 px-4 py-2 text-xs text-rose-200">
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-rose-300 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Chat Stream */}
        <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          {messages.length === 0 ? (
            <div className="mx-auto flex max-w-2xl flex-col items-center justify-center pt-10 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-400 ring-1 ring-indigo-500/30">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-xl font-semibold text-white">
                Ask across all your multimodal sources
              </h2>
              <p className="mt-2 max-w-lg text-xs leading-relaxed text-slate-400">
                Upload Markdown, CSV, PDFs, diagrams, or audio in the Knowledge Base, or attach a query image below. Every answer links directly to ranked source citations.
              </p>

              <div className="mt-6 grid w-full gap-2.5 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void sendMessage(prompt)}
                    className="rounded-xl border border-slate-800 bg-slate-900/50 p-3 text-left text-xs text-slate-300 transition hover:border-indigo-500/40 hover:bg-slate-900 hover:text-white cursor-pointer"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-3xl space-y-6">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${
                    msg.role === "user" ? "justify-end" : "justify-start"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl px-4 py-3 ${
                      msg.role === "user"
                        ? "bg-indigo-600/25 border border-indigo-500/30 text-slate-100"
                        : "bg-slate-900/65 border border-slate-800/90 text-slate-200"
                    }`}
                  >
                    {msg.queryImageDataUrl && (
                      <div className="mb-2.5 overflow-hidden rounded-lg border border-slate-700/80 bg-slate-950">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={msg.queryImageDataUrl}
                          alt="Query attachment"
                          className="max-h-48 w-auto object-contain"
                        />
                      </div>
                    )}

                    {msg.role === "user" ? (
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">
                        {msg.content}
                      </p>
                    ) : (
                      <>
                        <MarkdownMessage
                          content={msg.content}
                          onCitationClick={(rank) => {
                            if (msg.citations?.length) {
                              setActiveCitations(msg.citations);
                              setActiveRank(rank);
                              setShowRightDrawer(true);
                            }
                          }}
                        />
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-400">
                            <button
                              type="button"
                              onClick={() => {
                                setActiveCitations(msg.citations || []);
                                setActiveRank(msg.citations?.[0]?.rank ?? null);
                                setShowRightDrawer(true);
                              }}
                              className="font-medium text-cyan-300 hover:text-cyan-200 cursor-pointer"
                            >
                              View {msg.citations.length} retrieved sources →
                            </button>
                            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                              <Clock className="h-3 w-3" />
                              {msg.latencyMs}ms · {msg.model}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  {msg.role === "user" && (
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-slate-300">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))}

              {isQuerying && (
                <div className="flex items-center gap-3">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300 ring-1 ring-indigo-500/30">
                    <Loader2 className="h-4 w-4 animate-spin" />
                  </div>
                  <div className="rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-2.5 text-xs text-slate-400">
                    Retrieving multimodal context &amp; synthesizing grounded answer...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>
          )}
        </div>

        {/* Composer */}
        <div className="border-t border-slate-800/80 bg-[#0b0e14]/90 p-3 sm:px-6 sm:py-4">
          <div className="mx-auto max-w-3xl">
            {queryImage && (
              <div className="mb-2 inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 p-1.5 pr-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={queryImage.dataUrl}
                  alt={queryImage.name}
                  className="h-10 w-10 rounded-lg object-cover"
                />
                <span className="max-w-[180px] truncate text-xs text-slate-200">
                  {queryImage.name}
                </span>
                <button
                  type="button"
                  onClick={() => setQueryImage(null)}
                  className="rounded p-0.5 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div className="flex items-end gap-2 rounded-2xl border border-slate-800 bg-slate-950/90 p-2 focus-within:border-indigo-500/60">
              <input
                ref={queryImageInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleQueryImageSelect(file);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => queryImageInputRef.current?.click()}
                title="Attach query image"
                className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-800 hover:text-cyan-300 cursor-pointer"
              >
                <ImagePlus className="h-4 w-4" />
              </button>

              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder="Ask a question across your docs, PDFs, images, and audio..."
                className="max-h-36 flex-1 resize-none bg-transparent py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />

              <button
                type="button"
                disabled={isQuerying || (!input.trim() && !queryImage)}
                onClick={() => void sendMessage()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-40 cursor-pointer"
              >
                <Send className="h-3.5 w-3.5" />
                Ask
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Right Inspector (Desktop XL) */}
      <div className="hidden w-88 shrink-0 xl:block">
        <EvidenceInspector
          citations={activeCitations}
          activeRank={activeRank}
          onSelectRank={setActiveRank}
        />
      </div>

      {/* Mobile Right Drawer */}
      {showRightDrawer && (
        <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
          <div
            className="flex-1 bg-black/60"
            onClick={() => setShowRightDrawer(false)}
          />
          <div className="w-88 max-w-[88vw] h-full">
            <EvidenceInspector
              citations={activeCitations}
              activeRank={activeRank}
              onSelectRank={setActiveRank}
            />
          </div>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        model={model}
        topK={topK}
        onSave={handleSaveSettings}
      />
    </div>
  );
}
