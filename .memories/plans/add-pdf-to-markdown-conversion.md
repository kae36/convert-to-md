---
id: add-pdf-to-markdown-conversion
title: Add PDF-to-Markdown conversion
status: completed
created: 2026-04-05T23:59:19.453Z
updated: 2026-04-06T00:06:26.300Z
tags:
  - feature
  - pdf
---

## Goals

Add `.pdf` support to the `convert-to-md` MCP server so users can call `convert_to_markdown` with a PDF path the same way they do with `.docx`.

## Approach

Use `@opendocsg/pdf2md` as the primary converter — it wraps `unpdf` (pdfjs-dist) and emits Markdown directly. Fall back to pandoc if installed, same pattern as the existing `.doc` path.

### Why `@opendocsg/pdf2md`
- Pure JS/TS, no native binaries required
- Wraps `unpdf` which uses `pdfjs-dist` — same engine the browser uses
- Emits Markdown directly (no HTML intermediate step needed)
- Handles basic heading detection via font-size heuristics

### Known PDF limitations (document in tool description)
- No guaranteed heading/list semantics — PDFs are positional, not structural
- Multi-column layouts often interleave incorrectly
- Tables render as spaced text (not Markdown tables)
- Images/figures are dropped entirely
- Scanned/image-only PDFs produce empty output (no OCR)

## Tasks

- [x] Install `@opendocsg/pdf2md` and verify it works with a test PDF
- [x] Add `convertPdf()` function to `src/converter.ts`
- [x] Add `.pdf` branch to `convertToMarkdown()` in `src/converter.ts`
- [x] Update tool description in `src/index.ts` to mention PDF support and its limitations
- [x] Update `AGENTS.md` — add pdf to the conversion behaviour table
- [x] `npm run build` and smoke-test via JSON-RPC call
- [x] Test with Ann.docx saved-as-pdf (known document)

## Constraints

- Do not break existing `.docx` / `.doc` paths
- Keep the same `ConversionResult` interface — no new return fields
- Warnings array should surface any `@opendocsg/pdf2md` messages
- If the library throws on a scanned PDF, catch and return a clear error message explaining OCR is not supported

