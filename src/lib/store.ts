import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";
import { chunkText, extractPdfTextFallback, tokenize } from "./rag";
import { describeMediaWithGemini, embedText } from "./gemini";
import {
  KnowledgeChunk,
  KnowledgeDocument,
  Modality,
  RagStoreState,
} from "./types";

const DATA_DIR = path.join(process.cwd(), ".data");
const STORE_PATH = path.join(DATA_DIR, "rag-store.json");

let memoryStore: RagStoreState | null = null;

function buildSampleArchitectureSvg(): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="840" height="420" viewBox="0 0 840 420">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0f172a"/>
      <stop offset="100%" stop-color="#111827"/>
    </linearGradient>
    <linearGradient id="card" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#1e293b"/>
      <stop offset="100%" stop-color="#0f172a"/>
    </linearGradient>
  </defs>
  <rect width="840" height="420" rx="16" fill="url(#bg)"/>
  <text x="36" y="46" fill="#f8fafc" font-family="system-ui,sans-serif" font-size="20" font-weight="700">Multimodal Hybrid RAG Pipeline</text>
  <text x="36" y="68" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="12">Ingestion -> Hybrid Index (Dense + BM25) -> Grounded VLM Synthesis</text>

  <rect x="36" y="102" width="175" height="230" rx="12" fill="url(#card)" stroke="#38bdf8" stroke-width="1.5"/>
  <text x="54" y="132" fill="#38bdf8" font-family="system-ui,sans-serif" font-size="13" font-weight="700">1. MODALITIES</text>
  <text x="54" y="165" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="13">• Markdown / Text</text>
  <text x="54" y="195" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="13">• PDFs &amp; Tables</text>
  <text x="54" y="225" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="13">• Images &amp; Diagrams</text>
  <text x="54" y="255" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="13">• Audio Transcripts</text>
  <text x="54" y="305" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="11">Chunk: 750 chars / 140 overlap</text>

  <path d="M216 215 L254 215" stroke="#64748b" stroke-width="2" marker-end="url(#arrow)"/>

  <rect x="258" y="102" width="235" height="230" rx="12" fill="url(#card)" stroke="#818cf8" stroke-width="1.5"/>
  <text x="276" y="132" fill="#818cf8" font-family="system-ui,sans-serif" font-size="13" font-weight="700">2. HYBRID RETRIEVER</text>
  <text x="276" y="168" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="13">Dense Cosine (0.68 weight)</text>
  <text x="276" y="194" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="11">gemini-embedding-001 vectors</text>
  <text x="276" y="232" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="13">Sparse TF-IDF (0.32 weight)</text>
  <text x="276" y="258" fill="#94a3b8" font-family="system-ui,sans-serif" font-size="11">Unigram + Bigram + Filename boost</text>
  <text x="276" y="305" fill="#34d399" font-family="system-ui,sans-serif" font-size="11">Top-K Ranked Citations [1..N]</text>

  <path d="M498 215 L536 215" stroke="#64748b" stroke-width="2"/>

  <rect x="540" y="102" width="264" height="230" rx="12" fill="url(#card)" stroke="#34d399" stroke-width="1.5"/>
  <text x="558" y="132" fill="#34d399" font-family="system-ui,sans-serif" font-size="13" font-weight="700">3. MULTIMODAL SYNTHESIS</text>
  <text x="558" y="168" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="13">Gemini 2.5 Flash / Pro</text>
  <text x="558" y="198" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="12">• Inline Image + Audio + PDF parts</text>
  <text x="558" y="224" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="12">• Optional Query Image input</text>
  <text x="558" y="250" fill="#e2e8f0" font-family="system-ui,sans-serif" font-size="12">• Grounded [1] [2] Citations</text>
  <text x="558" y="305" fill="#fbbf24" font-family="system-ui,sans-serif" font-size="11">Fallback: Local Hybrid RAG Mode</text>
</svg>`;
  return Buffer.from(svg, "utf-8").toString("base64");
}

function createSampleStore(): RagStoreState {
  const now = new Date().toISOString();
  const docs: KnowledgeDocument[] = [];
  const chunks: KnowledgeChunk[] = [];

  const addTextSample = (
    id: string,
    name: string,
    mimeType: string,
    text: string
  ) => {
    const parts = chunkText(text);
    docs.push({
      id,
      name,
      modality: "text",
      mimeType,
      sizeBytes: Buffer.byteLength(text, "utf-8"),
      createdAt: now,
      summary: text.slice(0, 160).replace(/\s+/g, " ").trim(),
      chunkCount: parts.length,
    });
    parts.forEach((content, idx) => {
      chunks.push({
        id: `${id}-chunk-${idx}`,
        documentId: id,
        documentName: name,
        modality: "text",
        index: idx,
        location: `Section ${idx + 1}`,
        content,
        tokens: tokenize(content),
      });
    });
  };

  addTextSample(
    "sample-arch-md",
    "multimodal-rag-architecture.md",
    "text/markdown",
    `# Multimodal RAG Assistant Architecture

## Overview
The Multimodal RAG Assistant unifies text documents, PDFs, images, and audio recordings into a single searchable knowledge base. Every ingested asset is normalized into searchable chunks with modality metadata and optional dense embeddings.

## Retrieval Pipeline
1. **Chunking**: Text and extracted PDF/audio transcripts are split into 750-character overlapping windows (140-character overlap) to preserve cross-paragraph context.
2. **Hybrid Scoring**: When a Gemini API key is configured, retrieval combines dense cosine similarity (68% weight via gemini-embedding-001) with sparse BM25/TF-IDF unigram+bigram matching (32% weight) plus filename and modality intent boosts.
3. **Grounded Generation**: Top-K chunks—along with raw inline image, PDF, and audio payloads for cited sources—are passed to Gemini 2.5 Flash or Gemini 2.5 Pro with strict inline citation instructions ([1], [2]).`
  );

  addTextSample(
    "sample-benchmarks-csv",
    "retrieval-benchmarks-q4.csv",
    "text/csv",
    `Pipeline,Modality,Top5_Recall,Median_Latency_ms,Citation_Precision
BM25_Only,Text,0.81,18,0.84
Dense_Embedding,Text+Image,0.89,145,0.91
Hybrid_Dense_Sparse,Text+PDF+Image+Audio,0.95,162,0.96
Local_Hybrid_Fallback,Text+Metadata,0.84,12,0.88

Notes: Hybrid Dense+Sparse achieved 95% Top-5 recall across mixed-modality queries with 96% citation precision and 162ms median retrieval latency.`
  );

  const svgBase64 = buildSampleArchitectureSvg();
  const svgCaption =
    "System diagram (architecture-diagram.svg): Multimodal Hybrid RAG Pipeline showing 3 stages: (1) Modalities — Markdown/Text, PDFs & Tables, Images & Diagrams, Audio Transcripts with 750 char chunks and 140 char overlap; (2) Hybrid Retriever — Dense Cosine (0.68 weight using gemini-embedding-001) + Sparse TF-IDF (0.32 weight using unigram, bigram, and filename boost) producing Top-K Ranked Citations [1..N]; (3) Multimodal Synthesis — Gemini 2.5 Flash / Pro with inline Image, Audio, and PDF parts, optional Query Image input, grounded [1] [2] citations, and Local Hybrid RAG Mode fallback.";

  docs.push({
    id: "sample-diagram-svg",
    name: "architecture-diagram.svg",
    modality: "image",
    mimeType: "image/svg+xml",
    sizeBytes: Buffer.byteLength(svgBase64, "base64"),
    createdAt: now,
    summary: svgCaption.slice(0, 160),
    chunkCount: 1,
    previewDataUrl: `data:image/svg+xml;base64,${svgBase64}`,
  });

  chunks.push({
    id: "sample-diagram-svg-chunk-0",
    documentId: "sample-diagram-svg",
    documentName: "architecture-diagram.svg",
    modality: "image",
    index: 0,
    location: "Visual Diagram",
    content: svgCaption,
    tokens: tokenize(svgCaption),
  });

  return { documents: docs, chunks };
}

export async function loadStore(): Promise<RagStoreState> {
  if (memoryStore) return memoryStore;
  try {
    const raw = await fs.readFile(STORE_PATH, "utf-8");
    const parsed = JSON.parse(raw) as RagStoreState;
    if (Array.isArray(parsed.documents) && Array.isArray(parsed.chunks)) {
      memoryStore = parsed;
      return memoryStore;
    }
  } catch {
    // Store doesn't exist yet; seed with samples
  }

  memoryStore = createSampleStore();
  await saveStore(memoryStore);
  return memoryStore;
}

export async function saveStore(state: RagStoreState): Promise<void> {
  memoryStore = state;
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    await fs.writeFile(STORE_PATH, JSON.stringify(state), "utf-8");
  } catch {
    // Ignore disk write errors in read-only environments; memoryStore remains active
  }
}

export async function resetStore(seedSamples = true): Promise<RagStoreState> {
  const next = seedSamples ? createSampleStore() : { documents: [], chunks: [] };
  await saveStore(next);
  return next;
}

export async function deleteDocumentById(id: string): Promise<RagStoreState> {
  const store = await loadStore();
  const next: RagStoreState = {
    documents: store.documents.filter((d) => d.id !== id),
    chunks: store.chunks.filter((c) => c.documentId !== id),
  };
  await saveStore(next);
  return next;
}

export function inferModality(filename: string, mimeType: string): Modality {
  const lower = filename.toLowerCase();
  if (mimeType.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/.test(lower)) {
    return "image";
  }
  if (mimeType === "application/pdf" || lower.endsWith(".pdf")) {
    return "pdf";
  }
  if (mimeType.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|aac|flac)$/.test(lower)) {
    return "audio";
  }
  return "text";
}

export async function ingestAsset(params: {
  name: string;
  mimeType: string;
  buffer: Buffer;
  manualNotes?: string;
  apiKeyOverride?: string | null;
}): Promise<{ document: KnowledgeDocument; chunksAdded: number }> {
  const store = await loadStore();
  const id = `doc-${crypto.randomUUID().slice(0, 8)}`;
  const modality = inferModality(params.name, params.mimeType);
  const createdAt = new Date().toISOString();

  let extractedText = params.manualNotes?.trim() || "";
  let previewDataUrl: string | undefined;
  let rawBase64: string | undefined;

  if (modality === "text") {
    const fileText = params.buffer.toString("utf-8").trim();
    extractedText = extractedText ? `${extractedText}\n\n${fileText}` : fileText;
  } else if (modality === "image") {
    rawBase64 = params.buffer.toString("base64");
    previewDataUrl = `data:${params.mimeType};base64,${rawBase64}`;
    // Note: SVG cannot be sent as raster inlineData to Gemini Vision, only raster images
    const isRaster = /^image\/(png|jpeg|jpg|webp|gif)$/i.test(params.mimeType);
    const aiCaption = isRaster
      ? await describeMediaWithGemini(
          rawBase64,
          params.mimeType,
          params.name,
          "image",
          params.apiKeyOverride
        )
      : undefined;
    extractedText = [
      `Image file: ${params.name} (${params.mimeType})`,
      aiCaption,
      params.manualNotes?.trim(),
    ]
      .filter(Boolean)
      .join("\n\n");
  } else if (modality === "pdf") {
    rawBase64 = params.buffer.toString("base64");
    const aiPdf = await describeMediaWithGemini(
      rawBase64,
      "application/pdf",
      params.name,
      "pdf",
      params.apiKeyOverride
    );
    const fallbackText = extractPdfTextFallback(params.buffer);
    extractedText = [
      aiPdf || fallbackText || `PDF Document: ${params.name} (${Math.round(params.buffer.length / 1024)} KB).`,
      params.manualNotes?.trim(),
    ]
      .filter(Boolean)
      .join("\n\n");
  } else if (modality === "audio") {
    rawBase64 = params.buffer.toString("base64");
    previewDataUrl = `data:${params.mimeType};base64,${rawBase64}`;
    const aiTranscript = await describeMediaWithGemini(
      rawBase64,
      params.mimeType,
      params.name,
      "audio",
      params.apiKeyOverride
    );
    extractedText = [
      `Audio file: ${params.name} (${params.mimeType})`,
      aiTranscript || "Audio uploaded. Add a Gemini API key or notes for full speech transcription.",
      params.manualNotes?.trim(),
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  const textChunks = chunkText(extractedText || params.name);
  const newChunks: KnowledgeChunk[] = [];

  for (let i = 0; i < textChunks.length; i++) {
    const content = textChunks[i];
    // Embed up to first 12 chunks per file to keep ingestion snappy
    const embedding =
      i < 12 ? await embedText(content, params.apiKeyOverride) : undefined;
    newChunks.push({
      id: `${id}-chunk-${i}`,
      documentId: id,
      documentName: params.name,
      modality,
      index: i,
      location:
        modality === "image"
          ? "Visual Content"
          : modality === "audio"
          ? "Audio Transcript"
          : `Chunk ${i + 1} of ${textChunks.length}`,
      content,
      tokens: tokenize(content),
      embedding,
    });
  }

  const newDoc: KnowledgeDocument = {
    id,
    name: params.name,
    modality,
    mimeType: params.mimeType,
    sizeBytes: params.buffer.length,
    createdAt,
    summary: (extractedText || params.name)
      .slice(0, 180)
      .replace(/\s+/g, " ")
      .trim(),
    chunkCount: newChunks.length,
    previewDataUrl,
    // Keep rawBase64 for files <= 4MB so JSON store stays lean
    rawBase64: params.buffer.length <= 4 * 1024 * 1024 ? rawBase64 : undefined,
  };

  store.documents.unshift(newDoc);
  store.chunks.push(...newChunks);
  await saveStore(store);

  return { document: newDoc, chunksAdded: newChunks.length };
}
