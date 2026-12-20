import {
  KnowledgeChunk,
  KnowledgeDocument,
  Modality,
  RetrievedCitation,
} from "./types";

const STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "but",
  "in",
  "on",
  "at",
  "to",
  "for",
  "of",
  "with",
  "by",
  "from",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "do",
  "does",
  "did",
  "will",
  "would",
  "could",
  "should",
  "may",
  "might",
  "can",
  "this",
  "that",
  "these",
  "those",
  "it",
  "its",
  "as",
  "what",
  "which",
  "who",
  "how",
  "when",
  "where",
  "why",
]);

export function tokenize(text: string): Record<string, number> {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9_.-]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w));

  const freq: Record<string, number> = {};
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    freq[w] = (freq[w] || 0) + 1;
    if (i < words.length - 1) {
      const bigram = `${w}_${words[i + 1]}`;
      freq[bigram] = (freq[bigram] || 0) + 0.6;
    }
  }
  return freq;
}

export function chunkText(
  text: string,
  chunkSize = 750,
  overlap = 140
): string[] {
  const normalized = text.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  if (normalized.length <= chunkSize) return [normalized];

  const paragraphs = normalized.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    if ((current + "\n\n" + trimmed).length <= chunkSize) {
      current = current ? `${current}\n\n${trimmed}` : trimmed;
    } else {
      if (current) {
        chunks.push(current);
        const tail = current.slice(-overlap);
        current = `${tail}\n\n${trimmed}`;
      } else {
        current = trimmed;
      }

      while (current.length > chunkSize) {
        const slice = current.slice(0, chunkSize);
        const lastBreak = Math.max(
          slice.lastIndexOf(". "),
          slice.lastIndexOf("\n"),
          slice.lastIndexOf(" ")
        );
        const splitAt = lastBreak > chunkSize * 0.5 ? lastBreak + 1 : chunkSize;
        chunks.push(current.slice(0, splitAt).trim());
        current = current.slice(Math.max(0, splitAt - overlap)).trim();
      }
    }
  }

  if (current.trim()) {
    chunks.push(current.trim());
  }

  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

export function computeIdf(chunks: KnowledgeChunk[]): Record<string, number> {
  const docCount = Math.max(chunks.length, 1);
  const df: Record<string, number> = {};
  for (const chunk of chunks) {
    for (const term of Object.keys(chunk.tokens)) {
      df[term] = (df[term] || 0) + 1;
    }
  }
  const idf: Record<string, number> = {};
  for (const [term, count] of Object.entries(df)) {
    idf[term] = Math.log(1 + (docCount - count + 0.5) / (count + 0.5));
  }
  return idf;
}

export function sparseScore(
  queryTokens: Record<string, number>,
  chunkTokens: Record<string, number>,
  idf: Record<string, number>
): number {
  let score = 0;
  let queryNorm = 0;
  let chunkNorm = 0;

  for (const [term, qWeight] of Object.entries(queryTokens)) {
    const w = qWeight * (idf[term] ?? 1);
    queryNorm += w * w;
    if (chunkTokens[term]) {
      const c = chunkTokens[term] * (idf[term] ?? 1);
      score += w * c;
    }
  }

  for (const [term, cWeight] of Object.entries(chunkTokens)) {
    const c = cWeight * (idf[term] ?? 1);
    chunkNorm += c * c;
  }

  const denom = Math.sqrt(queryNorm) * Math.sqrt(chunkNorm);
  return denom === 0 ? 0 : score / denom;
}

export function retrieveChunks(
  query: string,
  chunks: KnowledgeChunk[],
  documents: KnowledgeDocument[],
  options?: {
    topK?: number;
    modalities?: Modality[];
    queryEmbedding?: number[];
  }
): RetrievedCitation[] {
  const topK = options?.topK ?? 5;
  const allowedModalities = options?.modalities;
  const filtered = allowedModalities?.length
    ? chunks.filter((c) => allowedModalities.includes(c.modality))
    : chunks;

  if (!filtered.length) return [];

  const docMap = new Map(documents.map((d) => [d.id, d]));
  const queryTokens = tokenize(query);
  const idf = computeIdf(filtered);
  const queryLower = query.toLowerCase();

  const scored = filtered.map((chunk) => {
    const lexical = sparseScore(queryTokens, chunk.tokens, idf);
    const dense =
      options?.queryEmbedding && chunk.embedding
        ? Math.max(0, cosineSimilarity(options.queryEmbedding, chunk.embedding))
        : 0;

    // Combine dense + sparse when embeddings are available
    let combined =
      options?.queryEmbedding && chunk.embedding
        ? dense * 0.68 + lexical * 0.32
        : lexical;

    // Slight boost if query explicitly mentions the filename or modality
    const nameLower = chunk.documentName.toLowerCase();
    if (
      queryLower.includes(nameLower) ||
      nameLower
        .split(/[._-]+/)
        .some((part) => part.length > 3 && queryLower.includes(part))
    ) {
      combined += 0.14;
    }
    if (
      (chunk.modality === "image" &&
        /\b(image|diagram|chart|screenshot|figure|visual|photo|picture)\b/i.test(
          query
        )) ||
      (chunk.modality === "audio" &&
        /\b(audio|recording|voice|transcript|podcast|meeting)\b/i.test(query))
    ) {
      combined += 0.1;
    }

    const doc = docMap.get(chunk.documentId);
    return {
      chunk,
      doc,
      score: Math.min(1, Math.max(0, combined)),
    };
  });

  scored.sort((a, b) => b.score - a.score);

  // If all scores are 0 (e.g., generic prompt like "summarize everything"), still return top chunks
  return scored.slice(0, topK).map((item, idx) => ({
    rank: idx + 1,
    chunkId: item.chunk.id,
    documentId: item.chunk.documentId,
    documentName: item.chunk.documentName,
    modality: item.chunk.modality,
    location: item.chunk.location,
    score: Number(item.score.toFixed(3)),
    content: item.chunk.content,
    previewDataUrl: item.doc?.previewDataUrl,
  }));
}

/**
 * Lightweight pure-Node PDF text extraction fallback.
 * Extracts literal text strings from uncompressed PDF text operators `(text) Tj` / `TJ`
 * and falls back gracefully when streams are compressed or scanned.
 */
export function extractPdfTextFallback(buffer: Buffer): string {
  const raw = buffer.toString("latin1");
  const matches: string[] = [];
  const tjRegex = /\(([^()\\]{2,200}(?:\\.[^()\\]*)*)\)\s*T[jJ]/g;
  let match: RegExpExecArray | null;
  while ((match = tjRegex.exec(raw)) !== null) {
    const cleaned = match[1]
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, " ")
      .replace(/\\\(/g, "(")
      .replace(/\\\)/g, ")")
      .replace(/\\\\/g, "\\")
      .replace(/[^\x20-\x7E\n]/g, " ")
      .trim();
    if (cleaned.length > 1) {
      matches.push(cleaned);
    }
    if (matches.length > 2500) break;
  }
  const joined = matches.join(" ").replace(/\s+/g, " ").trim();
  return joined;
}

export function synthesizeLocalAnswer(
  query: string,
  citations: RetrievedCitation[],
  hasQueryImage: boolean
): string {
  if (!citations.length) {
    return [
      "I couldn't find any indexed sources matching your current modality filter.",
      "",
      "- Upload a document, PDF, image, or audio file in the **Knowledge Base** sidebar, or enable all modalities.",
      "- Add a **Gemini API Key** in Settings to unlock full multimodal vision, PDF, and audio reasoning.",
    ].join("\n");
  }

  const lines: string[] = [];
  if (hasQueryImage) {
    lines.push(
      "> **Local Hybrid RAG Mode**: Your query image was attached, and the top matching indexed sources were retrieved below. Add a Gemini API key in Settings for live visual comparison."
    );
    lines.push("");
  } else {
    lines.push(
      `Here is what I found in your indexed knowledge base for **"${query}"** *(Local Hybrid RAG Mode)*:`
    );
    lines.push("");
  }

  citations.forEach((c) => {
    const snippet =
      c.content.length > 280 ? `${c.content.slice(0, 280).trim()}...` : c.content;
    const loc = c.location ? ` (${c.location})` : "";
    lines.push(
      `- **${c.documentName}**${loc} [${c.rank}]: ${snippet.replace(/\n+/g, " ")}`
    );
  });

  lines.push("");
  lines.push(
    "Click any citation pill (`[1]`, `[2]`, ...) to inspect the full chunk, relevance score, or media preview in the Evidence Inspector."
  );
  return lines.join("\n");
}
