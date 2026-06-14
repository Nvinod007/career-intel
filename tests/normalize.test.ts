import test from "node:test";
import assert from "node:assert/strict";
import { normalizeLinkedInApifyItem, stableJobId } from "../src/normalize/linkedinApify.js";

test("stableJobId extracts LinkedIn numeric id from view URL", () => {
  const item = {
    link: "https://www.linkedin.com/jobs/view/software-engineer-at-acme-1234567890",
  };
  assert.equal(stableJobId(item), "linkedin:1234567890");
});

test("normalizeLinkedInApifyItem maps curious_coder sample fields", () => {
  const raw = {
    id: "3692563200",
    link: "https://www.linkedin.com/jobs/view/english-data-labeling-analyst-at-facebook-3692563200",
    title: "English Data Labeling Analyst",
    companyName: "Facebook",
    location: "Los Angeles Metropolitan Area",
    postedAt: "2023-08-16",
    employmentType: "Contract",
    seniorityLevel: "Associate",
    applicantsCount: "200",
    descriptionText: "Summary: do things.",
    applyUrl: "",
  };
  const job = normalizeLinkedInApifyItem(raw, {
    actorId: "curious_coder/linkedin-jobs-scraper",
    runId: "run1",
    datasetId: "ds1",
    itemIndex: 0,
    profileId: "demo",
  });
  assert.equal(job.title, "English Data Labeling Analyst");
  assert.equal(job.company, "Facebook");
  assert.equal(job.postedDate, "2023-08-16");
  assert.equal(job.employmentType, "Contract");
  assert.equal(job.seniority, "Associate");
  assert.equal(job.applicantsCount, 200);
  assert.equal(job.applyUrl, raw.link);
  assert.equal(job.rawRef.kind, "apify");
  assert.equal(job.rawRef.itemIndex, 0);
});
