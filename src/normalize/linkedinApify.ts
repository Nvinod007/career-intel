import type { Job, RawRef } from "../types/job.js";

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function parseApplicants(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const digits = value.replace(/[^\d]/g, "");
    if (!digits) return null;
    const n = Number(digits);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function extractLinkedInJobId(link: string): string | null {
  try {
    const u = new URL(link);
    const m = u.pathname.match(/\/jobs\/view\/[^/]+-(\d+)/);
    if (m?.[1]) return m[1];
    const m2 = u.pathname.match(/\/jobs\/(\d+)/);
    if (m2?.[1]) return m2[1];
  } catch {
    /* ignore */
  }
  return null;
}

export function stableJobId(item: Record<string, unknown>): string {
  const link = String(item.link ?? item.url ?? "");
  const fromUrl = extractLinkedInJobId(link);
  if (fromUrl) return `linkedin:${fromUrl}`;
  const id = item.id;
  if (typeof id === "string" || typeof id === "number") {
    return `linkedin:${String(id)}`;
  }
  return `linkedin:${Buffer.from(link).toString("base64url").slice(0, 24)}`;
}

export function normalizeLinkedInApifyItem(
  item: unknown,
  ctx: {
    actorId: string;
    runId: string;
    datasetId: string;
    itemIndex: number;
    profileId?: string;
  },
): Job {
  const rec = item as Record<string, unknown>;
  const title = String(rec.title ?? "").trim() || "(no title)";
  const company = String(rec.companyName ?? rec.company ?? "").trim() || "(unknown company)";
  const location = String(rec.location ?? "").trim();
  const postedDate =
    typeof rec.postedAt === "string" && rec.postedAt.trim()
      ? rec.postedAt.trim()
      : null;
  const employmentType =
    typeof rec.employmentType === "string" && rec.employmentType.trim()
      ? rec.employmentType.trim()
      : null;
  const seniority =
    typeof rec.seniorityLevel === "string" && rec.seniorityLevel.trim()
      ? rec.seniorityLevel.trim()
      : null;
  const applicantsCount = parseApplicants(rec.applicantsCount);

  let descriptionSnippet = "";
  if (typeof rec.descriptionText === "string" && rec.descriptionText.trim()) {
    descriptionSnippet = rec.descriptionText.trim();
  } else if (typeof rec.descriptionHtml === "string") {
    descriptionSnippet = stripHtml(rec.descriptionHtml);
  }
  if (descriptionSnippet.length > 600) {
    descriptionSnippet = `${descriptionSnippet.slice(0, 597)}...`;
  }

  const link = String(rec.link ?? rec.url ?? "").trim();
  const applyUrl =
    typeof rec.applyUrl === "string" && rec.applyUrl.trim()
      ? rec.applyUrl.trim()
      : link;

  const rawRef: RawRef = {
    kind: "apify",
    actorId: ctx.actorId,
    runId: ctx.runId,
    datasetId: ctx.datasetId,
    itemIndex: ctx.itemIndex,
  };

  return {
    id: stableJobId(rec),
    title,
    company,
    location,
    postedDate,
    employmentType,
    seniority,
    applicantsCount,
    descriptionSnippet,
    applyUrl,
    source: "linkedin/apify",
    rawRef,
    profileId: ctx.profileId,
  };
}
