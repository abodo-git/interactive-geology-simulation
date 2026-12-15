// Run with node --test scripts/tests/touch-cases.test.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { selectTouchCases } from "../lib/touch-cases.mjs";

const scenes = ["volcano", "quake", "layers"];
const widths = [{ tag: "360" }, { tag: "1280" }];
const select = (input) => selectTouchCases(input, scenes, widths).map(({ route, width }) => `${route}@${width.tag}`);

test("unfiltered run keeps all six scene/viewport pairs in order", () => {
  assert.deepEqual(select(""), ["volcano@360", "volcano@1280", "quake@360", "quake@1280", "layers@360", "layers@1280"]);
});

test("explicit scene/viewport pairs do not multiply", () => {
  assert.deepEqual(select("volcano@360,quake@1280"), ["volcano@360", "quake@1280"]);
});

test("bare scene keeps both widths and overlapping selectors are deduplicated", () => {
  assert.deepEqual(select("volcano,quake@1280,volcano@360"), ["volcano@360", "volcano@1280", "quake@1280"]);
});

for (const bad of ["volcano@360,typo", "volcano,quake@123", "quake@360@1280", "volcano,"]) {
  test(`rejects invalid selector ${bad}, even alongside a valid one`, () => {
    assert.throws(() => select(bad), /TOUCH_ONLY/);
  });
}
