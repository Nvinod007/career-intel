import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { execFileSync } from "node:child_process";

const TEXT_NAMES = ["resume.txt", "RESUME.txt"];
const PDF_NAMES = ["resume.pdf", "RESUME.pdf"];

function tryPdftotext(pdfPath: string): string | null {
  try {
    const buf = execFileSync("pdftotext", ["-layout", pdfPath, "-"], {
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 10 * 1024 * 1024,
    });
    const text = buf.toString("utf8").trim();
    return text.length ? text : null;
  } catch {
    return null;
  }
}

/**
 * Loads resume text from the repo root, preferring `resume.txt` over `resume.pdf`.
 * PDF extraction uses the `pdftotext` binary (Poppler) when available — no npm PDF parser.
 */
export function loadResumeText(cwd: string): string {
  for (const name of TEXT_NAMES) {
    const p = resolve(cwd, name);
    if (existsSync(p)) {
      return readFileSync(p, "utf8");
    }
  }
  for (const name of PDF_NAMES) {
    const p = resolve(cwd, name);
    if (existsSync(p)) {
      const extracted = tryPdftotext(p);
      if (extracted) return extracted;
      throw new Error(
        `Found ${name} but could not extract text. Install Poppler (macOS: brew install poppler) so \`pdftotext\` is on your PATH, or add resume.txt instead.`,
      );
    }
  }
  throw new Error(
    "No resume.txt or resume.pdf found in project root. Add one of those files (text is recommended for deterministic, dependency-free parsing).",
  );
}
