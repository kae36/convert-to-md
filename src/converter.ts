import { readFile } from "fs/promises";
import { extname } from "path";
import { createRequire } from "module";
import mammoth from "mammoth";
import TurndownService from "turndown";
import { gfm } from "turndown-plugin-gfm";
import { exec } from "child_process";
import { promisify } from "util";

// @opendocsg/pdf2md is CommonJS; load via createRequire in an ESM project
const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const pdf2md = require("@opendocsg/pdf2md") as (
  buffer: ArrayBuffer,
  callbacks?: Record<string, unknown>
) => Promise<string>;

const execAsync = promisify(exec);

export interface ConversionResult {
  markdown: string;
  warnings: string[];
}

function buildTurndownService(): TurndownService {
  const td = new TurndownService({
    headingStyle: "atx",
    codeBlockStyle: "fenced",
    bulletListMarker: "-",
    hr: "---",
  });
  td.use(gfm);
  return td;
}

async function convertDocx(filePath: string): Promise<ConversionResult> {
  const buffer = await readFile(filePath);
  const result = await mammoth.convertToHtml({ buffer });

  const td = buildTurndownService();
  const markdown = td.turndown(result.value);

  const warnings = result.messages
    .filter((m) => m.type === "warning")
    .map((m) => m.message);

  return { markdown, warnings };
}

async function convertDocViaPandoc(
  filePath: string
): Promise<ConversionResult> {
  try {
    const { stdout, stderr } = await execAsync(
      `pandoc -f doc -t markdown_github "${filePath}"`
    );
    const warnings = stderr
      ? stderr
          .split("\n")
          .filter((l) => l.trim())
      : [];
    return { markdown: stdout, warnings };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("not found") || msg.includes("No such file")) {
      throw new Error(
        ".doc format requires pandoc to be installed. " +
          "Install from https://pandoc.org/installing.html then try again. " +
          "Alternatively, open the file in Word and Save As .docx."
      );
    }
    throw new Error(`pandoc conversion failed: ${msg}`);
  }
}

async function convertPdf(filePath: string): Promise<ConversionResult> {
  const buffer = await readFile(filePath);
  const arrayBuffer = buffer.buffer.slice(
    buffer.byteOffset,
    buffer.byteOffset + buffer.byteLength
  ) as ArrayBuffer;

  let markdown: string;
  try {
    markdown = await pdf2md(arrayBuffer);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!markdown! && msg.toLowerCase().includes("no text")) {
      throw new Error(
        "PDF appears to be scanned or image-only. OCR is not supported. " +
          "Convert the PDF to a searchable PDF first, or export the source document as .docx."
      );
    }
    throw new Error(`PDF conversion failed: ${msg}`);
  }

  if (!markdown || !markdown.trim()) {
    throw new Error(
      "PDF produced no text. It may be scanned or image-only. OCR is not supported. " +
        "Convert the PDF to a searchable PDF first, or export the source document as .docx."
    );
  }

  return { markdown, warnings: [] };
}

export async function convertToMarkdown(
  filePath: string
): Promise<ConversionResult> {
  const ext = extname(filePath).toLowerCase();

  if (ext === ".docx") {
    return convertDocx(filePath);
  }

  if (ext === ".doc") {
    return convertDocViaPandoc(filePath);
  }

  if (ext === ".pdf") {
    return convertPdf(filePath);
  }

  throw new Error(
    `Unsupported file type: "${ext}". Only .doc, .docx, and .pdf are supported.`
  );
}
