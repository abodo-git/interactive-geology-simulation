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
- Rect measured: the sprite quad, full 512x128 texture. The casing (16 units) and stroke are drawn inside the
  64/26 unit margin, so the stroke does not change the measured rect. The pill outline is drawn at that quad's inner geometry.
- Silhouette: max of (ring, casing) vs the background 12 units outside, every side, 60/16 samples. Floor 3:1 at the 10th percentile.
- Text vs its own (opaque) fill: floor 4.5:1, independent of background.
- Reach ceiling 1.20 R, measured value printed (decision in perf-open-items.md).
- Plants (each must exit 1): LABELS_PLANT, LABELS_OVERLAP_PLANT, LABELS_TAP_PLANT, LABELS_LIMB_PLANT,
  RING_PLANT, LABELS_INK_PLANT, LABELS_REACH_PLANT, LABELS_SIL_PLANT.
