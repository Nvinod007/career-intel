#!/usr/bin/env node
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { loadEnv, readApifyEnv } from "./config/env.js";
import { getProfile, loadSearchProfiles } from "./config/profiles.js";
import type { SearchProfile } from "./config/profiles.js";
import {
  fetchDatasetItems,
  startActorRun,
  waitForRun,
} from "./apify/restClient.js";
import { normalizeLinkedInApifyItem } from "./normalize/linkedinApify.js";
import { buildStandaloneDashboardHtml } from "./report/htmlReport.js";
import { loadResumeText } from "./resume/loadResumeText.js";
import { scoreJobAgainstResume } from "./matcher/heuristic.js";
import { readJobsFile, writeJobs } from "./storage/jobsStore.js";
import { writeRawRunJsonl } from "./storage/rawRun.js";
import type { Job } from "./types/job.js";

function parseArgs(argv: string[]): { cmd: string; flags: Record<string, string | boolean> } {
  const [, , cmd, ...rest] = argv;
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < rest.length; i += 1) {
    const a = rest[i]!;
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = rest[i + 1];
      if (!next || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    }
  }
  return { cmd: cmd ?? "help", flags };
}

function actorInputFromProfile(p: SearchProfile): Record<string, unknown> {
  const count = p.count ?? 50;
  const input: Record<string, unknown> = {
    urls: p.urls,
    count,
    scrapeCompany: p.scrapeCompany ?? false,
  };
  if (p.splitByLocation !== undefined) input.splitByLocation = p.splitByLocation;
  if (p.splitCountry !== undefined) input.splitCountry = p.splitCountry;
  return input;
}

function mergeJobs(existing: Job[], incoming: Job[]): Job[] {
  const map = new Map<string, Job>();
  for (const j of existing) map.set(j.id, j);
  for (const j of incoming) map.set(j.id, j);
  return Array.from(map.values());
}

async function cmdScrape(cwd: string, flags: Record<string, string | boolean>) {
  loadEnv(cwd);
  const configPath = String(flags.config ?? "config/search-profiles.json");
  const profileId =
    typeof flags.profile === "string" ? flags.profile : undefined;
  const dry = Boolean(flags["dry-run"]);

  const file = loadSearchProfiles(configPath, cwd);
  const profile = getProfile(file, profileId);
  const actorId = profile.actorId!;
  const input = actorInputFromProfile(profile);

  if (dry) {
    process.stdout.write(
      `${JSON.stringify({ actorId, input }, null, 2)}\n`,
    );
    return;
  }

  const env = readApifyEnv();
  process.stderr.write(`Starting Apify actor "${actorId}" for profile "${profile.id}"…\n`);
  const started = await startActorRun(env.token, actorId, input, {
    timeoutSecs: Math.floor(env.maxWaitMs / 1000),
  });
  const runId = started.id;
  process.stderr.write(`Run ${runId} started (status=${started.status}). Polling…\n`);

  const finished = await waitForRun(env.token, runId, {
    pollMs: env.pollMs,
    maxWaitMs: env.maxWaitMs,
  });

  if (finished.status !== "SUCCEEDED") {
    throw new Error(
      `Apify run ${runId} ended with status=${finished.status}. ${finished.statusMessage ?? ""}`.trim(),
    );
  }

  const datasetId = finished.defaultDatasetId;
  if (!datasetId) {
    throw new Error(
      `Run ${runId} succeeded but no defaultDatasetId was returned (empty or misconfigured actor output).`,
    );
  }

  const items = await fetchDatasetItems(env.token, datasetId);
  writeRawRunJsonl(cwd, runId, items);

  if (!items.length) {
    process.stderr.write(
      `Warning: dataset ${datasetId} is empty. Common causes: LinkedIn returned no public results for the URL, actor limits, or search filters that exclude everything.\n`,
    );
  }

  const normalized = items.map((raw, itemIndex) =>
    normalizeLinkedInApifyItem(raw, {
      actorId,
      runId,
      datasetId,
      itemIndex,
      profileId: profile.id,
    }),
  );

  const outJson = String(flags.out ?? "data/jobs.json");
  const outJsonl = String(flags.jsonl ?? "data/jobs.jsonl");
  const merge = Boolean(flags.merge);
  const absJson = resolve(cwd, outJson);
  let merged = normalized;
  let profiles: string[] = [profile.id];
  if (merge && existsSync(absJson)) {
    const prev = readJobsFile(absJson);
    merged = mergeJobs(prev.jobs, normalized);
    profiles = uniq([...prev.profiles, profile.id]);
  }

  writeJobs(merged, {
    cwd,
    outJson,
    outJsonl,
    profiles,
  });

  process.stderr.write(
    `Wrote ${merged.length} job(s) to ${outJson} (+ JSONL). Raw items: data/raw/${runId}.jsonl\n`,
  );
}

function uniq(xs: string[]): string[] {
  return Array.from(new Set(xs));
}

function cmdReport(cwd: string, flags: Record<string, string | boolean>) {
  const input = String(flags.in ?? "data/jobs.json");
  const out = String(flags.out ?? "reports/jobs-dashboard.html");
  const absIn = resolve(cwd, input);
  if (!existsSync(absIn)) {
    throw new Error(`Input jobs file not found: ${absIn}`);
  }
  const jobsFile = readJobsFile(absIn);
  const html = buildStandaloneDashboardHtml(jobsFile);
  const absOut = resolve(cwd, out);
  mkdirSync(dirname(absOut), { recursive: true });
  writeFileSync(absOut, html, "utf8");
  process.stderr.write(`Wrote standalone HTML report to ${out}\n`);
}

async function cmdDashboardSync(cwd: string, flags: Record<string, string | boolean>) {
  const input = String(flags.in ?? "data/jobs.json");
  const out = String(flags.out ?? "dashboard/jobs.json");
  const absIn = resolve(cwd, input);
  const absOut = resolve(cwd, out);
  if (!existsSync(absIn)) {
    throw new Error(`Input jobs file not found: ${absIn}`);
  }
  mkdirSync(resolve(cwd, "dashboard"), { recursive: true });
  copyFileSync(absIn, absOut);
  process.stderr.write(`Copied ${input} → ${out}\n`);
}

async function cmdMatch(cwd: string, flags: Record<string, string | boolean>) {
  const input = String(flags.in ?? "data/jobs.json");
  const absIn = resolve(cwd, input);
  if (!existsSync(absIn)) {
    throw new Error(`Input jobs file not found: ${absIn}`);
  }
  const resumeText = loadResumeText(cwd);
  const jobsFile = readJobsFile(absIn);
  for (const job of jobsFile.jobs) {
    const { score, reasons } = scoreJobAgainstResume(resumeText, job);
    job.match = { score, reasons };
  }
  writeJobs(jobsFile.jobs, {
    cwd,
    outJson: input,
    outJsonl: String(flags.jsonl ?? "data/jobs.jsonl"),
    profiles: jobsFile.profiles,
  });
  process.stderr.write(`Updated match scores for ${jobsFile.jobs.length} job(s) in ${input}\n`);
}

function printHelp() {
  process.stdout.write(`career-intel — local-first job search tooling

Usage:
  npm run scrape -- [--config path] [--profile id] [--merge] [--dry-run]
  npm run report -- [--in data/jobs.json] [--out reports/jobs-dashboard.html]
  npm run dashboard:sync
  npm run match -- [--in data/jobs.json]

Environment:
  APIFY_TOKEN (required for scrape)
  APIFY_MAX_WAIT_MS, APIFY_POLL_MS (optional)

`);
}

async function main() {
  const cwd = process.cwd();
  const { cmd, flags } = parseArgs(process.argv);
  try {
    if (cmd === "scrape") await cmdScrape(cwd, flags);
    else if (cmd === "report") cmdReport(cwd, flags);
    else if (cmd === "dashboard-sync") await cmdDashboardSync(cwd, flags);
    else if (cmd === "match") await cmdMatch(cwd, flags);
    else {
      printHelp();
      if (cmd !== "help") process.exitCode = 1;
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    process.stderr.write(`Error: ${msg}\n`);
    process.exitCode = 1;
  }
}

void main();
