export type Modality = "text" | "image" | "pdf" | "audio";

export interface KnowledgeChunk {
  id: string;
  documentId: string;
  documentName: string;
  modality: Modality;
  index: number;
  content: string;
  /** Optional page number or timestamp range */
  location?: string;
  /** Sparse TF-IDF / token frequency map for fast local hybrid retrieval */
  tokens: Record<string, number>;
  /** Optional dense embedding vector from Gemini */
  embedding?: number[];
}

export interface KnowledgeDocument {
  id: string;
  name: string;
  modality: Modality;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  summary: string;
  chunkCount: number;
  /** Base64 data URL for images or audio previews */
  previewDataUrl?: string;
  /** Raw base64 payload (without data: prefix) for multimodal LLM calls */
  rawBase64?: string;
}

export interface RetrievedCitation {
  rank: number;
  chunkId: string;
  documentId: string;
  documentName: string;
  modality: Modality;
  location?: string;
  score: number;
  content: string;
  previewDataUrl?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  queryImageDataUrl?: string;
  citations?: RetrievedCitation[];
  mode?: "gemini" | "local";
  model?: string;
  latencyMs?: number;
}

export interface RagStoreState {
  documents: KnowledgeDocument[];
  chunks: KnowledgeChunk[];
}
