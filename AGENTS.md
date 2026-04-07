# convert-to-md — Development Guidelines

All AI coding agents (Claude Code, Copilot, Cursor, Windsurf, etc.) must follow these guidelines.

---

## Project Overview

**convert-to-md** is a Node.js/TypeScript MCP server that converts Microsoft Word documents (`.doc`, `.docx`) to Markdown (`.md`).

### Key Project Facts
- **Language**: TypeScript (Node.js)
- **Purpose**: MCP server tool — converts Word documents to Markdown
- **Architecture**: Stdio MCP server (JSON-RPC over stdin/stdout)
- **Entry point**: `src/index.ts` → compiled to `dist/index.js`
- **Conversion pipeline**: `.docx` → mammoth (HTML) → turndown (Markdown) | `.doc` → pandoc | `.pdf` → pdf2md (Markdown)

### File Structure

```
src/
├── index.ts                    # MCP server, tool registration, request handling
├── converter.ts                # Conversion logic (mammoth + turndown + pandoc fallback)
└── turndown-plugin-gfm.d.ts   # Type declaration for turndown-plugin-gfm
dist/                           # Compiled output (not committed)
mcp-config.json                 # MCP client config snippet
```

---

## Quick Reference

```bash
npm run build    # Compile TypeScript → dist/
npm run dev      # Run directly via tsx (no build step)
npm start        # Run compiled dist/index.js
```

**After changes:** Always run `npm run build` before testing via MCP client.

**Register with Claude Code:**
```bash
claude mcp add convert-to-md node "C:/Users/kalan/source/kae36/convert-to-md/dist/index.js"
```

---

## MCP Tool: `convert_to_markdown`

| Parameter | Type | Required | Description |
|---|---|---|---|
| `input_path` | string | yes | Path to `.doc` or `.docx` file |
| `output_path` | string | no | Output `.md` path (defaults to same dir as input) |
| `return_content` | boolean | no | Return Markdown in response (default: `true`) |

### Conversion behaviour
- **`.docx`**: Converted via `mammoth` (pure JS, no external tools). HTML intermediate → Markdown via `turndown` with GFM plugin (tables, strikethrough, task lists).
- **`.doc`**: Delegates to `pandoc`. If pandoc is not installed, returns a clear error with install instructions and a suggestion to save as `.docx` first.
- **`.pdf`**: Converted via `@opendocsg/pdf2md` (wraps `unpdf`/`pdfjs-dist`, pure JS, no external tools). Text-based only — scanned/image-only PDFs return an error (no OCR). Tables, multi-column layouts, and images are not faithfully preserved.
- **Output file**: Written to disk alongside the input unless `output_path` is specified.
- **Warnings**: mammoth emits warnings for unsupported Word features (e.g. text boxes, shapes); these are included in the response. PDF conversion does not emit warnings.

---

## Dependencies

| Package | Purpose |
|---|---|
| `@modelcontextprotocol/sdk` | MCP server framework |
| `mammoth` | `.docx` → HTML conversion |
| `turndown` | HTML → Markdown conversion |
| `turndown-plugin-gfm` | GFM extensions (tables, strikethrough) |
| `@opendocsg/pdf2md` | `.pdf` → Markdown conversion (wraps `unpdf`/`pdfjs-dist`) |

---

## Making Changes

### Adding a new input format
1. Add the file extension check in `src/converter.ts` `convertToMarkdown()`.
2. Implement a conversion function in the same file.
3. Update the tool description in `src/index.ts` to mention the new format.
4. Rebuild: `npm run build`.

### Changing Markdown output style
- Turndown options are set in `buildTurndownService()` in `src/converter.ts`.
- GFM plugin options (tables, strikethrough) are applied via `td.use(gfm)`.

### Adding a new MCP tool
1. Add the tool definition to the `ListToolsRequestSchema` handler in `src/index.ts`.
2. Add a handler branch in the `CallToolRequestSchema` handler.
3. Implement supporting logic in a new or existing file under `src/`.
4. Rebuild.

---

## Windows Notes

- The compiled `dist/index.js` is held open by any active MCP client session. **Rebuild (`npm run build`) only works when no MCP client is connected**, or restart the client after building.
- File paths in tool arguments may use either `/` or `\`; Node's `path.resolve()` normalises both.
