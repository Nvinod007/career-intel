import test from "node:test";
import assert from "node:assert/strict";
import { scoreJobAgainstResume, tokenize } from "../src/matcher/heuristic.js";

test("tokenize removes short tokens and stop words", () => {
  const t = tokenize("The quick brown fox jumps over the lazy dog");
  assert.ok(t.has("quick"));
  assert.ok(!t.has("over"));
  assert.ok(t.has("fox"));
  assert.ok(t.has("jumps"));
});

test("scoreJobAgainstResume is deterministic for fixed inputs", () => {
  const resume = "Senior software engineer with react native and typescript experience.";
  const job = {
    title: "React Native Engineer",
    descriptionSnippet: "We use typescript and react native for mobile apps.",
    seniority: "Mid-Senior level" as string | null,
  };
  const a = scoreJobAgainstResume(resume, job);
  const b = scoreJobAgainstResume(resume, job);
  assert.deepEqual(a, b);
  assert.ok(a.score >= 0 && a.score <= 100);
  assert.ok(a.reasons.some((r) => r.startsWith("keyword-overlap:")));
});
