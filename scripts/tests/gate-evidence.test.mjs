import assert from "node:assert/strict";
import { test } from "node:test";
import { gateEvidence } from "../lib/gate-evidence.mjs";

test("only the documented exit codes carry the measured verdict", () => {
  assert.deepEqual(gateEvidence({ status: 0 }), { state: "pass", code: 0 });
  assert.deepEqual(gateEvidence({ status: 1 }), { state: "fail", code: 1 });
  assert.deepEqual(gateEvidence({ status: 2 }), { state: "unmeasured", code: 2 });
});

test("signal termination and non-contract codes are not page failures", () => {
  assert.deepEqual(gateEvidence({ status: null, signal: "SIGTERM" }), { state: "unmeasured", code: null, reason: "SIGTERM" });
  for (const code of [3, 124, 127, 137, 143]) {
    assert.deepEqual(gateEvidence({ status: code }), { state: "unmeasured", code, reason: `exit-${code}` });
  }
});

test("a process that could not start is recorded as not run", () => {
  assert.deepEqual(gateEvidence({ status: null, error: { code: "ENOENT" } }), { state: "not-run", code: null, reason: "ENOENT" });
});
