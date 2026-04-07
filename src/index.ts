import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { writeFile, access } from "fs/promises";
import { resolve, dirname, basename, extname, join } from "path";
import { convertToMarkdown } from "./converter.js";

const server = new Server(
  { name: "convert-to-md", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "convert_to_markdown",
      description:
        "Convert a Word document (.doc or .docx) or PDF (.pdf) to a Markdown file (.md). " +
        "Returns the converted Markdown text and optionally writes it to disk. " +
        "PDF note: conversion is text-based (no OCR). Scanned/image-only PDFs produce an error. " +
        "Tables, multi-column layouts, and images are not preserved faithfully in PDF output.",
      inputSchema: {
        type: "object",
        properties: {
          input_path: {
            type: "string",
            description: "Absolute or relative path to the .doc, .docx, or .pdf file.",
          },
          output_path: {
            type: "string",
            description:
              "Optional path for the output .md file. " +
              "If omitted, the file is saved next to the input with the same name and a .md extension.",
          },
          return_content: {
            type: "boolean",
            description:
              "If true (default), return the Markdown text in the response. " +
              "Set to false to skip returning content when the file is large.",
            default: true,
          },
        },
        required: ["input_path"],
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  if (request.params.name !== "convert_to_markdown") {
    return {
      content: [{ type: "text", text: `Unknown tool: ${request.params.name}` }],
      isError: true,
    };
  }

  const args = request.params.arguments as {
    input_path: string;
    output_path?: string;
    return_content?: boolean;
  };

  const returnContent = args.return_content !== false;

  try {
    const inputPath = resolve(args.input_path);

    // Verify input exists
    await access(inputPath);

    const result = await convertToMarkdown(inputPath);

    // Determine output path
    const ext = extname(inputPath);
    const outputPath = args.output_path
      ? resolve(args.output_path)
      : join(dirname(inputPath), basename(inputPath, ext) + ".md");

    await writeFile(outputPath, result.markdown, "utf-8");

    const lines: string[] = [
      `Converted successfully → ${outputPath}`,
      `Characters: ${result.markdown.length.toLocaleString()}`,
      `Lines: ${result.markdown.split("\n").length.toLocaleString()}`,
    ];

    if (result.warnings.length > 0) {
      lines.push("", `Warnings (${result.warnings.length}):`);
      result.warnings.forEach((w) => lines.push(`  • ${w}`));
    }

    if (returnContent) {
      lines.push("", "---", "", result.markdown);
    }

    return {
      content: [{ type: "text", text: lines.join("\n") }],
      isError: false,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: "text", text: `Error: ${message}` }],
      isError: true,
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // MCP stdio servers must not write to stdout; errors go to stderr
  process.stderr.write("convert-to-md MCP server running\n");
}

main().catch((err) => {
  process.stderr.write(`Fatal: ${err}\n`);
  process.exit(1);
});
