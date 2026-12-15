const CALM_SAMPLES = 6;
const EPSILON = 0.05;

const angleDelta = (before, after) => Math.abs(((after - before + 540) % 360) - 180);

// Report only sustained quiet across new scene frames, not repeats of a stale frame.
export function measureSceneSettle(series) {
  const first = series[0];
  const last = series.at(-1);
  if (!first || !last) return { coast: 0, frames: null, drawn: null, fps: 0 };
  let quiet = 1;
  let coast = 0;
  let coastBeforeQuiet = 0;
  for (let i = 1; i < series.length; i++) {
    const a = series[i - 1], b = series[i];
    const motion = angleDelta(a.a, b.a) + Math.abs(a.p - b.p);
    coast += motion;
    if (b.n > a.n && b.t > a.t && motion < EPSILON) {
      if (quiet === 1) coastBeforeQuiet = coast - motion;
      quiet++;
    } else {
      quiet = 1;
    }
  }
  const settled = series.length >= 8 && quiet >= CALM_SAMPLES;
  const startQuiet = settled ? series[series.length - quiet + 1] : null;
  const duration = (last.t - first.t) / 1000;
  return {
    coast: settled ? coastBeforeQuiet : coast,
    frames: startQuiet ? startQuiet.n - first.n : null,
    drawn: startQuiet ? (startQuiet.t - first.t) / 1000 : null,
    fps: duration > 0 ? (last.n - first.n) / duration : 0,
  };
}
