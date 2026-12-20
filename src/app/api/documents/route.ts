import { NextRequest, NextResponse } from "next/server";
import { resolveApiKey } from "@/lib/gemini";
import { deleteDocumentById, loadStore, resetStore } from "@/lib/store";

export async function GET(req: NextRequest) {
  const store = await loadStore();
  const apiKey = resolveApiKey(req.headers.get("x-gemini-api-key"));

  const modalityCounts = {
    text: 0,
    image: 0,
    pdf: 0,
    audio: 0,
  };

  const documents = store.documents.map((doc) => {
    modalityCounts[doc.modality] = (modalityCounts[doc.modality] || 0) + 1;
    return {
      id: doc.id,
      name: doc.name,
      modality: doc.modality,
      mimeType: doc.mimeType,
      sizeBytes: doc.sizeBytes,
      createdAt: doc.createdAt,
      summary: doc.summary,
      chunkCount: doc.chunkCount,
      previewDataUrl: doc.previewDataUrl,
    };
  });

  return NextResponse.json({
    documents,
    totalChunks: store.chunks.length,
    modalityCounts,
    geminiConfigured: Boolean(apiKey),
  });
}

export async function DELETE(req: NextRequest) {
  const id = req.nextUrl.searchParams.get("id");
  const seed = req.nextUrl.searchParams.get("seed") === "true";

  if (!id || id === "all") {
    const next = await resetStore(seed);
    return NextResponse.json({
      ok: true,
      count: next.documents.length,
      totalChunks: next.chunks.length,
    });
  }

  const next = await deleteDocumentById(id);
  return NextResponse.json({
    ok: true,
    count: next.documents.length,
    totalChunks: next.chunks.length,
  });
}
