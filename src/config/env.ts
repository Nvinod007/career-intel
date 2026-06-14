import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function loadDotEnvFile(path: string): void {
  let content: string;
  try {
    content = readFileSync(path, "utf8");
  } catch {
    return;
  }
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

/** Loads `.env` from cwd when present (does not override existing env vars). */
export function loadEnv(cwd = process.cwd()): void {
  loadDotEnvFile(resolve(cwd, ".env"));
}

export interface ApifyEnv {
  token: string;
  maxWaitMs: number;
  pollMs: number;
}

export function readApifyEnv(): ApifyEnv {
  const token = process.env.APIFY_TOKEN?.trim();
  if (!token) {
    throw new Error(
      "Missing APIFY_TOKEN. Copy .env.example to .env and set your token.",
    );
  }
  const maxWaitMs = Number(process.env.APIFY_MAX_WAIT_MS ?? 1_800_000);
  const pollMs = Number(process.env.APIFY_POLL_MS ?? 5_000);
  if (!Number.isFinite(maxWaitMs) || maxWaitMs < 5_000) {
    throw new Error("APIFY_MAX_WAIT_MS must be a number >= 5000");
  }
  if (!Number.isFinite(pollMs) || pollMs < 1_000) {
    throw new Error("APIFY_POLL_MS must be a number >= 1000");
  }
  return { token, maxWaitMs, pollMs };
}
