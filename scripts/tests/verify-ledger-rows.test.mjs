import assert from "node:assert/strict";
import { test } from "node:test";
import { reviewLedgerRows } from "../lib/verify-ledger-rows.mjs";

const review = (results) => reviewLedgerRows(["check:a", "check:b"], results);
const pass = { name: "check:a", state: "pass", code: 0 };

test("a duplicate invalidates the name, even when both rows claim to pass", () => {
  const r = review([pass, { ...pass }]);
  assert.equal(r.rows.size, 0);
  assert.match(r.invalid[0], /مكرّرة/);
});

test("a claimed pass must carry the documented successful code", () => {
  for (const row of [{ ...pass, code: 1 }, { ...pass, state: "unknown" }, { ...pass, code: "0" }]) {
    const r = review([row]);
    assert.equal(r.rows.size, 0);
    assert.match(r.invalid[0], /غير صالح/);
  }
});

test("unlisted and shapeless rows cannot count as evidence", () => {
  const r = review([pass, null, { name: "check:alien", state: "pass", code: 0 }]);
  assert.equal(r.rows.size, 1);
  assert.equal(r.invalid.length, 2);
});

test("valid pass and unmeasured rows retain their distinct evidence", () => {
  const unmeasured = { name: "check:b", state: "unmeasured", code: null, reason: "SIGTERM" };
  const r = review([pass, unmeasured]);
  assert.deepEqual(r.invalid, []);
  assert.deepEqual([...r.rows.values()], [pass, unmeasured]);
});
