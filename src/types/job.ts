/** Canonical job record produced by normalizers. */
export type JobSource = "linkedin/apify" | string;

export interface RawRef {
  kind: "apify";
  actorId: string;
  runId: string;
  datasetId: string;
  /** Zero-based index in the default dataset export order. */
  itemIndex: number;
}

export interface MatchScore {
  /** 0–100 deterministic heuristic score. */
  score: number;
  /** Short, human-readable reasons (stable ordering). */
  reasons: string[];
}

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  postedDate: string | null;
  employmentType: string | null;
  seniority: string | null;
  applicantsCount: number | null;
  descriptionSnippet: string;
  applyUrl: string;
  source: JobSource;
  rawRef: RawRef;
  profileId?: string;
  /** Present after `career-intel match`. */
  match?: MatchScore;
}

export interface JobsFile {
  generatedAt: string;
  profiles: string[];
  jobs: Job[];
}
