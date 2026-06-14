/**
 * Deterministic, local-only resume match heuristic (no external APIs).
 *
 * ## Algorithm (v1)
 *
 * 1. **Tokenization**: Lowercase the resume and job text (`title` + space + `descriptionSnippet`).
 *    Split on non-alphanumeric characters. Keep tokens with length ≥ 3.
 * 2. **Stop words**: Remove a small fixed English stop list (see `STOP_WORDS`).
 * 3. **Keyword overlap**: Let `R` be the token set from the resume and `J` from the job.
 *    `overlap = |R ∩ J|`, `rSize = max(|R|, 1)`.
 *    `kwScore = min(100, floor(100 * overlap / rSize))`.
 * 4. **Seniority gate (linear adjustment)**:
 *    - Infer a numeric **resume seniority floor** `sr` by scanning the resume for the strongest
 *      matched keyword in `RESUME_SENIORITY_KEYWORDS` (highest weight wins; default 2 = mid).
 *    - Map the job's `seniority` string (if present) to a numeric **job level** `jr` using
 *      `JOB_SENIORITY_MAP` (unknown → 3).
 *    - If `jr <= sr - 2` (job materially more junior than resume floor), subtract **25**.
 *    - Else if `jr >= sr + 3` (job materially more senior than resume floor), subtract **10**.
 * 5. **Final score**: `clamp(0, 100, kwScore + adjustment)`.
 *
 * **Reasons** (stable order): `keyword-overlap:x/y`, optional `seniority:jr-vs-sr`, `final:z`.
 */

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "you",
  "our",
  "are",
  "this",
  "that",
  "from",
  "your",
  "have",
  "has",
  "was",
  "were",
  "will",
  "can",
  "not",
  "but",
  "all",
  "any",
  "may",
  "she",
  "her",
  "him",
  "his",
  "they",
  "them",
  "who",
  "its",
  "into",
  "about",
  "also",
  "such",
  "over",
  "than",
  "then",
  "been",
  "being",
  "each",
  "some",
  "more",
  "most",
  "other",
  "only",
  "same",
  "their",
  "what",
  "when",
  "where",
  "which",
  "while",
  "years",
  "year",
  "work",
  "team",
  "using",
  "use",
  "via",
]);

/** Stronger keywords listed later override earlier matches. */
const RESUME_SENIORITY_KEYWORDS: Array<{ re: RegExp; level: number; label: string }> = [
  { re: /\bintern(ship)?\b/i, level: 1, label: "intern" },
  { re: /\bentry[\s-]?level\b/i, level: 2, label: "entry" },
  { re: /\bjunior\b|\bjr\.?\b/i, level: 2, label: "junior" },
  { re: /\bassociate\b/i, level: 3, label: "associate" },
  { re: /\bmid[\s-]?level\b|\bmidlevel\b/i, level: 4, label: "mid" },
  { re: /\bsenior\b|\bsr\.?\b/i, level: 5, label: "senior" },
  { re: /\bstaff\b/i, level: 6, label: "staff" },
  { re: /\b(principal|distinguished)\b/i, level: 7, label: "principal" },
  { re: /\b(lead|tech\s+lead|team\s+lead)\b/i, level: 6, label: "lead" },
  { re: /\b(director|head\s+of)\b/i, level: 8, label: "director" },
  { re: /\b(vp|vice\s+president|cto|ceo)\b/i, level: 9, label: "executive" },
];

function normalizeSeniorityKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^a-z\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Map common LinkedIn-style labels to numeric seniority (1=most junior). */
const JOB_SENIORITY_MAP: Array<{ match: RegExp; level: number }> = [
  { match: /\bintern/i, level: 1 },
  { match: /\bentry/i, level: 2 },
  { match: /\bassociate/i, level: 3 },
  { match: /\bmid/i, level: 4 },
  { match: /\bsenior/i, level: 5 },
  { match: /\b(director|head)/i, level: 8 },
  { match: /\bexecutive|vp\b/i, level: 9 },
];

function jobSeniorityToLevel(seniority: string | null): number | null {
  if (!seniority) return null;
  const key = normalizeSeniorityKey(seniority);
  for (const { match, level } of JOB_SENIORITY_MAP) {
    if (match.test(key)) return level;
  }
  return 3;
}

function inferResumeSeniorityFloor(resumeText: string): { level: number; label: string } {
  let best = { level: 2, label: "default" };
  for (const { re, level, label } of RESUME_SENIORITY_KEYWORDS) {
    if (re.test(resumeText) && level >= best.level) {
      best = { level, label };
    }
  }
  return best;
}

export function tokenize(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .split(/[^a-z0-9+#]+/g)
    .map((t) => t.trim())
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
  return new Set(tokens);
}

export function scoreJobAgainstResume(
  resumeText: string,
  job: { title: string; descriptionSnippet: string; seniority: string | null },
): { score: number; reasons: string[] } {
  const r = tokenize(resumeText);
  const j = tokenize(`${job.title} ${job.descriptionSnippet}`);
  let overlap = 0;
  for (const t of r) {
    if (j.has(t)) overlap += 1;
  }
  const rSize = Math.max(r.size, 1);
  const kwScore = Math.min(100, Math.floor((100 * overlap) / rSize));

  const sr = inferResumeSeniorityFloor(resumeText);
  const jr = jobSeniorityToLevel(job.seniority);
  let adjustment = 0;
  let seniorityNote: string | undefined;
  if (jr !== null) {
    if (jr <= sr.level - 2) {
      adjustment = -25;
      seniorityNote = `job-junior-vs-resume:${jr}<=${sr.level - 2}`;
    } else if (jr >= sr.level + 3) {
      adjustment = -10;
      seniorityNote = `job-senior-vs-resume:${jr}>=${sr.level + 3}`;
    }
  }

  const score = Math.max(0, Math.min(100, kwScore + adjustment));
  const reasons: string[] = [
    `keyword-overlap:${overlap}/${rSize}`,
    `resume-floor:${sr.label}(${sr.level})`,
  ];
  if (jr !== null) reasons.push(`job-seniority-level:${jr}`);
  if (seniorityNote) reasons.push(seniorityNote);
  reasons.push(`final:${score}`);
  return { score, reasons };
}
