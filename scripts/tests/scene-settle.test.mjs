import assert from "node:assert/strict";
import { test } from "node:test";
import { measureSceneSettle } from "../lib/scene-settle.mjs";

const trace = (angles) => angles.map((a, i) => ({ a, p: 60, n: i * 3, t: i * 100 }));

test("one quiet reading does not mask later motion", () => {
  const r = measureSceneSettle(trace(Array.from({ length: 61 }, (_, i) => Math.max(0, i - 1) * 0.8)));
  assert.equal(r.drawn, null);
  assert.equal(r.fps, 30);
  assert.ok(Math.abs(r.coast - 47.2) < 1e-9);
});

test("a sustained quiet tail confirms a settle time after movement", () => {
  const r = measureSceneSettle(trace([0, 1, 2, 3, 3, 3, 3, 3, 3]));
  assert.equal(r.drawn, 0.4);
  assert.equal(r.frames, 12);
  assert.equal(r.coast, 3);
});

test("five quiet samples are insufficient even after eight samples overall", () => {
  assert.equal(measureSceneSettle(trace([0, 1, 2, 3, 3, 3, 3, 3])).drawn, null);
});

test("repeated reads of one rendered frame never count as confirmation", () => {
  const samples = trace([0, 0, 0, 0, 0, 0, 0, 0]).map((s) => ({ ...s, n: 1, t: 10 }));
  const r = measureSceneSettle(samples);
  assert.equal(r.drawn, null);
  assert.equal(r.fps, 0);
});

test("crossing the signed azimuth boundary is not a full turn", () => {
  assert.equal(measureSceneSettle(trace([179, -179])).coast, 2);
});
