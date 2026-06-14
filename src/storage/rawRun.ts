import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

export function writeRawRunJsonl(
  cwd: string,
  runId: string,
  items: unknown[],
): string {
  const dir = resolve(cwd, "data", "raw");
  mkdirSync(dir, { recursive: true });
  const file = resolve(dir, `${runId}.jsonl`);
  const body = items.map((x) => JSON.stringify(x)).join("\n");
  writeFileSync(file, body ? `${body}\n` : "", "utf8");
  return file;
}
