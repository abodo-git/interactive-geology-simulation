# Gate rules

Named rules for the check scripts. Each came from a defect that a green gate hid.

## 1. The instrument's reference must be what the measurement assumes
Before a number is trusted, verify its reference: the frame is static, the box equals what is drawn,
the file went through the same normalisation. Stale ref, a label box 15% smaller than the drawn sprite,
and two frames captured while the globe crept 1px are this one error.
Controls: every instrument runs a known-good and a known-bad control in the same run.

## 2. A gate that consumes another process's value fails on absent, non-numeric or out-of-range
`NaN`, `null`, missing keys and values outside a stated range fail. They never skip or pass.
(label-ink.py output is checked with `num()`: finite, > 0, < 25.)

## 3. A value is comparable only through the same chain
Two numbers compare only if both went through the same build, normalisation, viewport and frame.
Record the chain (build print, dsf, viewport) next to the baseline and assert it.

## 4. Floors sit under a distribution, not one sample
Sample many points, print the median and a low percentile, put the floor under the low percentile
and print the margin. Never lower a floor to get green; change the subject or fix the instrument and re-run the negative control.

## Label pill (check-labels.mjs)
- Rect measured: the sprite quad, the full 512x128 texture; the pill outline sits inside its 64/26 unit margin.
- Silhouette: brightest pixel across the 2px border vs the background 12 units outside, every side, 60/16 samples. Floor 3:1 at the 10th percentile.
- Text vs its own (opaque) fill: floor 4.5:1, independent of background.
- Reach ceiling 1.20 R, measured value printed (decision in perf-open-items.md).
- Plants (each must exit 1): LABELS_PLANT, LABELS_OVERLAP_PLANT, LABELS_TAP_PLANT, LABELS_LIMB_PLANT,
  RING_PLANT, LABELS_INK_PLANT, LABELS_REACH_PLANT, LABELS_SIL_PLANT.

## Design decision: single-tone pill kept
A two-tone pill (dark casing + opaque fill) was tried because the first instrument read the old pill at 2.06.
That instrument sampled the border at its nominal centre, which often lands on the dim anti-aliased edge.
Same corrected instrument, same frame set, both pills: old single-tone p10 3.68 (median 5.48, text/fill 14.87),
two-tone p10 3.66 (median 5.58, text/fill 15.44). No difference, so the two-tone was reverted and the instrument fix is the fix.

## Journey walk (scripts/journey-walk.mjs, `npm run check:journey`, its own CI job)
Starts from a user's journey, not a component. Real mouse clicks over CDP at 360x780 and 1280x800.
Thresholds fixed before measuring: tap to changed text <= 300 ms (measured 5-48 ms); the result of an action survives
leaving the page through the quiz's own simulator link and pressing Back (question 4 stays 4; result screen keeps its score);
an unusable stored run (wrong version, garbage) is dropped and a fresh run starts.
First run found: quiz progress lost on leave and return (question 4 -> 1, reshuffled). Fixed by persisting the run in
sessionStorage (versioned, validated). Plant: WALK_CLEAR_PLANT=1 clears the stored run before Back; the walk must fail (it reads question 1 and a missing result screen).

### Simulator state (journey walk, 1280x800)
Each case does a real interaction, reads the page text, leaves via the hash, presses Back, reads again; the text must be equal.
Selection (shareable view state) lives in the URL query via replaceState: #/plates?p=pacific, #/layers?layer=crust, #/time?era=<id>.
Hand-edited or stale values are validated against the lists and fall back to no selection (time: its own default).
Work and lab settings live in sessionStorage with a version: rock cycle (path, log, missions), seismic lab (rounds, radii per epicentre),
volcano and quake sliders, interior lab limits, explode slider, time zoom. Sliders are never in the URL.
Uncovered: the interior lab's prediction/run flag, hover state, and transient animation flags are deliberately not restored.
Plant: WALK_CLEAR_PLANT=1 clears sessionStorage and strips the query before Back; all 13 simulator cases and the quiz cases then fail.

## Casing A/B on CI (decision: single-tone pill kept)
Bought for margin, not because the pill was failing. Same CI run, same estimator (60 samples per side), branch `ab-casing`
(workflow ab.yml, no deploy), run 47698953720, 1280x800:
- single-tone: min p10 3.31 (N.America right), min median 5.62, text/fill 14.94
- dark casing + opaque fill: min p10 3.55 (S.America top), min median 4.53 (Cocos right got worse: 5.69 -> 4.53), text/fill 15.39
Gain in margin on CI's worst side: +0.24, under the 0.7 bar set before measuring, and the casing cost median on one label.
Run-to-run spread on CI for the single-tone pill: 3.22 and 3.31 on two runs. The renderer spread to local is 0.4 to 0.7.
Left as is. The gate verdict remains thin on CI (margin 0.2 to 0.3); the floor stays 3:1 and must not be lowered.
