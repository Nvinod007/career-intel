import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { Job, JobsFile } from "../types/job.js";

export const DEFAULT_JOBS_JSON = "data/jobs.json";
export const DEFAULT_JOBS_JSONL = "data/jobs.jsonl";

export function writeJobs(
  jobs: Job[],
  opts: {
    cwd: string;
    outJson?: string;
    outJsonl?: string;
    profiles: string[];
  },
): void {
  const jsonPath = resolve(opts.cwd, opts.outJson ?? DEFAULT_JOBS_JSON);
  const jsonlPath = resolve(opts.cwd, opts.outJsonl ?? DEFAULT_JOBS_JSONL);
  mkdirSync(dirname(jsonPath), { recursive: true });
  mkdirSync(dirname(jsonlPath), { recursive: true });

  const payload: JobsFile = {
    generatedAt: new Date().toISOString(),
    profiles: opts.profiles,
    jobs,
  };
  writeFileSync(jsonPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");

  const lines = jobs.map((j) => JSON.stringify(j));
  writeFileSync(jsonlPath, `${lines.join("\n")}\n`, "utf8");
}

export function readJobsFile(path: string): JobsFile {
  const raw = readFileSync(path, "utf8");
  return JSON.parse(raw) as JobsFile;
}
