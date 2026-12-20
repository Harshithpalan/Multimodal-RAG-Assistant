import { NextRequest, NextResponse } from "next/server";
import {
  embedText,
  generateMultimodalAnswer,
  resolveApiKey,
} from "@/lib/gemini";
import { retrieveChunks, synthesizeLocalAnswer } from "@/lib/rag";
import { loadStore } from "@/lib/store";
import { ChatMessage, Modality } from "@/lib/types";

export async function POST(req: NextRequest) {
  const start = Date.now();
  try {
    const body = (await req.json()) as {
      query?: string;
      topK?: number;
      modalities?: Modality[];
      queryImageBase64?: string;
      queryImageMime?: string;
      history?: Pick<ChatMessage, "role" | "content">[];
      model?: string;
    };

    const query = body.query?.trim() || "";
    const hasQueryImage = Boolean(body.queryImageBase64 && body.queryImageMime);

    if (!query && !hasQueryImage) {
      return NextResponse.json(
        { error: "Please provide a question or attach an image." },
        { status: 400 }
      );
    }

    const effectiveQuery =
      query || "Analyze the attached image against the indexed knowledge base.";
    const apiKeyOverride = req.headers.get("x-gemini-api-key");
    const apiKey = resolveApiKey(apiKeyOverride);

    const store = await loadStore();
    const queryEmbedding = apiKey
      ? await embedText(effectiveQuery, apiKey)
      : undefined;

    const citations = retrieveChunks(
      effectiveQuery,
      store.chunks,
      store.documents,
      {
        topK: Math.min(Math.max(body.topK ?? 5, 1), 10),
        modalities: body.modalities,
        queryEmbedding,
      }
    );

    let answer: string;
    let mode: "gemini" | "local" = "local";
    const selectedModel = body.model || "gemini-2.5-flash";

    if (apiKey) {
      try {
        answer = await generateMultimodalAnswer({
          query: effectiveQuery,
          citations,
          documents: store.documents,
          queryImageBase64: body.queryImageBase64,
          queryImageMime: body.queryImageMime,
          history: body.history,
          model: selectedModel,
          apiKeyOverride: apiKey,
        });
        mode = "gemini";
      } catch (err) {
        const reason = err instanceof Error ? err.message : "Gemini error";
        answer =
          `> **Note**: Gemini API call failed (${reason}). Falling back to **Local Hybrid RAG Mode**.\n\n` +
          synthesizeLocalAnswer(effectiveQuery, citations, hasQueryImage);
      }
    } else {
      answer = synthesizeLocalAnswer(effectiveQuery, citations, hasQueryImage);
    }

    return NextResponse.json({
      answer,
      citations,
      mode,
      model: mode === "gemini" ? selectedModel : "local-hybrid-rag",
      latencyMs: Date.now() - start,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Chat request failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
