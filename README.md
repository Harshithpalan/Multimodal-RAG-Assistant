# Multimodal RAG Assistant

A full-stack **Multimodal Retrieval-Augmented Generation (RAG)** web application built with **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, and the **Google Gen AI SDK (`@google/genai`)**.

## Features

- **Unified Multimodal Knowledge Base**: Upload and index Markdown/text/CSV/JSON documents, PDFs, images (`PNG`, `JPG`, `WebP`, `SVG`), and audio files (`MP3`, `WAV`, `M4A`, `OGG`), or paste quick notes.
- **Hybrid Retrieval Engine**: Combines dense vector similarity (`gemini-embedding-001` when a Gemini API key is configured) with sparse BM25/TF-IDF unigram + bigram matching and filename/modality boosts.
- **Multimodal Querying**: Ask questions in natural language and optionally attach a **query image** to reason across your uploaded knowledge base.
- **Interactive Evidence Inspector**: Every assistant response includes clickable `[1]`, `[2]` citation pills that highlight the retrieved chunk, relevance score, and inline image/audio previews.
- **Zero-Key Local Fallback**: Works out-of-the-box in **Local Hybrid RAG Mode** with pre-loaded sample assets (architecture guide, Q4 benchmark CSV, and SVG pipeline diagram), and upgrades seamlessly to **Gemini 2.5 Flash / Pro** when you add a Gemini API key via `.env.local` or the in-app Settings modal.

## Quick Start

```bash
npm install
cp .env.example .env.local   # Optional: add GEMINI_API_KEY
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## Project Structure

- `src/app/page.tsx` — 3-column Multimodal RAG Studio UI
- `src/app/api/documents/route.ts` — List, delete, or reset indexed assets
- `src/app/api/ingest/route.ts` — Multipart file & JSON note ingestion
- `src/app/api/chat/route.ts` — Hybrid retrieval & multimodal grounded generation
- `src/lib/rag.ts` — Chunking, tokenization, TF-IDF/cosine scoring, PDF fallback extractor
- `src/lib/gemini.ts` — `@google/genai` embeddings, media description, and multimodal synthesis
- `src/lib/store.ts` — Persistent JSON store (`.data/rag-store.json`) with sample knowledge pack

## Verification

```bash
npm run lint
npm run build
```
