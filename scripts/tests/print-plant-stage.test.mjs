import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { stagePrintPlant } from "../lib/print-plant-stage.mjs";

const html = "<html><head></head><body>original</body></html>";
const injection = '<!-- PRINT_PLANT:1 --><style>@media print{main{display:none!important}}</style>';
function buildFixture(t) {
  const dist = mkdtempSync(join(tmpdir(), "geolab-original-dist-"));
  t.after(() => rmSync(dist, { recursive: true, force: true }));
  mkdirSync(join(dist, "assets"));
  writeFileSync(join(dist, "index.html"), html);
  writeFileSync(join(dist, "assets", "app.js"), "fixture");
  return dist;
}

test("plants are isolated and use the same built asset bytes", (t) => {
  const dist = buildFixture(t);
  const copy = stagePrintPlant(dist, injection);
  t.after(copy.dispose);
  assert.equal(readFileSync(join(dist, "index.html"), "utf8"), html);
  assert.ok(readFileSync(join(copy.outDir, "index.html"), "utf8").includes(injection));
  assert.deepEqual(readFileSync(join(copy.outDir, "assets", "app.js")), readFileSync(join(dist, "assets", "app.js")));
});

test("SIGKILL after injection leaves the original index clean", { skip: process.platform === "win32" }, (t) => {
  const dist = buildFixture(t);
  const url = new URL("../lib/print-plant-stage.mjs", import.meta.url).href;
  const program = `import { writeSync } from 'node:fs'; import { stagePrintPlant } from ${JSON.stringify(url)};
    const staged = stagePrintPlant(${JSON.stringify(dist)}, ${JSON.stringify(injection)});
    writeSync(1, staged.outDir); process.kill(process.pid, 'SIGKILL');`;
  const child = spawnSync(process.execPath, ["--input-type=module", "-e", program], { timeout: 5000, encoding: "utf8" });
  assert.equal(child.signal, "SIGKILL", child.stderr);
  const stagedDir = child.stdout.trim();
  assert.match(dirname(stagedDir), /geolab-print-plant-[^/]+$/);
  t.after(() => rmSync(dirname(stagedDir), { recursive: true, force: true }));
  assert.ok(readFileSync(join(stagedDir, "index.html"), "utf8").includes(injection));
  assert.equal(readFileSync(join(dist, "index.html"), "utf8"), html);
});
