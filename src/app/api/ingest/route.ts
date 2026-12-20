import { NextRequest, NextResponse } from "next/server";
import { ingestAsset } from "@/lib/store";

export async function POST(req: NextRequest) {
  const apiKeyOverride = req.headers.get("x-gemini-api-key");
  const contentType = req.headers.get("content-type") || "";

  try {
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const files = formData.getAll("files") as File[];
      const singleFile = formData.get("file") as File | null;
      const notes = (formData.get("notes") as string | null) || undefined;

      const allFiles = [...files, ...(singleFile ? [singleFile] : [])].filter(
        (f) => f && typeof f.arrayBuffer === "function"
      );

      if (!allFiles.length) {
        return NextResponse.json(
          { error: "No files were uploaded." },
          { status: 400 }
        );
      }

      const results = [];
      for (const file of allFiles) {
        const arrayBuf = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuf);
        const res = await ingestAsset({
          name: file.name || "untitled",
          mimeType: file.type || "application/octet-stream",
          buffer,
          manualNotes: notes,
          apiKeyOverride,
        });
        results.push({
          id: res.document.id,
          name: res.document.name,
          modality: res.document.modality,
          chunksAdded: res.chunksAdded,
        });
      }

      return NextResponse.json({ ok: true, ingested: results });
    }

    const body = (await req.json()) as {
      title?: string;
      content?: string;
      mimeType?: string;
    };

    if (!body.content?.trim()) {
      return NextResponse.json(
        { error: "Note content is required." },
        { status: 400 }
      );
    }

    const filename = (body.title?.trim() || "note.md").replace(/[^\w.-]+/g, "_");
    const buffer = Buffer.from(body.content.trim(), "utf-8");
    const res = await ingestAsset({
      name: filename.includes(".") ? filename : `${filename}.md`,
      mimeType: body.mimeType || "text/markdown",
      buffer,
      apiKeyOverride,
    });

    return NextResponse.json({
      ok: true,
      ingested: [
        {
          id: res.document.id,
          name: res.document.name,
          modality: res.document.modality,
          chunksAdded: res.chunksAdded,
        },
      ],
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Ingestion failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
