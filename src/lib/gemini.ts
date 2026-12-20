import { GoogleGenAI, Part } from "@google/genai";
import { ChatMessage, KnowledgeDocument, Modality, RetrievedCitation } from "./types";

export function resolveApiKey(override?: string | null): string | undefined {
  const trimmed = override?.trim();
  if (trimmed) return trimmed;
  const envKey = process.env.GEMINI_API_KEY?.trim();
  return envKey || undefined;
}

function createClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({ apiKey });
}

export async function embedText(
  text: string,
  apiKeyOverride?: string | null
): Promise<number[] | undefined> {
  const apiKey = resolveApiKey(apiKeyOverride);
  if (!apiKey || !text.trim()) return undefined;

  try {
    const ai = createClient(apiKey);
    const res = await ai.models.embedContent({
      model: "gemini-embedding-001",
      contents: text.slice(0, 8000),
    });
    const values = res.embeddings?.[0]?.values;
    return Array.isArray(values) && values.length > 0 ? values : undefined;
  } catch {
    return undefined;
  }
}

export async function describeMediaWithGemini(
  base64: string,
  mimeType: string,
  filename: string,
  modality: Modality,
  apiKeyOverride?: string | null
): Promise<string | undefined> {
  const apiKey = resolveApiKey(apiKeyOverride);
  if (!apiKey) return undefined;

  const promptByModality: Record<Modality, string> = {
    image:
      `Analyze this image (${filename}) for a multimodal RAG index. Extract all visible text (OCR), labels, numbers, chart axes, diagram relationships, and describe the visual content clearly and concisely.`,
    pdf:
      `Extract the key text, headings, tables, figures, and technical details from this PDF (${filename}) so it can be accurately indexed and cited in a RAG system.`,
    audio:
      `Transcribe and summarize this audio file (${filename}), noting key topics, speakers/roles if clear, decisions, and specific facts or timestamps.`,
    text: `Summarize the key facts in ${filename}.`,
  };

  try {
    const ai = createClient(apiKey);
    const res = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            { inlineData: { data: base64, mimeType } },
            { text: promptByModality[modality] },
          ],
        },
      ],
    });
    return res.text?.trim() || undefined;
  } catch {
    return undefined;
  }
}

export async function generateMultimodalAnswer(params: {
  query: string;
  citations: RetrievedCitation[];
  documents: KnowledgeDocument[];
  queryImageBase64?: string;
  queryImageMime?: string;
  history?: Pick<ChatMessage, "role" | "content">[];
  model?: string;
  apiKeyOverride?: string | null;
}): Promise<string> {
  const apiKey = resolveApiKey(params.apiKeyOverride);
  if (!apiKey) {
    throw new Error("Missing Gemini API key");
  }

  const ai = createClient(apiKey);
  const docMap = new Map(params.documents.map((d) => [d.id, d]));
  const parts: Part[] = [];

  const contextBlock = params.citations
    .map((c) => {
      const loc = c.location ? ` | ${c.location}` : "";
      return `[${c.rank}] (${c.modality.toUpperCase()} — ${c.documentName}${loc}, relevance ${(c.score * 100).toFixed(0)}%)\n${c.content}`;
    })
    .join("\n\n---\n\n");

  const systemInstruction = [
    "You are a precise Multimodal RAG Assistant.",
    "Answer the user's question using the retrieved multimodal context (documents, images, PDFs, audio) and any attached query image.",
    "Always cite supporting sources inline using bracketed numbers like [1], [2] matching the provided context indices.",
    "If the context does not contain enough information to answer part of the question, state that clearly instead of guessing.",
    "Use clean Markdown formatting with concise structure.",
  ].join(" ");

  const historyText = (params.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n");

  parts.push({
    text: [
      historyText ? `Recent conversation:\n${historyText}\n` : "",
      `Retrieved Knowledge Base Context:\n${contextBlock || "(No matching sources found.)"}`,
      `\nUser Question: ${params.query}`,
    ]
      .filter(Boolean)
      .join("\n"),
  });

  // Attach unique cited multimodal binaries (images/audio/pdf) up to 3 items so Gemini can inspect them directly
  const attachedDocs = new Set<string>();
  for (const c of params.citations) {
    if (attachedDocs.size >= 3) break;
    if (attachedDocs.has(c.documentId)) continue;
    const doc = docMap.get(c.documentId);
    if (
      doc?.rawBase64 &&
      (doc.modality === "image" || doc.modality === "audio" || doc.modality === "pdf")
    ) {
      attachedDocs.add(c.documentId);
      parts.push({
        text: `Attached source [${c.rank}] (${doc.name}, ${doc.modality}):`,
      });
      parts.push({
        inlineData: {
          data: doc.rawBase64,
          mimeType: doc.mimeType,
        },
      });
    }
  }

  if (params.queryImageBase64 && params.queryImageMime) {
    parts.push({ text: "User's attached query image:" });
    parts.push({
      inlineData: {
        data: params.queryImageBase64,
        mimeType: params.queryImageMime,
      },
    });
  }

  const response = await ai.models.generateContent({
    model: params.model || "gemini-2.5-flash",
    config: {
      systemInstruction,
      temperature: 0.2,
    },
    contents: [{ role: "user", parts }],
  });

  return response.text?.trim() || "No response generated.";
}
