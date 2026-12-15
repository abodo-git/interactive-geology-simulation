import assert from "node:assert/strict";
import { test } from "node:test";
import { printPlantVerdict } from "../lib/print-plant-verdict.mjs";

const verdict = (changes) => printPlantVerdict({ ci: true, proven: false, incomplete: false, otherFailure: false, ...changes });

test("the measured target defect proves the plant in either mode", () => {
  assert.deepEqual(verdict({ proven: true }), { evidence: "proved", code: 1 });
  assert.deepEqual(verdict({ proven: true, ci: false }), { evidence: "proved", code: 0 });
});

test("an unrelated red gate is not evidence of the planted defect", () => {
  assert.deepEqual(verdict({ otherFailure: true }), { evidence: "not-proved", code: 1 });
});

test("missing relevant measurement is not a failure on the printed sheet", () => {
  assert.deepEqual(verdict({ incomplete: true, otherFailure: true }), { evidence: "unmeasured", code: 2 });
});

test("a target that was measured but passed did not prove the plant", () => {
  assert.deepEqual(verdict({}), { evidence: "not-proved", code: 0 });
  assert.deepEqual(verdict({ ci: false }), { evidence: "not-proved", code: 1 });
});
