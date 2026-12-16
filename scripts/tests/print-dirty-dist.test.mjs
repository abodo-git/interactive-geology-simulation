import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const gate = fileURLToPath(new URL("../check-print.mjs", import.meta.url));
const stale = '<html><head><!-- PRINT_PLANT:1 --><style>@media print{main{display:none!important}}</style></head><body><main>printed text</main></body></html>';

for (const plant of ["", "1", "uniform"]) {
  test(`refuses a previously planted page before browser startup (mode: ${plant || "normal"})`, (t) => {
    const cwd = mkdtempSync(join(tmpdir(), "geolab-print-guard-"));
    t.after(() => rmSync(cwd, { recursive: true, force: true }));
    mkdirSync(join(cwd, "dist"));
    const index = join(cwd, "dist", "index.html");
    writeFileSync(index, stale);
    const result = spawnSync(process.execPath, [gate], {
      cwd, timeout: 5000, encoding: "utf8",
      env: { ...process.env, PRINT_PLANT: plant, PRINT_PLANT_CI: "1", PRINT_ONLY: "layers" },
    });
    assert.equal(result.status, 2, result.stderr);
    assert.match(result.stderr, /أثر غرس سابق/);
    assert.doesNotMatch(result.stdout, /PRINT-PLANT:|كروم الطباعة/);
    assert.equal(readFileSync(index, "utf8"), stale);
  });
}
