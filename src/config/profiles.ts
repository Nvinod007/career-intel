import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export interface SearchProfile {
  id: string;
  /** Apify actor id, e.g. `curious_coder/linkedin-jobs-scraper` */
  actorId?: string;
  urls: string[];
  /** Max jobs to collect for this profile (actor-specific). */
  count?: number;
  scrapeCompany?: boolean;
  splitByLocation?: boolean;
  splitCountry?: string;
}

export interface SearchProfilesFile {
  profiles: SearchProfile[];
}

const DEFAULT_ACTOR = "curious_coder/linkedin-jobs-scraper";

export function loadSearchProfiles(
  configPath: string,
  cwd = process.cwd(),
): SearchProfilesFile {
  const abs = resolve(cwd, configPath);
  const raw = readFileSync(abs, "utf8");
  const parsed = JSON.parse(raw) as SearchProfilesFile;
  if (!parsed?.profiles || !Array.isArray(parsed.profiles)) {
    throw new Error(`Invalid profiles file: ${abs} (expected { profiles: [...] })`);
  }
  for (const p of parsed.profiles) {
    if (!p.id || typeof p.id !== "string") throw new Error("Each profile needs a string id");
    if (!p.actorId) {
      (p as SearchProfile).actorId = DEFAULT_ACTOR;
    }
    if (!p.urls?.length) throw new Error(`Profile "${p.id}" needs at least one url`);
  }
  return parsed;
}

export function getProfile(
  file: SearchProfilesFile,
  profileId: string | undefined,
): SearchProfile {
  if (!profileId) {
    if (file.profiles.length === 1) return file.profiles[0]!;
    throw new Error(
      `Multiple profiles defined; pass --profile <id>. Available: ${file.profiles.map((p) => p.id).join(", ")}`,
    );
  }
  const found = file.profiles.find((p) => p.id === profileId);
  if (!found) {
    throw new Error(
      `Unknown profile "${profileId}". Available: ${file.profiles.map((p) => p.id).join(", ")}`,
    );
  }
  return found;
}
