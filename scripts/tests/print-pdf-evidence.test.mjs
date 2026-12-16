import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { readFreshPrintPdf } from "../lib/print-pdf-evidence.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "geolab-fresh-pdf-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("a success exit without new bytes cannot read an older PDF", (t) => {
  const dir = fixture(t);
  writeFileSync(join(dir, "layers-1.pdf"), "stale paper");
  writeFileSync(join(dir, "layers-2.pdf"), "other stale paper");
  const result = readFreshPrintPdf(dir, "layers", () => {}, () => assert.fail("read a stale file"));
  assert.match(result.error, /PDF/);
  assert.equal(result.value, undefined);
});

test("a file from a timed out attempt is not reused by the next one", (t) => {
  const dir = fixture(t);
  let attempts = 0;
  const result = readFreshPrintPdf(dir, "layers", (path) => {
    if (++attempts === 1) { writeFileSync(path, "a partial file"); throw new Error("timeout"); }
  }, () => assert.fail("read a timed-out file"));
  assert.match(result.error, /timeout.*PDF/);
});

test("retries parser failure and reads only the new complete result", (t) => {
  const dir = fixture(t);
  const result = readFreshPrintPdf(dir, "layers", (path) => writeFileSync(path, path.endsWith("-1.pdf") ? "bad" : "good"), (path) => {
    const text = readFileSync(path, "utf8");
    if (text === "bad") throw new Error("unreadable output");
    return text;
  });
  assert.deepEqual(result, { value: "good", attempt: 2 });
});
