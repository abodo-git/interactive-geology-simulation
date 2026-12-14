# Gate rules

Named rules for the check scripts. Each came from a defect that a green gate hid.

## 0. Exit codes, suite-wide: 2 is "the instrument could not measure", 1 is "the page failed"
One statement, here. No gate restates it in its own words; each gate's section says only which of its own paths
takes which code.
- **0** - every measurement the gate claims was made, and passed.
- **1** - the gate measured the page and the page failed. A page verdict, and the only code that is one.
- **2** - the gate could not measure: no browser, a missing tool, a value that could not be read, an instrument
  that reached a state it cannot report from. Never a page verdict, however loud the job failure looks. The
  message names what was missing, and the answer is "fix or re-run the instrument", not "the page is broken".
  A 2 fails the job exactly as a 1 does, because "did not look" is not "clean" either.
- No gate prints a page verdict from a state it did not reach, and a success line may not assert a property it
  did not measure. A not-run is not a green.
This is rule 0 because every other rule below assumes it: a floor, a distribution, a control - all of them are
claims about a measurement, and this rule says when a measurement happened at all.

## One rule, two subjects: a dimension must be guaranteed by construction
Target size and clearance from the bar are the same rule about two different distances. Both must be guaranteed by
the layout, never produced by padding and never read off a sample:
- A control sized by padding is sized by font metrics. `px-2 py-1` on an 11px label landed at 43.886 on one run and
  43.752 on another, so the same control passed and failed on rounding. `min-h-[44px]` fixes it in pixels - and note
  `min-h-11` does not, because this page's rem is not 16px (2.75rem measured 43.752).
- A gap produced by the last item's natural position is produced by the content above it. The quiz answer list ends
  wherever the question's text ends, so the count flipped between runs; the scroll container's own padding and a
  measurement at the end of the scroll are what make the last item's distance a layout fact.
- A measurement taken while the page is still animating reads a state that never existed: a button measured 43.832
  mid-`anim-fade-up` and 44.000 at rest. The gate now waits for `document.getAnimations()` to stop before measuring.

## Plants: one per rule
Read by `check:plants`, not remembered. A rule with no plant is exactly what went silently dead for a round: the 8px
clearance rule printed `0` while its lookup found no nav, and nothing could move the number. Every row names the plant
that moves its number; every plant in `check-tap.mjs` must be claimed by one row, and a plant claimed twice or not at
all fails the check.

| rule | plant | what it moves |
| tap.plant-effect | all | every plant declares the metric it moves and prints it before and after; a zero delta is a red, not a pass |
| tap.floor | 1 | under-floor count 0 -> 22 on home, buttons forced to 30x30 by a stylesheet (inline styles lost the race with React's re-render and the plant had quietly stopped moving anything) |
| tap.covered-rest | bar | covered at rest 0 -> 15 on home, from a fixed overlay that touches no layout |
| tap.covered-centred | nav | covered when centred 0 -> 4 named, from the pre-fix shell |
| tap.never-at-size | never | visible under 44x44 even when centred 0 -> 1: a 44px button jailed in a 30px `overflow:hidden` wrapper |
| tap.clearance | clearance | controls within 8px of the nav edge 0 -> 2 named (one at 7.01px) |
| tap.precondition-exists | nonav | the bottom nav exists and is visible: exit 2, no count printed |
| tap.precondition-edge | float | the bottom nav touches the screen edge: exit 2, no count printed |

The first row governs the rest: a plant run prints `PLANT <name>: <metric> قبل X بعد Y — الأثر Δ`, and fails when Δ
is not in the declared direction. "The gate went red" proves only that the gate can be red; it does not prove the plant
moved the number it claims. `check:plants` fails a plant with no declared metric, or one declaring a zero minimum.

## One rule, found three ways: the source said one thing, the page said another
Selecting or moving something by a fact about the source rather than by what the page does. Three instances, three
commits, one rule - and in each one the source looked right while the page disagreed:

- **The Tailwind class.** `check-stage` found the bottom bar by `.includes('bottom-0')`. When the bar moved from `fixed`
  into the flow the class went away, so the gate reported no bottom nav - and, worse, `check-tap`'s 8px clearance rule
  went a whole round with no subject to measure and printed `0` (commits `9eadca6`, `c961ed2`).
- **The first-of-type circle.** `check-stage` read `g.querySelector('circle')` for a band's stroke. The inner core
  gained a transparent hit disc, so the first circle became the disc and the gate read a band with a stroke width of
  zero (commit `c961ed2`).
- **The inline style on a React node.** `TAP_PLANT=1` set `style.width` on a button; React re-rendered and overwrote it,
  so the plant reverted cleanly, exited 0, kept its name and moved nothing (commit `a6b49a9`).

Only the page counts. A class name, a DOM order and an inline style are facts about the source; a position, a
`data-*` name put there for the measurement, or an asserted effect is a fact about what the person sees.

## Plant ledger
`docs/plant-ledger.json` records, per plant, the source fingerprint (`src` + `public` + build configs) it last ran to
its verdict on. Every normal `check:tap` run prints how many plants are proven on the current tree and names the rest
as unproven. Printed, never blocking: a plant nobody has run since the code moved is exactly the state that let the
8px rule print `0` for a round.

**A stamp needs three things, not one.** The plant must print the verdict it is supposed to print (`1` for a page
plant: the planted defect must redden the gate; `2` for a precondition plant: it must fall with no count), its declared
delta must move in the declared direction, and **its own subject must be named in the gate's own failure list**. Until
2026-12-10 the first was not required at all: any exit but `2` recorded a stamp, so a plant that passed green earned
one. The `never` plant was stamped that way while proving nothing — its subject, the first `#main-content button`, sat
above the viewport (`top −251.11`, `scrollY 0`), was excluded as off-screen, and the `+1` the effect line reported came
from a different element pushed by the reflow. A true delta attached to a stranger is the same defect as a true number
attached to the wrong quantity. It now plants on a control the gate measures, exits `2` if its subject lands off
screen, and the run it produces reddens the gate with `<button> «اختبار المفاهيم83 سؤالًا» — يظهر منه 163×30` named.

**The denominator is always printed**: `0 من 7 مُثبَتة`, never `0 مُثبَتة · 6 غير مُثبَتة`. Six and six do not add up
to the truth and read as complete. The set is derived from `PLANT_EXPECT` — `const PLANTS = Object.keys(PLANT_EXPECT)`
— and `check:plants` fails if that line becomes a second hand-kept copy again, and prints ledger-versus-guarded counts
with the names that differ (`السجلّ: 7 نباتًا · المحروس: 7 · لا ناقص`). The hand list had stayed at six after the
seventh plant was born in its declaration, so `never`'s ledger row was written on every run and never read: one plant
in seven could not be reported unproven. On tree `72e2c3dea46716dd` six of seven are proven; `clearance` is named
unproven, and it is the next item.

## Two ends of a measurement live in one space
The clearance plant computed its `translateY` at the top of the scroll container while the gate reads the gap at the
end of it, so the planted 6px was read as `6 + scroll` and the plant printed `0` on a tree that holds the rule. Adding
the scroll term would make the number right today and wrong the first time the transform changes. Read both ends in one
space instead: the plant scrolls the container to its end first, chooses its subject there, and computes the offset in
that state. The same confusion produced the `nav` plant's death: it rebuilt the pre-fix shell by selecting
`#root > div`, and after the shell was rebuilt that selector pointed at another node, so it recreated a shape rather
than the defect. Both now reproduce their effect, not their markup.

**Two halves, one rule.** A plant that puts back a *form* instead of a *condition* stops guarding the moment the form
is rebuilt: the selector still resolves, so nothing complains, and the number it moves is no longer the number the
rule is about. And a plant that reaches its number through a mechanism the product does not have is not measuring the
product: `overflow: hidden` stays scrollable *programmatically*, so `scrollIntoView` could scroll a container a person
cannot scroll, and the gate passed a state the real structure never reaches. Before adding a plant, ask what a person
can do to the page, and make the plant do that; if the plant needs a mechanism the product lacks, it is measuring the
plant.

## An error that makes a gate pass is removed; one that makes it fail is bounded (2026-12-10)
The clearance read set `scrollTop = scrollHeight` and read the gap in the same tick. The container grows when it reaches
its end — `scrollTop` 3627 against `max` 3633 — so the element was read six pixels above where it really sits and the
gap read six too large. The gate was not blind, it was **lenient**: a control 5px from the bar read as 11 and was
called clean. The two kinds of error do not get the same treatment. A strict error makes noise and noise gets
investigated; a lenient one reports defects as absent, so it has to go.

The fix reads both ends in one moment, not only in one space: after the assignment it waits a frame, re-assigns, and
reads once `scrollTop` equals `scrollHeight − clientHeight`, with a bounded number of attempts, and every run prints
the attempt count (`نهاية تمرير الحاوية: N محاولة انتظار`) so a page whose end moves says so in the log. Print the two
parts, `scrollHeight` and `clientHeight`, never their difference: a `max` that grows because `clientHeight` shrank is a
horizontal scrollbar or a sticky element, not content arriving, and the same number would carry opposite conclusions.

**The plant's proof is a 5px control that reds.** It appends a button to `body` at `bottom: nav height + 5` and the
gate names it: `✗ home: «حدّ الشريط» على 5 بكسل من حدّ الشريط (المطلوب 8 على الأقل)`. Two things this cost to learn:
a `transform` anywhere above an element makes it the containing block for `position: fixed`, so a fixed control placed
inside the page stayed where it was (gap 691.6 measured); and any offset computed once from a layout whose end moves is
a number about the past — the plant's 6 became 12.01 by the time the gate read it. A position fixed to the bar's edge is
a statement about now.

**The general form, one step past the declared delta: a plant must assert the value it intended, not merely a value
that differs.** Both causes above passed a "did the number move" test. The pinned button moved a number to 691.6 where
it meant 5, and the stale offset moved a number to 12.01 where it meant 6; a plant that only checks that something
changed calls both a pass. So a plant asserts the quantity it meant to produce — 5px from the bar's edge, on the
element it planted, named in the failure list — and a plant that produces a different quantity is red even when the
gate reddens.

**And a series that cannot fail is not a measurement.** Scrolling a container with `scrollTop` and sampling afterwards
gave ten identical readings, because navigating to the same hash does not reset the container's scroll: the series was
ten readings of the end state. Reset scroll explicitly before a series, and check that the series can move at all.

**And the clearance plant's own last six pixels.**

**And the clearance itself, measured on the real tree** (360×780, each element's own scroller at its end, both ends in
the same space, 12 routes): the smallest gap is **21px** on `plates`; `volcano` 42.16, `quiz` 84.53, the rest hundreds.
No control sits within 8px of the bar. The rule is held; the plant was measuring the wrong thing, which is the
instrument outcome, not a product defect.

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

## Touch targets (check-tap.mjs)
- Two rects, and they answer different questions. The **full box** carries the 44x44 floor (tolerance 0.05px, declared and derived in the file).
  The **visible rect** carries the tap: the box intersected with every ancestor that clips, clamped at zero, because a point outside a
  clipping ancestor lands on something the user cannot touch. An empty intersection is 0, never negative: a fully clipped element has no
  visible part, and a negative height in a failure message reads like a measurement.
- Three questions per element, counted separately and printed as three numbers:
  1. covered at rest - the element where the user sees it.
  2. covered when centred - scrolled to the middle of the viewport, so "not reachable at all" is not reported as "badly placed".
  3. smaller than a full target even when centred - the visible rect is under 44x44 after centring, so no scroll can make it tappable at size.
- Exclusion rule, and why it is not a weakening: an element showing less than a full 44x44 at rest is not asked the rest-position question
  (the user does not see a target to tap); it is counted by name and reason, and it is then asked the centring question, where the same floor
  applies to the visible rect. So the exclusion cannot hide a defect: anything that stays under 44 visible when centred is a named failure
  (question 3). Today that number is 0, and the five excluded elements all show 44x44 when centred.
- Clearance: a measured control's box must not come within 8px of the nav's top edge. A control on the edge passes or fails by whichever
  pixel the layout lands on, so the count flips between runs; at 8px the thing that flipped is illegal rather than tolerated.
- Plants, each must exit 1, and each guards a different number:
  - `TAP_PLANT=1` - shrinks the first button to 30x30: guards the 44 floor.
  - `TAP_PLANT=bar` - appends a fixed 120px overlay over the bottom of the viewport, touching no layout at all: guards the covered-at-rest
    count (0 -> 7 named elements). This is the plant for "a bar came back over the content": nothing else in the gate would move.
  - `TAP_PLANT=nav` - restores the pre-fix shell (fixed nav, non-flex root, main at 100vh): guards the never-at-size count (0 -> 4 named
    elements on volcano and plates, each showing 0 height even when centred).
  - `TAP_PLANT=nonav` - hides every nav: guards the precondition's "exists and is visible" half (exit 2, no count printed).
  - `TAP_PLANT=float` - raises the bar 2px off the screen edge: guards the precondition's "touches the bottom edge" half
    (exit 2, no count). The tolerance is 0.5px, so a bar floating 2px is refused rather than waved through; 2px used to pass.
  - `TAP_PLANT=clearance` - translates one control to 6px from the nav edge: guards the clearance number itself
    (0 -> 1, the control named, exit 1). This one matters most: the clearance rule printed "0" for a whole round while it
    had no subject to measure, because the nav lookup required `position: fixed` and found nothing. A number nothing can
    move is not a measurement.
- **All seven in one run (2026-12-12).** `TAP_PLANTS=1,bar,nav,never,clearance,nonav,float` runs every plant on
  its own fresh page in one browser: each must start from a clean page (all five counts zero, nav at the edge), apply its
  plant, and move its own metric from zero. 22s instead of 7 x 30s = 210s, which was 45% of the cost of re-sealing.
  Two things this cost to learn, both now in the code: a fresh `#/home` navigation does not reload the app (hash change
  inside the same document), so the previous plant's `<style>` stayed alive and six plants read `under44=22` from the
  first one — the baseline check caught it, and each plant now loads a URL with its own query string. And the baseline
  check is the whole reason the batch is trustworthy: a plant that inherits a dirty page fails loudly instead of passing
  quietly. Proven twice with the order reversed, 7 of 7 both times.

- Selectors: a gate may select a subject by position, by an explicit role, or by a `data-*` name put there for it. Never
  by a class name (a fact about the source, not about what the person sees) and never by first-of-type in a group that
  can grow. Both shapes have already cost a round: `bottom-0` on the nav, and `querySelector('circle')` in a band group
  that gained a transparent hit disc - the second read a band with a stroke width of zero.
- Precondition, asserted before any count: the bottom nav exists, is visible, and its bottom edge is on the screen
  edge. If it is not, the gate exits 2 with "precondition: no bottom nav at the screen edge - tap targets not
  measured" and prints no count at all. Without this, a green is true of a page with no bottom bar: 0 covered was
  measured on a shell where the bar had landed at the top of the column, so there was nothing to cover. The gate now
  refuses to answer a question it was not asked.
- The bottom nav is identified by what the user sees (visible, lowest on screen, touching the bottom edge), never by a
  Tailwind class and never by `position: fixed`. Both of those were in the gate, and both went false the moment the
  nav moved into the flow - the class check silently disabled the 8px clearance rule for a whole round.
- Exit codes: see rule 0. This gate exits 2 when the browser never opens, when the precondition above fails, or when
  `visibleRect` returns an impossible output (a negative visible dimension - a tool fault, not a page verdict), and 1
  on measured failures.
  A negative intersection is not an error: it is how interval arithmetic encodes an empty set, so it is clamped
  to zero, the raw value is kept beside it, and only the output is guarded.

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

## Silhouette estimator: 240 samples, and a stability witness (2026-12-06)
Two CI runs on the same build (f798777, bundle unchanged) gave N.America right p10 3.22 then 2.81, while that side's
median moved the other way, 5.71 -> 7.43. A tail that falls while the distribution rises is not measuring what the
median measures: with 60 samples the p10 was the 7th smallest, so one sample moved the printed number.
- Sampling is now one sample per texture unit along the longest side, and the same count on all four sides, so the p10
  is one estimator across sides. The brightest pixel across the 2px stroke is still taken per sample.
- Each side prints `n` and `under` (samples below 3:1), so a red says how much of the edge is dark, not just that one
  number crossed a line.
- The gate now captures the same page twice and prints both p10 minima plus the pixel diff between the captures. The
  two must agree within 0.2 or the gate fails with "the estimator is not stable on this frame", because a number that
  moves between two captures of one page is measuring the raster, not the build. Local: 3.63 then 3.63, 274122 pixels
  differ between the captures (the globe keeps rendering), and the p10 did not move.
- Floor unchanged at 3:1. The estimator changed, not the floor. Every plant (LABELS_SIL_PLANT and the rest) still has
  to fail after the change.

## The label edge over dark water (closed 2026-12-09)
The binding side is now N.America right, and the crop shows why: that edge sits over near-black ocean and the pill's own
fill is nearly the same value, so there is almost no edge to measure. A dark casing adds nothing there; the dark casing
A/B helped on bright terrain, which is why it moved the min only 0.24. The targeted A/B is a light outer stroke, run on
CI with the bar stated before measuring: at least +1.0 margin on CI's worst side, and no drop in text-against-fill.
If a light stroke cannot hold both bright terrain and dark water, the answer is an opaque fill that contrasts with both,
and that is a design decision.

**أُغلق على CI بالأرقام، ٩ ديسمبر.** الشرط كُتب قبل القياس: هامش +1.0 على أسوأ جهة عند
CI، وألّا ينزل النصّ/التعبئة. قُرئ من سجلّ التشغيل نفسه (f6c506e، الوظيفة gates):
0°→5.53 · 90°→7.09 · 180°→4.68 · 270°→12.39، الأسوأ 4.68 عند 180°، الوسيط الأدنى 4.99،
النصّ/التعبئة 15.06، الحدّ 3، الهامش 1.68. أي 4.68 فوق 3.0 بـ1.68 (الشرط 1.0)، والنصّ/
التعبئة لم ينزل (15.03 → 15.06). والخطّ الفاتح هو المُشحون افتراضيًا منذ 2026-12-07.

**وما لا يُنسب إليه:** جزء من الحركة (2.72 → 4.68) ليس من الحدّ وحده بل من هندسة
الحبّة التي تغيّرت في الليلة نفسها: الحبّة صارت أوسع، فموضع الحافة المقيس وقع على
بكسلات أخرى. فالأرقام صحيحة على الهندسة الحالية، ولا تُقرأ كتحسين للحدّ وحده.

**ولماذا لا يُغلق هذا بجسم الحبّة:** يُطبع «تعبئة الحبّة مقابل الأرض» في الوضعيات
الأربع عند 1.0–1.01 مع رقم الحدّ 3، وهو سطر للعلم لا للحكم: الجسم هو الفاصل والحدّ زخرفة
على حافّته (تعليق `check-labels`)، فلا تُخفى الحبّة على المحيط الأسود بجسمها بل بحدّها
الفاتح وحبرها. والحكم في هذه البوّابة على الحدّ والحبر، وهو ما أُغلق أعلاه.

**السبب وُجد، ٩ ديسمبر (قياس لا استنتاج).** الحبّة تُقاس قبل أن يُحمَّل خطّ Cairo:
`makeLabel` يبني الحبّة من `measureText` في أوّل رسم، والخطّ البديل أعرض أو أضيق من
النهائي، فتُحسب `pw` على قياس خطأ ثم تُرسم الجملة بالخطّ النهائي فتتجاوز حدّها.
قيست التسميات الاثنتا عشرة على البناء الحالي بعد `document.fonts.ready`: كل واحدة
تجاوزت قياسها الأوّل — كوكوس ٢٧٤ ← ٢٨٩، أنتاركتيكا ٢٩٣ ← ٣٠٥، الكاريبي ٢٧٢ ← ٢٨١،
أمريكا الجنوبية ٣٩١ ← ٣٩٩، الأفريقية ٣٢٠ ← ٣٢٧، أمريكا الشمالية ٤١١ ← ٤١٥ — أي أن
`tw + 2×PILL_PAD` ناقص في كل حبّة، والزيادة تُرسم خارج الحدّ.

فالإصلاح ليس تكبير `PILL_MAX` ولا تصغير الخطّ: هو ألّا تُبنى الحبّة قبل أن يكون
الخطّ جاهزًا (`document.fonts.load('bold 40px Cairo')` ثم `ready`)، أو إعادة بنائها
بعده. وهو من العائلة نفسها: قيمة قيست في وقت، استُعملت بعد أن تغيّر شرطها.
**أُصلح، ٩ ديسمبر (f6c506e).** تُنتظر `document.fonts.load('bold 40px Cairo')` ثم
تُعاد التسميات الاثنتا عشرة، فتُقاس الحبّة على الخطّ الذي سيُرسم به النصّ. لم يُرفع
`PILL_MAX` ولم يُصغَّر الخطّ. المقيس بعده على البناء: لا تسمية يتجاوز نصّها مساحتها،
وأطولها «الصفيحة الهندية الأسترالية» 471 مقابل 471؛ وأُعيد قياس خطّ الأساس للتباين
(18 مسارًا عند 360 و6+5 عند 1440، كلها نظيفة) والتسميات معًا، لأن موضع الحدّ تحرّك.

## Glossary: a page that opens filtered by an old search (fixed 2026-12-06)
Searching a term from inside the glossary wrote it to sessionStorage for the case where the glossary was not mounted
yet; the mounted page applied it through its listener and the stored copy stayed, so the next visit opened filtered by
a search the user made in an earlier visit. Measured before the fix: stored key still present after the choice, next
mount filtered. Fixed by clearing the key in the listener that consumes it.
Walk case: search a term from the app's own glossary data, leave the page, come back; the field must be empty and the
card count back to the full list. Plant `WALK_STALE_PLANT=1` puts the key back after the choice and the case fails
(8 of 76 cards).
Note for any future walk case: `#/` is not a route. Navigating to `#/` leaves the app on the page it was showing, so a
case that "leaves" that way never unmounts and never measures a remount. Leave via a real page (`#/volcano`).

## Worksheet buttons (wording, 2026-12-06)
Both buttons said "download the sheet" but open the browser print dialog, where the user chooses Save as PDF. Relabeled
to "طباعة أو حفظ PDF" and "طباعة أو حفظ PDF + المفتاح"; the icon was already a printer.

## The floor did not need re-deriving; the frame did (2026-12-06)
Re-read the same saved frame with both estimators: 240 samples gives p10 3.63, 60 samples gives 3.65, delta 0.02.
So the estimator change is not what moved the number. The 0.2 I first attributed to sample count was frame-to-frame
movement: the globe auto-rotates (`controls.autoRotate`, speed 0.55), so two captures of the same page 0.3 s apart
differ by 270k to 300k pixels across the whole canvas and the p10 on a 2px stroke moves with the pose.
- Floor stays 3:1: it is WCAG 1.4.11 for non-text components, a property of the edge, not of the sample count. The
  statistic estimates that same quantity with less sampling noise; it does not redefine it.
- The gate now prints both readings on the same capture (240 and 60) with their delta, so no future estimator change
  can pass as a build change. CI prints the same pair.
- Open: the silhouette is measured on a moving scene. Until the pose is defined for the capture (freeze auto-rotate
  through a test hook, or measure several poses and take the worst), a red or a green on this gate is one frame of a
  rotation. The stability assertion fails the run when the two captures disagree by more than 0.2, which is what CI
  did on a647e64 (3.14 then 3.39).

## Walk-case convention (added after the glossary case)
A case that needs a remount must leave through a real route, and it must assert that the unmount happened before it
asserts the remount state. `#/` changes the hash without changing the page, so a case that "leaves" that way keeps the
same mounted instance and measures component state while believing it measured a remount.

## Silhouette history is not comparable (2026-12-06)
The globe auto-rotates, so every silhouette number recorded before this date is one frame of a rotation, not a
property of the build. No past value can be compared with any other, and no past movement on that gate can be read as
an improvement or a regression: 2.81, 3.14, 3.19, 3.22, 3.31, 3.39 are poses, not builds.

## Pose plan for the silhouette gate (decided 2026-12-06)
- Four poses 90 degrees apart, one capture each. The verdict is the worst of the four: a gate that certifies a frozen
  favourable azimuth is the same failure as a gate that passes with its subject removed, in a new shape.
- A frozen pose is diagnostic only, printed alongside, never gated: it tells you whether a change came from the build
  or from the camera.
- Each capture asserts the pose that was set is the pose that was asked for. Drift is caught on the input, not by a
  pixel diff on the output, so one capture per pose is enough.
- The two-capture stability witness stays only for measurements not yet brought under a defined pose.
- If four poses cost too much ink time, gate worst-of-four at one width and print the other; do not drop poses.

## Simulator gate: readiness before measurement (2026-12-06)
check-sim waited a fixed 4200 ms after navigation. When the sliders had not mounted, it read "no-slider", then measured
NaN and failed the run for a slow load rather than a bad build (seen on a rerun of f798777: "quake: شريط مفقود" and
"PGA المرسوم NaN"). It now waits for the named sliders, and a timeout fails with the condition that expired and how
long it waited. Plant `SIM_READY_PLANT=1` hides range inputs behind an !important rule: the gate then fails with
"الشرائط لم تُركَّب خلال 12341ms — الشرط الذي انتهت مهلته: شرائط الزلزال..." and the negative control asserts that it
did. An inline-style plant does not bite: React rewrites the style attribute on every render.

## Silhouette gate: non-blocking until the pose gate exists (2026-12-06, decision by main)
The silhouette p10 is not repeatable: on one unchanged build it read 2.81 (red), then 3.19 (green), then 3.14 and 3.39
from two captures of one page. A gate that cannot certify a build in either direction cannot block a deploy. So as of
this commit the silhouette result is printed on every run with its pose caveat and does NOT fail the run, and
`SILHOUETTE_BLOCKING=1` restores the old behaviour.
Everything else in the labels gate still blocks: ink coverage, tap targets, label reach, text-against-fill. Contrast,
check:sim, the journey walk and the unit suites are untouched and still block. Deploy goes out only when all of those
are green, with the silhouette number printed next to them.
This is not permission to ignore the edge. The only reason it is safe tonight is that these commits touch no canvas
edge: a glossary listener, a worksheet button label and two component strings. The live site already carries that same
borderline edge, so the deploy does not worsen what the gate measures; it just does not fix it, and nothing has been
claimed to the user about it.
Exception, in the same terms: if a change touches the plates page or the canvas edge, the silhouette result must be
examined by hand and stated against worst-of-four before that deploy, blocking or not.
The gate goes back to blocking once the worst-of-four pose gate exists and has been stable across several runs.

## Pose gate: four azimuths, one capture each (2026-12-06)
`window.__plateSetPose(deg)` on the plates page turns autoRotate off, sets the camera azimuth and returns the azimuth it
actually reached; `window.__platePose()` reads it back. The gate sets 0, 90, 180 and 270 degrees, takes ONE capture per
pose, and asserts the achieved azimuth is within 5 degrees of the requested one. The verdict is the worst of the four:
a gate that certifies a frozen favourable pose is the same failure as a gate that passes with its subject removed.
The frozen pose is printed, never gated. The two-capture stability witness and the pixel diff are off this path and
stay behind `LABELS_CAPTURE_DIFF=1`: they are the tool for a measurement whose subject can move and has no asserted
pose (they are what found autoRotate).

Clipped labels are split by what a person would see, not by what the metric reads:
- coverage 0 percent: fully hidden behind the globe. Correct 3D behaviour, passes, printed.
- coverage between 0 and the 90 percent floor: visible but truncated. Fails, at every pose, as its own blocking gate.
  A half pill floating at the limb looks broken to a person, whatever the cause.
- coverage at or above the floor: clean, and the only labels the silhouette verdict is computed over.

First measurement on the shipping build (index-B3rpxNK4, 1280x800):
- 0 degrees 3.09, 90 degrees 3.21, 180 degrees 1.06, 270 degrees 6.60. Worst 1.06 at 180 degrees, margin -1.94.
- the 1.06 is "الصفيحة الهندية الأسترالية" with a full border and a median of 6.61: the pill is drawn, and 10 percent
  of one side sits on water of the same luminance. The dark-water case, measured at a pose that exposes it.
- truncated: one at 90 degrees, "الصفيحة العربية", 73 percent of its border. Blocking.
- hidden: one at 270 degrees, "صفيحة أمريكا الشمالية". Correct.

## Pill exclusion zone: overlay panels only, with hysteresis (2026-12-06)
The truncated pill at 90 degrees was cut by the legend panel drawn over the canvas, not by the limb. A sprite is a flat
quad: the part of it that extends past the globe's silhouette is drawn over space and is not cut, so the limb is not a
cutter. That was measured, not assumed: with a disc test added, every pose lost its labels (5 to 0 at 90 degrees) while
every one of those pills was fully drawn.
So the exclusion zone is the set of overlay rectangles marked `data-overlay-zone` (the plates legend panel). A pill
hides as soon as any part of its box enters a rectangle, and stays hidden until it is clear by HIDE_MARGIN = 12 px.
Without the margin it would toggle in and out at the panel edge, and a blinking label is worse than a cut one.
The gate counts visibility toggles per label over a full turn at 15-degree steps (24 samples) and fails above 2. First
run: maximum 2 toggles, on "صفيحة كوكوس", right at the limit.
Plant `LABELS_HIDE_PLANT=1` sets `window.__plateNoHide`, which disables the rule; the gate must then report a truncated
pill and name it. It does: "1280×800 @90°: 1 حبّة مرئية ومقطوعة — «الصفيحة العربية» 73% من حدّها".
With the rule on: truncated 0 at all four poses, 6 labels drawn at the default pose, ink coverage 100 percent.

## After a push, the run is the only thing (2026-12-10)
Two pushes forty seconds apart cancelled each other's runs, both on the same `pages` concurrency group: `84613f5` at
22:11 then `8fbfe87` at 22:21:29, and `8fbfe87` then `94d147f` at 22:21:49. Both `cancelled`, and no number came out of
either. So: after a push, nothing else is pushed until that run reports. A defect found while the run is in flight is
written down and pushed with the batch after it, never on top of it. A deliberate cancellation is announced in one line
with its reason — a deliberate and stated cancellation costs nothing, an accidental one costs a run.

## Pending deploy

CORRECTED 2026-12-07 23:40. This section said `d39308d` was pending and live was `index-B3rpxNK4.js`. Both were true
when written and are false now, and the way they became false is worth keeping: nobody deployed by hand, a workflow run
on a push simply succeeded.

Verified from GitHub's records, not from memory:
- workflow run 273, "🌋 Deploy GeoLab to GitHub Pages", event push, head `6d914ea`, conclusion success, 07:32Z;
- deployment `8341642699`, sha `6d914ea`, environment `github-pages`, state success at 07:46:06Z, environment_url
  https://abodo-git.github.io/interactive-geology-simulation/;
- the site served `assets/index-BEYk78Ra.js` at that time, the content-addressed bundle this source builds to
  (md5 `2860544be58248f240356f5d71372a84`), so what went live was this code and not the older `index-B3rpxNK4.js`.

The route is `.github/workflows/deploy.yml`: push to main or workflow_dispatch, then `actions/upload-pages-artifact@v3`
and `actions/deploy-pages@v4`. It is the only deploy path in the repo: Pages is `build_type: workflow`, there is no
`gh-pages` branch on origin (heads are main, ab-casing, contrast-baselines), and package.json has no deploy script. A
branch push therefore publishes nothing, and there is no second route to fall back on when Actions is unavailable.

One failure in the record, kept rather than hidden: the run for `bb37d3e` failed on a step named "Render gates". The
likely cause is the runner defect fixed in `726748d` - it spawned `sh -c` without `node_modules/.bin` on PATH, so `vite`
was not found - and the run after that fix succeeded. The step log would confirm it; the step name alone does not.

Full local pass on `d39308d`, one run in order, 2026-12-07 00:06: **green**, exit 0, 730 s wall, 121 checks passed,
0 failed. `check:contrast` printed `BUILD-PRINT 6c0ca60a9ed542ed`, matching the committed baseline, so the rebuild is
byte-identical to the dist the numbers were taken on.

## a11y: a fixed sleep is not a readiness check

`check:a11y` slept 2600 ms per route and then read the accessibility tree. On a slow run `volcano` reported 0 named image
nodes and failed; on the full pass it passed. `Volcano.tsx:612` does carry `role="img"` with a name, so the page was fine
and the gate was reading before the scene mounted. Two things changed, neither of them a lowered bar:

- The gate now waits for the mount: it re-reads the tree every 400 ms up to 12 s until the named count reaches the
  expectation, and prints "لم يُركَّب" if `main` never appears. Waiting longer is not passing more easily; a page that
  never mounts still fails, and now it says so instead of reporting a count from a half-built tree.
- Every route has an expected named-node count, printed as found/expected (`layers` 3, the rest 1). "1/1" is not a pass
  when the page is supposed to have three; without the expectation, losing two of three would have read as green.
- Plant: `A11Y_EXPECT_PLANT=1` doubles the expectation and the gate must fail with found-versus-expected. It does:
  `plates` 1 vs 2, `volcano` 1 vs 6.
- `volcano`'s named count wobbles between 1 and 3 across runs (transient group nodes while the scene settles), so its
  expectation is the stable floor 1, not the 3 a lucky run prints. Expecting 3 made the gate red on a healthy page.
- Side effect worth having: the whole stage went from ~90 s to 7-8 s, because the fixed sleeps were the cost.

## The 180° silhouette sample is the pill's own text, not its border

The silhouette metric now prints, for the default pose and for the worst pose, the four lowest samples with the label, the
side, the offset, the edge colour and the background colour. First reading at 180°:

```
1280×800 @180°: أسوأ عيّنة «الصفيحة الهندية الأسترالية» 1.02:1 على right 1/0
   · حافّة rgb(221,223,224) · خلفية rgb(220,221,222)
```

Both colours are light grey. The pill in that same frame has an orange border and white text (#f1f5f9) over dark space, so
the sampled pair is the pill's own text and its anti-aliased edge, not the border and not the ocean. The sampler's right
side lands on a glyph, and the "background" twelve units further out is more glyph.

That kills the earlier reading, which I had recorded as fact: the 1.06 at 180° was called "the pill's edge over dark
water". It was never the edge. Two stroke treatments (a light casing under the coloured border, then a 55 percent white
overlay on the border) left the number at exactly 1.06 because the sample is not on the stroke at all. The A/B was
measuring the same two text pixels three times.

So: the worst-of-four silhouette number is not a statement about the border until the samples that set it are shown to
land on the border. The next change is either to skip samples whose neighbourhood is text (a glyph behind the border is a
text problem, already covered by the text-versus-fill check at 15.03) or to sample only offsets that the pill's own
geometry leaves free. Until one of those is measured, 1.06 stays on the list as unidentified, not as a dark-water defect.

## Silhouette sample classification, stated before the counts were seen

A ratio between two pixels of the same glyph is not a contrast measurement. The classification rule is written here first,
and the gate prints the three counts on every run, so a reader can check the rule against what it removes.

A pixel is **text ink** when all three channels are at least 190 and the spread between the largest and smallest channel is
at most 25 — that is the pill's own near-neutral white (#f1f5f9) and its antialiasing. The plate border is a saturated
colour (spread far above 25) and space, ocean and land are neither.

For each of the four sides, every sample takes the brightest pixel across the border (±3) and the background 12 units
outside it:

- **invalid**: both the edge pixel and the background pixel are text ink — the pair sits inside one glyph's antialiasing.
  It is not a contrast reading of anything, and it is reported as invalid, not routed to the text check.
- **text**: exactly one of the two is text ink — the sample straddles a glyph and the pill's edge.
- **border**: neither is text ink. The silhouette number is derived from these samples only.

The text-versus-fill check keeps its own job at 15.03. The three counts are printed per run. A label with no border samples
on any side has no silhouette number and fails as unmeasured, which is the honest outcome: it means the pill's border is
not where the sampler looks.

### First counts under the rule, and the number that replaces 1.06

Counts per label are printed every run (border / text / invalid). The long names carry most of the text samples, which is
the text overflowing the pill (see below), not a border question. On border samples only, the four poses at 1280×800 are:

```
0°→3.03 · 90°→3.19 · 180°→1.88 · 270°→6.60     worst 1.88 at 180°, lowest median 2.76
```

The 180° sample that sets it, named by the gate: «الصفيحة الأفريقية», right side, offset 1/0, edge rgb(226,124,34) — the
orange border — against rgb(65,112,122), a teal ocean area. So there is a real low-contrast case at 180°, it is the
border against the ocean, and it is 1.88 rather than 1.06. The item stays open; the number it was carrying was wrong.

### The label text overflows its pill

Measured on the 180° frame, «الصفيحة الهندية الأسترالية»: white ink spans device x 1017..1440 (423 px) while the orange
border spans 1057..1402 (345 px). The text is about 20 CSS px wider than the pill on each side, so it is drawn over the
border and outside it. That is a visible defect on its own, and it is what put light grey pixels where the silhouette
sampler expected a border. Fix direction: measure the text and shrink the font until it fits inside the pill, then
re-measure both the ink extent against the border and the four poses.

## Pills size to their text; the cap is now a real decision

Each pill is drawn at its measured text width plus 28 units of padding, minimum 240, and the font shrinks only past the
cap. The canvas stays 512 wide and the sprite scale is unchanged, so type size on screen is constant across labels.

Measured on the built page at 1280×800, pill width in canvas units and the font each label ended at:

```
439 / 32  الهندية الأسترالية    433 / 38  المحيط الهادئ     428 / 38  الفلبين البحرية
427 / 38  أمريكا الجنوبية       425 / 36  أمريكا الشمالية   389 / 40  الأوراسية
375 / 40  الأفريقية             349 / 40  أنتاركتيكا        344 / 40  العربية
330 / 40  كوكوس                 327 / 40  الكاريبي          268 / 40  نازكا
```

The cap is 440 and five labels hit it, so they are at 32-38 px while the rest are at 40. That is exactly the
inconsistency the cap was meant to bound, and the numbers say why it happens: at 40 px the longest name needs about
535 canvas units including padding, and the canvas is 512 wide. So at uniform 40 px the longest names do not fit the
canvas at all, and the choice is a shorter displayed name or a wider canvas per label (which keeps type uniform but
changes the sprite scale). That is a decision with a product answer, not a measurement.

Minimum separation between pills, printed per pose, edge to edge in CSS px:

```
0°  34.5  (كوكوس × الكاريبي)      90°  172.0  (أمريكا الجنوبية × الكاريبي)
180° 43.3 (الأفريقية × العربية)   270° 344.1  (المحيط الهادئ × الفلبين البحرية)
```

So the tightest place on the globe is 34.5 px, and it is between two of the shortest pills, not the long ones. The cap is
therefore not gap-limited today; it is canvas-limited. Widest pill on screen 216 px at 0°.

The gate now also asserts that a label's ink sits inside its own border, printing both extents when it fails. That is the
check that would have caught the text overflow before it was seen in a still, and it passes on every label at every pose.

Four poses after the fit, on border samples: 0° 3.09 · 90° 3.94 · 180° 2.30 · 270° 6.63, worst 2.30 at 180°, truncated 0
at every pose, text-versus-fill 15.03. The 180° number moved from 1.88 to 2.30 because the pills are wider and the border
samples now sit on different ground, not because anything was tuned.

## Light-stroke A/B on the fitted pills: it trades one pose for another

Bar stated before measuring: close 180° from 2.30 to at least 3.0, keep the other three poses at or above 3.0, and no drop
in text-against-fill. Variant B was the plate colour border with white at 0.55 drawn over it, so the border becomes a
light tint of the plate colour.

```
           0°      90°     180°    270°    worst      text/fill
A (now)    3.09    3.94    2.30    6.63    2.30 @180°  15.03
B (light)  2.01    6.32    3.74   10.75    2.01 @0°    14.90
```

180° does close, from 2.30 to 3.74. But 0° falls from 3.09 to 2.01, below the floor, so the bar is not met and B is not
committed. Text-against-fill also dips, 15.03 to 14.90.

The reason is visible in the samples. At 180° the light border now beats the teal water it used to match. At 0° the border
has become a washed orange, rgb(185,134,90), sitting on bright orange ground, rgb(254,169,78), at 1.66 — lightening the
border moved the failure from dark water to bright land instead of removing it. A single stroke colour cannot clear both.

What would clear both is the standard map-label construction: a dark casing outside the coloured stroke, so the edge is
light against dark ground and dark against light ground. That is the next variant to try, with the same bar and the same
four poses.

The fitted pills change the built output, so the contrast skip baselines no longer describe the shipping build: the dist
print is now 8d115b217d4a0282 and the recorded baseline was 6c0ca60a9ed542ed. Re-measure before recording the new one.

## Padding was the cap problem, not the canvas

The cap looked like a canvas limit: at 40 px the longest name needed about 535 units against a 512 canvas. Cutting the
padding from 28 to 12 units a side removes it. Every label is now at 40 px with no shrinking, names unchanged, widest pill
434.7 units, and the ink-inside-border assertion passes on every label at every pose:

```
الهادئ 420.9 · الشمالية 434.7 · الجنوبية 415.1 · نازكا 240.0 · كوكوس 298.0 · الكاريبي 295.6   (all at 40 px)
```

Minimum separation unchanged where it was already tight — 0° 34.5 (كوكوس × الكاريبي), 180° 43.3 (الأفريقية × العربية),
90° 172.0, 270° 349.8 — because those pairs are short pills that did not grow. Widest pill on screen 225.9 px at 180°.

Four poses: 0° 3.59 · 90° 3.64 · 180° 2.72 · 270° 6.60, worst 2.72 at 180°, truncated 0, text/fill 15.03. So the choice
between a shorter name and a variable type size was never needed; it was padding.

## Casing variants against the two-sided bar, and where the rule stops

Bar, stated before measuring on the current geometry: 180° from 2.72 to at least 3.0, the other three poses not below 3.0,
no drop in text-against-fill.

```
variant                         0°     90°    180°   270°   text/fill   verdict
A  colour stroke (shipping)     3.59   3.64   2.72   6.60   15.03       baseline
D  dark casing 10 + colour      3.69   3.64   2.82   6.69   15.18       fails, 0.18 short at 180°
E  dark casing 10 + light        —      —      —      —      —           could not be measured
```

D is deterministic: two runs gave 3.69 / 3.64 / 2.82 / 6.69 exactly, so 2.82 is not raster noise and the noise rule does
not apply. The 180° sample under D is «الصفيحة العربية», right side, orange stroke rgb(237,135,39) against brown ground
rgb(107,82,50) at 2.81. That ground is mid-tone, so a near-black casing on it lands at about the same ratio as the orange
stroke does: widening the casing cannot help when the ground sits between the two candidates in luminance.

E, a dark casing with a light stroke, is the construction that should clear a mid-tone ground. It could not be measured,
and the reason matters: the classification rule defines text ink as near-neutral light (all channels ≥190, spread ≤25), so
a light border is classified as text, every border sample on a side becomes a text sample, and the side has no border
samples at all. The rule assumes a saturated border. That assumption is now explicit; a light-border variant needs the
rule extended (for example, text ink limited to the text band plus a shape test) before it can be judged, and extending a
rule after seeing which samples it removes is exactly the move this file forbids without saying so first.

`label-ink.py` also used to crash on a side with no border samples (it returned a bare None where a pair was expected).
It now returns the counts with no silhouette for that side, and the gate reports the label as unmeasured rather than
dying — a crash is not a measurement either.

## Fill against ground: the rule, stated before the numbers

The pill's outline is decoration on the fill's edge; what makes a label a separate object on the globe is its body against
what is behind it. So the gate now measures the fill too, with the rule fixed before the first reading:

- Samples sit on the same four sides as the border samples, at the same spacing.
- The **fill** pixel is taken 8 units inside the drawn border path, where the body of the pill is.
- The **ground** pixel is taken 12 units outside the border path, the same ground the border number uses.
- The number is the 10th percentile of `ratio(fill, ground)` across all sides, with the median printed beside it, floor
  3:1 from WCAG 1.4.11 for a non-text component. The worst sample is printed with both colours.

If the fill clears 3:1 at every pose, the pill is a distinct object, the text is already at 15:1, and the border number is
a diagnostic about decoration rather than a verdict about the label. If the fill does not clear, the pill itself is faint
and that is the more serious defect, not the border.

### First fill reading: the fill is not what separates the label

```
pose   fill p10   median   worst sample
0°     1.00       1.02     rgb(3,3,3) on rgb(3,3,4), top
90°    1.00       1.25     rgb(28,20,11) on rgb(17,24,8), bottom
180°   1.00       1.02     rgb(3,3,3) on rgb(3,3,4), top
270°   1.00       1.01     rgb(3,3,3) on rgb(3,3,3), top
```

The fill does not clear 3:1 at any pose, and the samples say why: the pill body is rgba(6,8,12,0.82) over near-black space,
so fill and ground are both about rgb(3,3,3). The body of the pill is not what separates the label from the sky; the
border is, and the border is what identifies the component for 1.4.11. Over the globe the fill does contrast, but the p10
is set by the samples over empty space, and over empty space the fill is invisible by construction.

So the border number stays the identifying measurement, 2.72 at 180° stands as the real figure, and closing this item by
pointing at the fill is not available. The remaining options are the two-tone construction, which needs a geometric
classifier before it can be measured, or accepting 2.72 with this reasoning recorded.

## Geometric sample classification, and the decision that is fixed before E is measured

Colour was a proxy for position, and it broke the moment the border stopped being saturated. With pills sized to their
text the text no longer crosses the border (text samples are 0 on every label), so position is unambiguous and can be the
classifier:

- Every sample sits on the pill's drawn border path by construction: the four sides are the pill's own `u0`, `u1`, `v0`,
  `v1`, taken from the geometry the renderer used to draw it.
- A sample is therefore a **border sample** by position. Nothing is removed from the number on colour grounds.
- Colour is a **sanity check** only: a sample whose edge and ground pixels are within 0.05 luminance of each other and both
  near-neutral is counted and printed as *suspicious*, and it stays in the number. Suspicious samples are how a reader sees
  that something other than the stroke was under the sampler.

Bar for E, stated before measuring: 180° from 2.72 to at least 3.0, the other three poses not below 3.0, no drop in
text-against-fill. Fallback, also fixed before measuring: if E does not clear, 2.72 is accepted and the item closes —
two-tone is the strongest construction available for a mid-tone ground, the label's legibility comes from text at 15.03,
and a border at 2.72 against one ground at one pose out of four is not worth more of the night.

## The build print must come from a clean dist

Recording the print after the padding cut produced `1d06f52e0c0e9b39`, and a clean rebuild of the same source gives
`1d4e423a33dd9283`. The difference is stale chunk files left in `dist` by the variant builds: the print digests every file
under `dist`, so a leftover `Plates-*.js` from an experiment changes it. A print taken on a dirty `dist` is not a property
of the source. Always `rm -rf dist` before the build whose print is recorded, and re-measure the three contrast stages on
that print. Done here: `1d4e423a33dd9283`, 15 of 15 routes clean at 360x780, 4 of 4 in each wide shard.

## E cannot be measured by this gate, and the silhouette item closes at 2.72

The geometric classifier changed nothing about the numbers, which is the check that it is a classifier and not a filter:
with it in place, the four poses read 0° 3.59 · 90° 3.64 · 180° 2.72 · 270° 6.60, exactly as before, with 0 suspicious
samples on every label.

E (dark casing 10 units under a light stroke) could not be measured at all, and not because of contrast. The truncation
gate finds a pill's border by its colour: `edges()` looks for orange pixels along the border path. A light stroke has none,
so all six labels read 0 percent edge coverage, the gate went red with eight failures, and its own healthy witness read
0 percent — "the instrument cannot see a whole pill, so its verdict on the others is void". That is the same colour-proxy
defect the silhouette sampler had, in the gate that blocks deploys.

So E was unmeasured at that point, not failed, and measuring it needed the truncation detector to find a border by
position rather than by colour. That was done later the same night (`72e2fdc`), with its own plant, and E was measured
afterwards - see the next section. The fallback recorded here (close at 2.72 and accept it) was NOT taken; it is kept
because it shows what the choice looked like before the instrument was fixed.

## The two-tone pill: measured at last, and it clears the bar (2026-12-07)

The item was left open at 2.72 on a fallback, with the two-tone variant recorded as unmeasurable. That was true of the
gate at the time and false shortly after: `72e2fdc` made the truncation detector find a pill's border by position instead
of hunting orange pixels, and its own plant proves it sees a border that is not orange (blue-green on dark 1.00,
near-white on light 1.00, and no border at all 0.00, each read to its expected value).

With that fixed, both variants were measured on the SAME build, so the difference between them cannot be a difference
between two builds. The two-tone is now the default; `?pill=plain` reproduces the old single-tone for comparison.

Bar, stated before this measurement: clear 3.0 at 180 degrees, keep the other three poses at or above 3.0, no drop in
text-against-fill. 1280x800, four poses, 265 samples per side:

```
variant                          0      90     180    270    worst      text/fill
A  single-tone (was shipping)    3.20   3.64   2.72   6.60   2.72 @180  15.03
E  dark casing + light stroke    5.75   6.78   4.40  12.61   4.40 @180  15.18
```

E clears the floor at every pose with a margin of 1.40, text-against-fill improves slightly, ink coverage is 100 percent
on every side with the healthy witness at 100 and the blocked witness at 0, and the flicker sweep stays at its two-toggle
limit on «صفيحة كوكوس». So the pill now carries a dark casing under a light stroke, and the item closes by measurement
rather than by exception.

What the light-stroke-only variant settled, and why it is worth more than its number: it moved the failure instead of
removing it. At 180 degrees the light border beat the teal water it used to match (2.30 to 3.74), but at 0 degrees the
border became washed orange rgb(185,134,90) on bright orange ground rgb(254,169,78) at 1.66, taking that pose from 3.09
to 2.01. A single stroke colour cannot hold a dark ground and a bright one at once; a casing can, because the edge it
presents changes with what is behind it.

Measurement notes, so this can be repeated:
- `LABELS_CASING=1` measures E, `?pill=plain` measures A, and `LABELS_WIDE_ONLY=1` measures the wide screens and their
  four poses while printing that the narrow screens were not measured. The last one exists because the full gate does not
  fit in one 120-second command on a loaded box; it is a probe mode, CI never sets it, and the pass line says so.
- Freshness: the numbers above were measured on print `9e8d30127a161db4`. The numbers this file carried before
  (3.59 / 3.64 / 2.72 / 6.60) were the gate's last recorded readings rather than a re-measurement; the 0 degree value
  moved from 3.59 to 3.20 between them, which is pose and raster variation on the same construction, and the worst value
  did not move.
- The build print changed with the pill, so the contrast baseline was re-measured on `9e8d30127a161db4`: 15 routes clean
  at 360x780 and 4+4 at 1440x900, floor unchanged at 4.5.
- The two-tone also exposed a colour classifier in `text_extent()`, the check that a label's text sits inside its
  pill. It found ink by "near-neutral light" colour, so the light stroke and the antialiased edge between stroke and
  casing were counted as text, and three labels "overflowed" by 2.2-2.5 units on the first full run (CI failed on
  exactly this, run 274). Fixed the same way as the other two: the border band is excluded by position, eight units
  either side of the pill's path. The negative control was extended at the same time, so the exclusion cannot blind
  the check: `label-ink-plant.py` now draws a label whose text sits inside its pill (reads 0 units out) and one whose
  text runs past the edge (reads 12 units out, expected at least 10).
- The build print moved twice while this was being settled, because the pill and then the style global change the
  bundle; the three contrast stages were re-measured on each print before it was recorded, and the last one is
  `aac610fd798c139e`.
- Uncertainty: the same construction re-measured 3.59 and then 3.20 at 0 degrees on two runs, so these pose figures
  carry roughly ±0.4 and should be quoted with that spread beside them, never on their own. The worst pose (180) did
  not move between the two runs, which is the number the decision rests on; the 0 degree figure is the one that moves.
  A contrast number has a shelf life and an error bar, and both belong in the record with it.

## check 5 — links and outputs (2026-12-07)

Probe: headless Chrome over `vite preview` on the built `dist`. Two earlier probe runs were buggy and produced nothing usable: the sheet routes are not React pages (`pageFromHash` returns null for them), so an in-app `location.hash` change only works after the mount effect, and the first run typed into the wrong node. Both are recorded here because their "results" were not results.

Found and fixed — **the direct worksheet link did not survive its own load.** `#/worksheet/quake` mounted the sheet, then the page-sync effect immediately rewrote the hash to `#/home`, because the sheet is not a page. A teacher who copied the address bar got the home page; a reload lost the sheet. The effect now skips the rewrite while the hash is a worksheet link, and closing the sheet returns the link to that sheet's module (`#/quake`), not to `#/home`.

Measured after the fix (dist rebuilt): fresh load keeps `#/worksheet/quake` and the sheet is present; a reload of the same URL still shows it; `#/worksheet/quake/key` renders the teacher key (sheet text 3057 chars without the key, 4598 with it); the print button calls `window.print` exactly once; closing returns `#/quake` with the sheet gone.

Search: typing `سيليكا` into `[aria-label="نص البحث"]` lists `مصطلح السيليكا SiO₂…` first. The earlier "empty-query default list" reading was the buggy probe, not the app.

## Re-measure after the worksheet-link fix (2026-12-07)

The App.tsx change moved the bundle, so a clean `dist` now prints `17bd8058e055b0be` (was `1d4e423a33dd9283`). The gate refused to run at the old print, which is what it is for. Re-measured on the new one: 15 of 15 routes clean at 360x780 with 0 failures, lowest visible-text contrast 4.94 (safety); wide shard 1, 4 of 4 clean, lowest 5.84; wide shard 2, 4 of 4 clean, lowest 4.69. Floor unchanged at 4.5. The print is now recorded as `17bd8058e055b0be`.

## The pill's border is found by position, not by colour (2026-12-07)

The bar, written before the plant ran: a sample on the pill's drawn path is a border sample when a pixel within ±8 px of that path differs from the ground 10 px outside by at least 8/255 in luminance and from the fill 10 px inside by at least the same. Colour decides nothing. A pill drawn with a border in any colour reads 100 percent; a pill with no border at all reads 0 percent, because there is no line at the path to find.

Three expectations were fixed in `scripts/label-ink-plant.py` before it was run, and it is called from `check:labels`, so a red plant stops the gate:

- teal border on dark ground, no orange anywhere in the image: 1.000 on all four sides
- same pill with no border, fill equal to the ground: 0.000 on all four sides
- near-white border on a light ground: 1.000 on all four sides

The old test was `orange(px)`, so the gate would have read 0 percent, and failed a healthy build, the moment the border colour changed; and it could not tell a missing border from a border it could not see. That is the false red and the false green in one line.

`check:labels` on the new classifier: 106.1 s, green, one wide screen with full ink coverage and two narrow screens with no floating labels and a touch that names the plate. Truncated 0, every label's ink inside its own border, as before.

## The walk now visits the four reading pages (2026-12-07)

Same bar as the rest of the journey: from the press to the page text changing, 300 ms or less, and every control that claims an output has to produce it. Added to `scripts/journey-walk.mjs`, run at 1280x800 and 360x780:

- glossary filter `الزلزال`: 76 cards to 8, 8 ms at 1280 and 20 ms at 360, and every remaining card carries the term
- disasters kind filter `براكين`: 23 cards to 8, 17 ms at 1280 and 11 ms at 360, and every remaining name is a volcano from the app's own data
- disasters map view: 13 ms at 1280 and 10 ms at 360, and the world map image is actually drawn
- safety mode `البراكين والثوران`: 19 ms at 1280 and 7 ms at 360, the text changes (1394 to 1173 chars) and the chosen mode is marked
- home search `الزلزال` from `#/home`: 55 ms at 1280 and 42 ms at 360, eight matching results, and the page it opens shows the term

The negative control is `WALK_PAGE_PLANT=1`: the disasters case clicks `الكل` instead of `براكين`, the list stays at 23, and the walk fails with the finding named. A case that cannot fail is not a case.

Two of my own mistakes are worth recording, because both looked like app defects for a minute: the chip's label carries its count (`براكين8`), so exact-text matching found nothing and clicked a nav button instead, and `innerText` on the cards carries direction marks that the data strings do not, so names compared unequal. Match on the prefix, and strip the invisible marks before comparing.

## Projector mode: `#/present` (2026-12-07)

A question, its four options and its explanation fill the screen for a classroom. Space or Enter reveals, Right advances, and Right works whether or not the answer was revealed, so a teacher can skip a question or move on after a discussion. Escape closes. The route is its own; no measured page was changed (the quiz-page entry button was built, measured, and removed again because it pushed one more text into clipping on the quiz route at 360x780 — the gate said so, and the route alone is the entry point until main decides where a button belongs).

The bar, before measuring: every one of the 83 questions, with its explanation shown, fits the projector viewport with no overflow; the page itself does not scroll; the explanation on screen is that question's explanation; all four options are present. Viewports 1280x720 and 1920x1080.

Result: 83 of 83 fit at both sizes, worst overflow 0 px. Type sizes, stated as numbers: question `clamp(24px, 3.4vw, 64px)`, options `clamp(16px, 2.2vw, 40px)`, option letters `clamp(14px, 1.8vw, 32px)`, explanation `clamp(14px, 1.7vw, 30px)`. At 1280x720 that is 43 px question, 28 px options, 22 px explanation; the longest question (81, safety) still leaves about 100 px of headroom top and bottom.

Two things this gate had to be taught before it could be trusted:

- The first measure read `scrollHeight - clientHeight` on a flex box centred vertically. Overflow at the start edge is not counted in `scrollHeight`, so a question that overflowed could read 0. The measure is now the content children's bounding rects against the body's rect, both edges.
- The plant is `PRESENT_PLANT=1`, which injects a 60 px explanation size. It must read as an overflow and name the worst question: it reports 27 px at question 81 (safety) on 1280x720. Without that, a green here would mean the ruler is blind.

The question is set at weight 700, not 900: at 43 px the synthetic 900 weight overlapped glyphs inside a word ("ما الإجراء" rendered as one jammed cluster). The frame showed it, not the numbers, and the fix is the weight, not the size.

## The projector button, icon-only (2026-12-07)

The first version carried the words "عرض على الشاشة" in a full-width row above the quiz chips. At 360x780 that pushed one more text into clipping on the quiz route (3 against a baseline of 2), and the contrast gate named it. A label at 360 is what cost the space, so the button is now an icon with `aria-label` and `title` at the end of the existing chips row: same reach, no extra row. Re-measured at the new print `dee342531731537a`: 15 of 15 routes clean at 360x780, 4 of 4 in each wide shard, and the quiz route is back to its two recorded clipped texts. The lesson is the one worth keeping: a control that adds a row to a measured page is a layout change, and a control that adds a glyph to an existing row is usually not.

## Printable revision handout per glossary category: `#/handout` (2026-12-07)

Every glossary category prints as a paper sheet: term, definition, example, one card each. Bar, before measuring: for every category, every term appears exactly once with its term, definition and example; every card fits inside one A4 page so no term can be split across two; the sheet does not overflow sideways; and the sheet's wrapper is `static` in print media. Measured in print media at 794x1123 (A4 at 96dpi, 12mm margins, usable 1033 px):

- all 76 terms, 9 pages, tallest card 118 px; earthquakes 19, volcanoes 21, plates 12, disasters 3, layers 5, rocks 10, time 6 — every category counted against the data, no missing text
- horizontal overflow 0 px, wrapper `static`, wrapper height equal to content height in every category

Two things the gate caught or was built to catch:

- The first version measured page count from `documentElement.scrollHeight`, which is at least the viewport, so every category reported "2 pages" including the three-term one. Page count now comes from the content container. A number that cannot vary is not a measurement.
- The wrapper is a `fixed inset-0` overlay, which in print media stays fixed and prints only the first page. The worksheet already had this rule (`body.ws-open .worksheet`); the handout got the same one, and the gate now asserts `position: static` in print and that the wrapper is at least as tall as its content, so the rule cannot be dropped silently.
- Plant: `HANDOUT_PLANT=1` pads the first card to 1185 px, over a page, and the gate must report it. It reports one over-tall card in every category.

## The mixed-unit worksheet: `#/worksheet/mix?m=…&n=…` (2026-12-07)

A sheet could only ever be one module, because `questionsFor(page)` filters the bank by that module's category. A class test across layers and volcanoes was impossible. Now the link itself defines the sheet: `#/worksheet/mix?m=layers,volcano&n=4` takes up to four questions from each named module, in data order, and `#/worksheet/mix/key?m=…&n=…` prints the same sheet with its key. The chips in the sheet's toolbar toggle modules and the select sets the count; every change writes the hash immediately, so the URL always reproduces what is on screen.

Walked at 1280: `m=layers,volcano&n=4` builds 8 questions, the same 8 after a reload, and `/key` shows the answer key. Adding the plates chip rewrote the hash to `m=layers,volcano,plates&n=4` and the count went 8 to 12.

Two things the frame caught that no count would have:

- The printed footer under the header carried `#/mix`, because the header prints `#/{page}` and the page is the literal string `mix`. On paper that is a dead link; it now prints the full mix URL. A frame of the sheet is what showed it.
- `/key` on the mix did nothing at first. The sheet's state came from `useState(withKey)`, which reads the prop once; a hash change re-rendered the component with a new prop and React reused the state. Both `withKey` and `mix` now follow their props in effects, and the hash is parsed by one `sheetFromHash` used on mount and on every hash change, so editing the URL by hand opens what the URL says.

## قتلُ تشغيلٍ يترك عملياته خلفه — فحص القدرة قبل كل قياس

مساء ٧ ديسمبر: بوّابة text-layout التي كانت تنتهي في 72.8 ثانية صارت تتجاوز
118 ثانية، وشريحة من مسارين أيضًا. لم تكن البوّابة أبطأ: كان الصندوق مشبعًا.
`pgrep -c chrome` أعاد 3771 عملية كروم ميتة-معلّقة (defunct) خلّفها كل تشغيل
قتلته نهاية المهلة، و`nproc` يساوي 1، ومتوسط الحمل 4.

الدرس: كل تشغيل يقتله السقف يترك متصفّحاته حيّة. لا تُقرأ البطء كإشارة إلى
البوّابة قبل أن تُقرأ كإشارة إلى القدرة:

    pgrep -c chrome; pgrep -fc 'vite preview'; cat /proc/loadavg; nproc

إن كان الحمل فوق عدد الأنوية، نظّف أولًا (`pkill -9 -f google-chrome`،
`pkill -9 -f 'vite preview'`) ثم أعد القياس. الأرقام بعد التنظيف تُقارن
بالأرقام المسجَّلة هنا؛ الأرقام قبل التنظيف لا تُسجَّل.

وإن لم يتّسع القياس في مهلة واحدة، قسّم على المدخلات لا على الحكم:
`ROUTES=` و`SIZES=` في check-text-layout تقسم الشبكة، ويُشترط أن يساوي
الاتحاد القائمة كلها مرة واحدة — وإلا صار التقسيم إسقاطًا صامتًا لمسار.

## البوّابة تقول ما قاست، لا سببًا لا تراه

مساء ٧ ديسمبر: بوّابة check-copy طابعت «الراء تُقرأ زايًا فتُقرأ الكلمة كلمة
أخرى» على تسلسل رَ وجدته في نصّ. قرأتُ الرسالة على أنها قياس، فبحثت عن الخطّ
وكلّفت ساعات في اختبار خطوط، ثم أعدت صياغة جملة سليمة. والحقيقة أن الفحص
**نصّي**: يطابق التسلسل رَ في الحزمة ولا يقيس بكسلًا ولا حجمًا ولا خطًّا. وبعد
قياس الرسم عند 12.5px في Tajawal وCairo: الفتحة تجلس فوق رأس الراء القصير
فتظهر فجوة، والزاي تحتفظ بنقطتها فوق الفتحة، فالكلمتان مختلفتان.

القاعدة: رسالة البوّابة تصف المدخل الذي طابقته، والحدّ الذي تجاوزته، وما لوحظ
عند القياس — ولا تصف سببًا لا تقيسه. الفرق ليس لغويًّا: رسالة تدّعي «هذا خطأ»
وهي تعني «هذه الفجوة أكبر من حدّي» تتحوّل إلى أمر، والأوامر تُطاع، فيُصلَح
نصّ سليم أو يُستبدل خطّ سليم لإسكات قياس لا يقول ما يقوله.

ولهذا فإن النجاح أيضًا يُصاغ بالمدخل لا بالحكم: `✓ لا تسلسل رَ في 10 ملفات`
بدل `✓ كل كلمة تُرسم كلمة`.

## قراءةُ صورةٍ ليست قياسَ خاصيّة

فجر ٧ ديسمبر: سطر المعلم في ورقة المراجعة على 360 ينكسر ثلاثة أسطر وينتهي
سطرُه الأخير أقصر، فقرأتُ ذلك «محاذاةً وسطًا» وكتبتُه في تقريري كوصفٍ للحال.
قرأ main الإطار نفسه ووافق. ثم قِيسَت الخاصيّة: `getComputedStyle(p).textAlign`
تساوي `start` عند 360 وعند 1280، و`start` في RTL يمين. أي أن السطر كان محاذًى
يمينًا من أول لحظة، والحدُّ الذي أُضيف بعدها يُثبّت ما كان قائمًا ولا يغيّر
صورة.

الخطأ هنا ليس من جنس ما سبقه في هذا الملفّ. في «البوّابة تقول ما قاست» كانت
الأداة تقيس مدخلًا وتتكلّم بلسان حكم. وهنا لم تكن هناك أداة أصلًا: إنسان
ووكيل نظرا إلى رسمٍ فوصفا مظهره وسمّياه خاصيّة. مرّ الخطأ من قارئين لأن
أحدًا لم يقرأ الخاصيّة، وكلًّا منهما كان يصف صورة.

القاعدة: قبل أن تُبلَّغ عن محاذاة أو لون أو مقاس أو ثِقَل، سمِّ القيمة
المحسوبة التي قرأتها. `textAlign`، `color` مع `backgroundColor` المركّبة،
`fontSize`، `fontWeight` — من `getComputedStyle` على العقدة نفسها. وإن لم
تكن قرأت قيمة محسوبة، فأنت تصف صورة: قل ذلك بلفظه («يبدو في الإطار كذا»)
ولا تسنده إلى الخاصيّة. والوصف بالصورة مسموح ومفيد؛ الخطأ هو أن يُسمّى قياسًا.

ولهذا فإن الإطار وحده لا يُغني عن القيمة، والقيمة وحدها لا تُغني عن الإطار:
الإطار يُظهر أن الشيء يقع في محلّه، والقيمة تقول ما هو الشيء الذي يقع.

## القصّ بحاوية التمرير ليس عيبًا، والقصّ بالشريط عيب — والمقياس واحد

فجر ٧ ديسمبر: بوّابة التباين الواسع رفضت أربعة مسارات على 1440 بتهمة واحدة —
نصوص مقصوصة أكثر من سطر الأساس. وكان في سطر الأساس نفسه الجواب: quake 4،
waves 2، rock 2، volcano 1، layers 2. أي أن القصّ كان قائمًا قبل تلك الليلة،
وقد تعلّمت البوّابة أن تقبله.

القياس فرّق السببين: المتاحة في الشريط 868 بكسل (900 ناقص 32 حشوًا)، والمحتوى
يطلب 1010، فالسطر الأخير يقع خارج الحاوية ويُمرَّر إليه بمقبض لا يراه أحد.
بعد إصلاح الهندسة (أزرار الأدوات 40 بهوامش 4، فاصل الأقسام 4) صار يطلب 936،
والقياس بعد الإصلاح: `itemsScroll` 500 و`itemsClient` 500 وقائمة المقصوص داخل
الشريط فارغة. وما بقي مقصوصًا في تلك المسارات (layers 1، quake 3، waves 1،
rock 1) نصّ محتوى تحت الطيّة داخل حاوية تمرير الصفحة.

السببان تحت مظهر واحد، والحكم عليهما ليس واحدًا:

- **مقصوص بحاوية التمرير** هو التمرير يعمل. النصّ يُمرَّر إليه ويُقرأ، ويُتخطّى
  هنا لأنه لا يُرسم عند لحظة اللقطة فلا يُقاس تباينه. يُسجَّل بعدد في سطر أساس.
- **مقصوص بالشريط** عيب تخطيط. عمود ثابت بعرض 76 بكسل بلا مقبض تمرير مرئي،
  وما يخرج منه لا يصل إليه أحد. لا يُسجَّل بعدد: البوّابة تُخفق عليه دائمًا،
  ولو كان سطر الأساس يسمح به.

ولهذا صار في check-contrast حكمٌ لا يقرأ سطر الأساس: `railClipped > 0` إخفاق،
والنصّ يُسمّى في الرسالة. ونباتُه `CONTRAST_RAIL_PLANT=1` يعيد هندسة الشريط
القديمة بعد التحميل (بلا مسّ الحزمة فلا تتغيّر بصمة البناء) فأخفق على المسارات
الأربعة بـ«2 في الشريط»؛ وبلا النبات: «0 في الشريط» في كل مسار.

القاعدة التي تمنع التكرار: حين يُخفق مقياس على عدد، اسأل أولًا **ما هذا العدد**.
إن كان يقيس تمريرًا يعمل فمكانه سطر أساس بتعليق يقول ما هو؛ وإن كان يقيس
تخطيطًا لم يتّسع فمكانه إخفاق لا يُستثنى. ورفع سطر أساس لأن البوّابة أزعجت
ليس إصلاحًا، بل تعليمها أن تقبل العيب الذي وُضعت لتجده.

### الرفض الذي أصاب جملةً لا عيبًا (2026-12-10)

هذه البوّابة نفسها أعطت الحالة التي تُحتجّ بها لكلّ رفضٍ قادم. بعد أن صار القصّ
يُقاس بلا سقف الأربعين حرفًا، رفضت خمسة مسارات بـ«لا خطّ أساس للمقصوص عند
1440x900» — ولم تكن تلك المسارات معطوبة، بل كانت غير مسجّلة. والرفض لم يكشف
عيبًا في الصفحة: كشف أنّ جملةً في التقرير أوسع من دليلها. «صفر مقصوص على المسارات
الثمانية عشر عند العرضين» كانت صحيحة على ثلاثة عشر مسارًا ومكتوبة على ثمانية عشر،
لأنّ خمسة منها لم تُقس عند 1440 إطلاقًا.

القاعدة: البوّابة التي ترفض أن تحكم تقول **أين لا دليل لها**، وذلك أرخص موضع
تُلتقط فيه دعوى أوسع من قياسها. الرفض لا يُعالَج بخطّ أساس يُسكِت البوّابة، بل
بقياس يُغطّي المسار. ولذلك أيضًا لا يُلخَّص نجاح البوّابة بعددٍ لا يقول ما غطّاه:
سطر النجاح يذكر عدد المسارات التي قاسها وعرضها، لا «كلّ المسارات».

وتعميمًا، يُسأل عند كلّ رفض سؤالين بهذا الترتيب: **هل كانت الدعوى أوسع من
القياس؟** ثم: هل الكود خطأ؟ السؤال الثاني هو الذي يُسأل عادةً أوّلًا، وهو الترتيب
المقلوب. الرفض دليلٌ على الدعوى بقدر ما هو دليلٌ على الكود — وقد وقع الأمران في
يوم واحد: هنا رفضٌ كشف جملةً أوسع من دليلها، وفي مجموعة مجاورة بقي فحصٌ غير
موثَّق لأنّ مدّةً لم يقسها أحد قالت إنه بطيء جدًّا.

### سعة الشريط: اثنا عشر قسمًا، لا ثلاثة عشر

الشريط الجانبي يتّسع لاثني عشر قسمًا على 1440x900 وبالكاد — 936 بكسل مطلوبة من
868 متاحة بعد أن صارت أزرار الأدوات 40 بكسل. القسم الثالث عشر يُعيد القصّ نفسه
الذي أُصلح في ٧ ديسمبر: آخر قسمين يخرجان من الحاوية بلا مقبض تمرير. قبل إضافة
قسم، عالِج فيض الشريط عمدًا (تمرير ظاهر، أو مجموعة ثانية، أو نقل أدوات إلى
شريط أفقي) بدل أن يُضغط الشريط من جديد. البوّابة ترفض النصّ المقصوص داخل الشريط
بلا استثناء، لكنها ترفضه **بعد** أن يقع؛ والسعة مسألة تصميم تُقرَّر قبل الإضافة
لا بعد الإخفاق.

## الشريط على 1366x768: ما يُقاس فيه وما لا يُقاس

البوّابة `check:rail` (`npm run check:rail`) تقيس شيئين لا يقيسهما غيرها، على
1440x900 وعلى 1366x768 — وهو الحاسب الشائع عند المعلمين:

1. **أزرار الأدوات السبعة تبقى داخل الشاشة.** الأقسام هي التي تُمرَّر، لا
   الأدوات. لو تمرّرت الأدوات معها لخسر المعلم ورقته ومفتاحه وملاحظته على حاسب
   768، وهو أسوأ من خسارة قسم.
2. **عدد أسماء الأقسام تحت حدّ الشريط رقم مسمّى ومقارن:** صفر على 1440x900،
   وثلاثة على 1366x768 («الموسوعة»، «الكوارث»، «السلامة»). تغيّر العدد يعني أن
   السعة تغيّرت، فيُقرأ ويُسجَّل صراحةً بدل أن يمرّ في سجلّ.

وثلاثة على 768 ليست عيبًا: شريط التمرير ظاهر، والقسم المقطوع عند الحدّ يقول إن
تحته المزيد. هذا تنقّل معتاد. الذي يجعلها عيبًا هو أن تكون عارضة لا مقصودة،
ولهذا صار الرقم محكومًا.

النباتان: `RAIL_PLANT=gap` يوسّع الفاصل فيزيد العدد، و`RAIL_PLANT=tools` يعطي
الحاوية حدًّا أدنى ويكبّر آخر زرّ فتُدفع الأدوات خارج الشاشة. كلاهما أخفق
البوّابة في موضعه الصحيح.

### زمن الشريط: حدٌّ بهامش يُسمّى، لا «تحت السقف»

كلّ تشغيل لبوّابة التباين يطبع سطره الزمنيّ: عدد المسارات، والزمن الكلّي من أوّل
سطر إلى آخره (لا زمن المسارات وحده — إقلاع vite وكروم ينقضي أوّلًا على صندوق
أبطأ)، والسقف، والهامش المطلوب، والحدّ، وأبطأ مسار.

السقف 24 ث للمسار، والهامش ربع السقف. فشريط العشرة مسارات سقفه 240 ث وحدّه 180 ث،
وما جاوز الحدّ لا يُوثَّق ويخرج بالرمز 2 لا 1: القياس تمّ، والحكم على شكل الشريط
لا على الصفحة. الشريط الذي يأخذ 178 ث من 240 يمرّ اليوم ويسقط على صندوق أبطأ
بثلث، فيُقرأ سقوطه عيبًا في الصفحة — وهذا هو الخطأ الذي يمنعه الهامش المسمّى.
والزوج الذي يجعله تمييزًا لا صياغة يُقرأ في تشغيل واحد: صفحة نظيفة، ورمز 2،
ولا حكم على الصفحة.

والرقم الثاني يُقرأ مع الأوّل لا بدلًا منه، وهو **نسبةٌ إلى المتوسّط لا سقفٌ
لمسار**: 24 ث هي حصّة المسار من ميزانية الشريط (240 ÷ 10)، فمسار عند 24 ث يستهلك
متوسّط حصّته ولا يخالف شيئًا، وشريط العشرة لا بدّ أن يتجاوز أحد مساراته المتوسّط.
والمجموع هو الذي يقرّر **متى** يُقسَّم الشريط، ونصيب أبطأ مسار يقرّر **كيف**.

ولذلك لا يُقرأ المجموع دليلًا على أنّ مسارًا سليم: شريط أخذ 71 ث من حدّ 180 كان
فيه مسار واحد على حصّة متوسّطه كلّها، والمجموع لم يقل شيئًا عنه. المجموع يقيس
الشريط، والمسار يُقاس بنسبته وحدها.

ولا يُصنع من النسبة حدًّا لمسار واحد: قِيس quake على هذا الصندوق 21.6 و24.1 و24.3
و41.7 ث في أربعة تشغيلات. والمدى ليس ضجيجًا مجهولًا: التشغيل البطيء (41.7 و42.5 ث)
كان **محاولتين من ثلاث**، وكلّ محاولة تحمل قراءتين كاملتين ولقطةً فكلّفت نحو 19 ث؛
والتشغيل السريع محاولة واحدة بنحو 24 ث. فالفرق فرق عدد المحاولات، لا فرق سرعة
الآلة، وهذا خبرٌ عن البوّابة لا عن الصفحة. ويُكتب الرقمان بهذا التفصيل: «محاولة
واحدة ≈ 24 ث، ومحاولتان ≈ 42 ث»، لا مدًى 1.9× بلا سبب مسمّى.
ولذلك يُطبع مع زمن المسار تفصيله: انتظار، وقياس، وحبر، وعدد المحاولات — فالسطر
يقول أين ذهب الزمن، لا كم أخذ فقط. وتفصيل quake: انتظار 3.7 ث، قياس 20.5 ث، حبر
1.0 ث، محاولة واحدة من ثلاث؛ وصفحته تصير جاهزة في 1.0 ث. أي أنّ العشرين ثانية
كلفة قياس هذه البوّابة على ذلك الـDOM، لا زمن ينتظره طالب — وهذان رقمان مختلفان
لا يُقرأ أحدهما مكان الآخر.
وأوّل قياس للشريط الثاني بمساراتها العشرة سيكون في CI، فهو أوّل من يقول زمنه؛
وإن جاء قريبًا من الحدّ قُسِّم بقياس ثم تقسيم، لا بسقف تشغيل يُكتشف على صندوق أبطأ.
النبات `CONTRAST_TIME_PLANT=1` يخفض الحصّة إلى ثانية للمسار فيُشغّل مسار الرفض
ويُقرأ نصّه؛ وهو يخفض ولا يرفع، فلا يُستعمل لإمرار شريط طويل.

**والحدّ يقيس البوّابة لا التطبيق.** «شريحة 2: 71 ث من 180» ليست جملة عن سرعة
الصفحات: هي جملة عن كلفة قراءتين كاملتين لهذا الـDOM في كلّ محاولة، وعن انتظار
ثابت قبل كلّ مسار. صفحة quake تصير جاهزة في 1.0 ث، وقياسها في هذه البوّابة 20.5 ث.
فمن قرأ الحدّ ميزانيةَ أداءٍ للتطبيق ضبط التطبيق ليحرّك رقمًا لا يقيس التطبيق. من
أراد زمنًا يراه الطالب فليقسه بقياسٍ آخر (زمن الجاهزية، أوّل تفاعل)، لا بهذا السطر.

### تجميد الزمن أثناء اللقطة: كلفة القياس تنزل إلى النصف، والحكم لا يتغيّر (2026-12-10)

القياس قال إنّ كلفة هذه البوّابة ليست ما تحويه الصفحة. quake فيها 73 عقدة نصّ:
مشي النصّ أقلّ من مللي ثانية، و669 نداء نمط 4ms، و200 نداء `elementFromPoint` 13ms.
والكلفة كلّها في لقطة إطار صفحة WebGL متحرّكة، وفي النسخ القسريّ خلف القراءة
(التفصيل: قراءة أولى 5.9 ث، لقطة 13.8 ث، قراءة ثانية 1.1 ث). فحصر التجميع في
القراءة نُزع بعد قياس: home +790ms بلا مكسب على quake.

فالتجميد على مستوى الصفحة: `requestAnimationFrame` يُستبدل بدالّة تُرجع صفرًا،
و`animation-play-state: paused` و`transition: none` تُحقنان في نمط واحد. فاللقطة
والقراءة تقعان على إطار واحد، والصفحة لا تُنتج إطارًا جديدًا بينهما.

الأرقام (1440x900، مسار quake، هذه الصندوق):

| | حيّة | مجمّدة |
|---|---|---|
| الزمن الكلّي | 25.3 · 25.4 · 41.9 ث | 14.2 · 14.3 · 14.1 · 14.1 · 14.1 ث |
| القياس | 20.6 · 20.8 · 37.3 ث | 10.0–10.2 ث |
| المحاولات | 1 · 1 · 2 | 1 في كلّ تشغيل |
| الحبر | 1.0 ث | 0.45 ث |

والفرق ليس في المتوسّط وحده: الحيّة تتراوح 1.7× على الصندوق نفسه (محاولة واحدة
أو محاولتان)، والمجمّدة ثابتة في خمس تشغيلات بفارق 200ms. ومسار رخيص لا يدفع
شيئًا: home 5.9 ث مجمّدة و5.9 ث حيّة (القياس 1.48 ث و1.54 ث) — لا شيء يُجمَّد
فلا شيء يُخسر. والشريط الثاني بمساراتها العشرة: 71 ث، وأبطأ مسار quake 14.1 ث
= 0.6× حصّة المسار، بعد أن كان 17.4–20.4 ث = 72% من الشريط.

**والحدّ الذي لا يُتجاوز: التجميد لا يمسّ قرار الجهوزية.** لا يُجمَّد شيء قبل أن
ترسم الصفحة: يُنتظر الاستقرار 3.6 ث على صفحة حيّة، وتُفتح الحالة (خطوة الخطوات)
وهي حيّة، ثم يُجمَّد، ثم تُؤخذ اللقطة والقراءة، ثم يُفكّ قبل قياس الحبر. فما
يسرّعه التجميد كلفةُ قياس، وما يجعله يمرّ عيبٌ مخفيّ. وبوّابة `check-sim` لا
تجميد فيها أصلًا، فقرار الجاهزية (`SIM-READY`) لم يُلمس.

**والإثبات أنّ الحكم واحد في الحالين**، لا أنّ الأرقام أفضل:

- صفحة خضراء معروفة (quake): نظيفة مجمّدة وحيّة، والعدد نفسه (46 نصًّا مقيسًا من
  البكسل)، وأدنى نسبة هي نفسها 4.82 في كلّ تشغيل.
- صفحة حمراء معروفة: `CONTRAST_RAIL_PLANT=1`، والسطران نفساهما بالحرف في الحالين
  («2 نصًّا مقصوصًا داخل شريط الأقسام — الكوارث، السلامة» و«تخطّى 2 نصًّا مقصوصًا
  والخطّ 0»)، والخروج 1 في الحالين. فالنبات يُسقط البوّابة مجمّدة كما يُسقطها حيّة.
- والفكّ في `finally` حول كلّ مسار، فلا يخرج تشغيل بمتصفّح مجمّد. و`CONTRAST_FREEZE=0`
  يعيد السلوك الحيّ للمقارنة أ/ب، ويُطبع في سطر زمن المسار أيّ الحالين قِيست
  («الصفحة مجمّدة أثناء اللقطة» / «حيّة») حتى لا يُقارن رقم مجمّد برقم حيّ.

**وشرط الرجوع:** إن اختلف حكمٌ واحد بين الحالين، أو لم ينزل زمن المسار الأغلى،
يُنزع التجميد كما نُزع حصر التجميع، بنفس القياس. النباتات الأخرى تُعاد معه:
`CONTRAST_RAIL_PLANT=1` أُعيد وأسقط البوّابة مجمّدة.

### النبات يُعاد بعد كلّ تغيير في الحساب، لا مرّةً واحدة

أوّل صياغة لهذا النبات ماتت في اليوم نفسه الذي كُتبت فيه. أُضيف إلى السقف إقلاعٌ
ثابت (15 ث) لأنّ الإقلاع كان يُحمَّل على مسار واحد عند القياس بمسار واحد فيرفض
توثيق قياسٍ سليم — وهو إصلاح صحيح. لكن النبات كان يخفض الحصّة لكلّ مسار وحدها،
فصار سقف المسار الواحد 16 ث، فأخفقت محاولة الإخفاق: تسع ثوانٍ تحت ستّ عشر، بوابةٌ
خضراء ومكتشفٌ ميّت. الحالة نفسها وقعت قبلها بيومين في نبات الشريط، حين جعل أوّل
إصلاح كلّ قصٍّ داخل حاوية تمرير «تحت الطيّة» فتوقّف النبات عن الإطلاق.

القاعدة: كلّ تغيير في حساب أيّ سقف أو حدّ يُعيد تشغيل النبات في الحال، ويُنظر إلى
رمز الخروج لا إلى الصفحة. النبات الذي لا يُرى أحمر مرّةً ليس نباتًا، بل سطرٌ في
الكود يقول إنّ الفحص يستطيع الإخفاق.

### الرافعة إن صار التمرير شكوى حقيقية

الـ113 بكسل الناقصة على 768 ليست من الأقسام: هي من 264 بكسلًا من أزرار
الأدوات. إن جاء يوم يجب ألّا يتمرّر الشريط على 768، فالإصلاح هو طيّ الأزرار
الستّة في زرّ أدوات واحد، وهذا يوفّر 224 ويُبقي كل قسم بحجمه الكامل والشعار
في مكانه. تصغير الأقسام إلى 33 بكسل لاسترداد 113 هو المقايضة الخاطئة: نفس
الضغط الذي قصّ الأسماء، بحجم أصغر. لا تبدأ بالخيار الأضيق.

## قاعدة `!important` صامتة تسبق قاعدتك: اقرأ ما يسبق قبل أن تكتب

٧ ديسمبر، فهرس الأخطاء الشائعة: كُتبت قاعدة طباعة لحشو اللوحة
(`.note-panel.mis-panel { padding: 12px 16px }`) ولم تُطبَّق. السبب أن كتلة
الطباعة نفسها فيها `.note-panel { padding: 0 !important }`، وهي أسبق وأقوى.
القاعدة الجديدة لم تفشل بصوت: فشلت بصمت، وبقي الفارق 40 بكسل يُدفع من مكان آخر
(حشو الصفّ) حتى ظننت أن قاعدتي عملت.

القاعدة: قبل أن تكتب قاعدة داخل `@media print`، اقرأ كتلة الطباعة كلها وابحث
عن `!important` على العنصر نفسه. والقاعدة التي تفوز بـ`!important` بلا تعليق
ستفوز على من يأتي بعدك أيضًا، فكل `!important` يحتاج سطرًا يقول لماذا هو أقوى.
وإن أضفت قاعدة ولم يتغيّر القياس، فالشكّ الأول أن قاعدتك لم تُطبَّق — لا أن
القياس خاطئ.

## سطر النجاح يُحسب من البيانات التي رُفعت عليها البوّابة، ولا يُكتب نصًّا

٧ ديسمبر. ثلاث مرّات في ليلة واحدة، في ثلاث بوّابات مختلفة، والعطب واحد:

1. مشغّل فحوص قرأ «٣ إخفاقات» ثم طبع «٢٧٢ ناجحًا»: المجموع كان مكتوبًا في
   سطر، لا محسوبًا من نتائج التشغيل.
2. بوّابة خطة الحصة طبع سطر نجاحها برقم ثابت بينما البيانات التي يقيسها تحرّكت
   بعده، فصار السطر يقول عددًا لم يعد موجودًا في الورقة.
3. بوّابة حالة الرابط، عند تشغيلها على صفحة واحدة بـ`ROUTE_ONLY`، طلعت بسطر
   «٥ صفحات مقيسة» وهي لم تقس إلا واحدة. الرقم كان `${CASES.length}`: طول
   القائمة المعرَّفة، لا ما جرى قياسه فعلًا.

الثلاثة ليست أخطاءً متفرّقة، بل خاصيّة في كيف تُكتب البوّابات: يُكتب السطر
الأخير بيد من يتذكّر ما قصده، لا بيد من يقرأ ما جرى. والبوّابة التي تكذب في
سطرها الأخير تُفسد كل رقم قبلها، لأن القارئ لا يملك ما يفرّق بينهما.

القاعدة:

- كل عدد في سطر النجاح يُحسب من نتيجة هذا التشغيل — من المصفوفة التي مُلئت
  أثناءه، أو من عدّاد زاد مع كل قياس — لا من طول قائمة معرَّفة ولا من ثابت
  في الشيفرة.
- بوّابة تستطيع أن تعمل على مجموعة جزئية (مرشّح بيئة، شارد، صفحة واحدة) تطبع
  حجم ما عملت عليه، لا حجم ما يمكن أن تعمل عليه.
- بوّابة لا تستطيع أن تحسب عددًا لا تطبع عددًا. جملة وصفية بلا رقم أفضل من
  رقم مخترَع، والوصف نفسه يُشتقّ من الشروط التي فُحصت لا من نيّة كاتبها.

المقياس العملي: شغّل البوّابة على حالة واحدة (كما يفعل `ROUTE_ONLY` أو
`--shard`)، واقرأ سطرها الأخير. إن ذكر رقمًا لا يطابق ما جرى، فالسطر عطب لا
تجميل، ويُصلح قبل أن يُصدَّق أي إخفاق أو نجاح بعده.

## أرضية حجم الخط في الطباعة: قائمة واحدة في مكان واحد

٧ ديسمبر. الأرضية (11px) كانت مكتوبة داخل كل بوّابة طباعة على حدة، فسقط تحتها
سطحان في دفعتين: ورقة العمل 9.5px، وتذييل ورقة المراجعة 10.5px. الأرضية
الموزّعة تحمي الأسطح التي تذكّرها.

الآن `scripts/check-print-floor.mjs` يحمل قائمة كل سطح مطبوع — 40 سطحًا:
12 ملاحظة، 12 خطة، فهرس الأخطاء، ملخص المحاولات، ورقة المراجعة، 9 أوراق
و9 مفاتيح، والمختلطة — ويقيس أصغر خطّ مرسوم في كل واحد منها في وسائط الطباعة،
بثلاثة شوارد داخل `verify:render`.

القاعدة: إضافة سطح مطبوع تعني إضافته إلى قائمة `SURFACES` هناك. السطح الذي لم
يُضف يغيب عن القائمة على مرأى، لا يبقى بلا قياس في الخفاء. والفحوص المحلية
(في بوّابات الملاحظة والخطة والملخص وورقة العمل والمراجعة) تبقى حرّاسًا
قريبين، لكن القائمة هي ضمان الشمول.

الإثبات: `PRINT_FLOOR_PLANT=size` يصغّر أول سطح، ويجب أن يُقرأ إخفاقًا — وقد
قُرئ، على كل سطح جاء بعده أيضًا، لأن الحقن يبقى في الصفحة الواحدة بين تنقّلات
الهاش.

## الجثث التي أوقفت كل بوابة (2026-12-07)

الحدّ في هذا الجهاز: `ulimit -Su` = 15,672 و`ulimit -Hu` = 15,672 — أي أن الحدّ
الصلب هو نفسه اللين، فلا يمكن رفعه من داخل الجهاز بلا صلاحية. عند بلوغه يفشل
`npm run build` بـ`EAGAIN` عند إنشاء Worker، ويفشل Chrome بـ
`pthread_create: Resource temporarily unavailable`، فلا تفتح بوابة متصفح ولا يخرج
dist. الرسالة تشبه عيبًا في الكود وليست منه.

السبب: عمليات ميتة (zombie) أبوها PID 1 (runch-agent في هذه الحاوية) ولا يجمعها.
بلغت 15,531 في نهاية الليلة: 9,505 chrome و2,573 cat و1,636 chrome_crashpad
و933 esbuild و831 node. `kill -CHLD 1` لا يغيّر شيئًا، والجثّة لا تُقتل بأمر.
هذا سلوك منصّة لا يصلحه سكربت: الحلّ إعادة تشغيل الحاوية، أو أب يجمع أبناءه.

ما يصلحه السكربت، وقد صار في `scripts/lib/chrome-lifecycle.mjs` ويُستورد في كل
سكربت قياس: نزع المتروك عند الدخول، وقتل ما شغّله هذا التشغيل عند كل طريق خروج
بما فيه SIGTERM، ورفض القياس فوق حدّ صغير مع طباعة العدد. الرفض قول صحيح؛
الإخفاق الكاذب ليس كذلك.

تعديل 2026-12-08: عدّ الجثث صار إنذارًا لا حكمًا. الحالة التي وُجد الحدّ لها هي
«Chrome لا يستطيع إنشاء خيط»، وهي تُقاس بالهامش نفسه: الخيوط الحالية مقابل
`threads-max` (65536) والعمليات مقابل `ulimit -u` (15672)، مع هامش 2000. على هذا
الصندوق بلغت 812 جثّة عند 1308 خيطًا و1220 عملية، أي 7.8% من سقف العمليات،
والمتصفح يقلع ويقيس ويُنتج أرقامًا سليمة. رفض القياس بالعدد كان سيوقف كل بوابة على
هذا الجهاز أبدًا. الحكم الآن على الهامش، والعدد يُطبع في كل تشغيل فلا يغيب عن العين.

### قاعدة: الهامش التلقائي على عنصر موجود دائمًا (2026-12-10)

`ms-auto` كان على زرّ الطباعة. وحين صار الزرّ لا يُرسم في الحالة الفارغة، ذهب
الهامش معه وانتقل زرّ الإغلاق إلى منتصف الصفّ — عطبٌ لم يكتبه أحد، ظهر لأنّ موضع
عنصر كان يسكن عنصرًا شرطيًّا. القاعدة: **الهامش التلقائي يُوضع على العنصر الذي
يُوجد في كلّ الحالات**، وما يُرسم شرطيًّا لا يُوضع عليه هامش يحرّك غيره.

والقاعدة الثانية من الصفّ نفسه: **صفٌّ يتقاسم سطرًا واحدًا بين اسم وشارة وروابط
لا شكل له**. «أخطأت في 10 من 10» تُكسر سطرين و«14 من 14» لا، لأنّ العروض
تتقاسم السطر بلا سياسة كسر. فما يُقاس: الشارة `shrink-0 whitespace-nowrap`،
والروابط مثلها، والروابط على سطرها تحت 640px (`basis-full sm:basis-auto`).
والنتيجة المقيسة على الصفوف التسعة: ارتفاع الشارة 21px في كلّها عند 360، والروابط
على بعد 24–25px تحتها، وسطر واحد عند 1440. وما يختلف بعده ارتفاع الصفّ بعدد
الأسطر تحته، وهو محتوى لا شكل.

### الحالة الفارغة للملخص: الفعل الذي تسمّيه الجملة (2026-12-10)

وُجد بالقراءة على الموقع الحيّ عند 360x780، لا ببوّابة: لوحة تملأ الشاشة، سطر واحد
«لا محاولة في هذه الصفحة بعد. ابدأ الاختبار، ثم عُد إلى هنا.» ولا زرّ يبدأه، وزرّ
«طباعة» يطبع ورقة بيضاء. فالحالة الفارغة كانت طريقًا مسدودًا: تسمّي الفعل ولا
تعطيه، وتعطي فعلًا لا يعمل.

ما صار: زرّ «ابدأ الاختبار» يذهب إلى `#/quiz` ويغلق اللوحة، وزرّ الطباعة يغيب حين
لا شيء يُطبع. والجملة بقيت كما هي — العطب كان في الفعل لا في الوصف.

والبوّابة تقيس الفعل لا الجملة (`check:sum-print`، بعد مسار الطباعة): تُفتح
`#/summary` بلا محاولة، ويُقرأ رابط الزرّ، ويُنقر فيُشترط ثلاثة: أن يصير الرابط
`#/quiz`، وأن يُقرأ «سؤال 1 من» بعده، وأن تكون اللوحة مغلقة. ونباته
`SUMMARY_EMPTY_PLANT=1` ينزع الزرّ، وقد أُعيد فأخرج 1 بالجملة المسمّاة
«لا زرّ يبدأ الاختبار — الجملة تسمّي الفعل ولا تعطيه»، وأُعيدت بعده نباتات
الملخص الثلاثة (الحشو، الوصل، عدم التركيب) فبقيت حمراء.

والقياس المرئي: 360x780 الزرّ 110x44 عند (230,105) داخل اللوحة؛ و1440x900 في درج
600px على يمين الشاشة عند (1310,93). واللقطة تريك السطر ثم الزرّ تحته، وزرّ
الطباعة غائبًا. (لوحة الحالة الفارغة تبقى بارتفاع الشاشة: الدرج كلّه هكذا حين
يحمل محاولة كاملة، وتغيير ارتفاعه لحالة سطر واحد يضيف حالة تخطيط ثانية لسطر.)

### انقضاء المهلة يجب أن يقول ما انتظره: `check:sum-print` (2026-12-10)

في 48523473889 أخفق `check:sum-print` برسالة واحدة: «ملخص المحاولات لم يُركَّب من
#/summary بعد 45 ث». وهي الرسالة نفسها التي كانت تجعل `check:sim` بلا فائدة قبل أن
يسمّي استثناءه: رقمٌ بلا سبب. الفرق أنّ `check:sim` صار يطبع `SIM-READY` ويجمع
استثناء الصفحة وسياق WebGL في لحظة الفشل؛ وهذا لم يكن يفعل شيئًا من ذلك.

ما صار الآن، وهو المعالجة نفسها لا معالجة ثانية:

- **تُجمع أخطاء الصفحة لحظة وقوعها** عبر `Runtime.exceptionThrown` و
  `Runtime.consoleAPICalled` (error/warning) و`Log.entryAdded` (error)، وتُطبع في
  رسالة الانقضاء؛ وإن لم يكن شيء منها، تقول الرسالة ذلك صراحةً: «الصفحة لم تُبلّغ
  عن عطب، بل لم تُركّب» — وهو خبر مختلف عن «لم يُركَّب» وحدها.
- **رسالة الانقضاء تصف الحالة**: الهاش، `readyState`، وجود `.summary-panel`، عدد
  أبناء `#root`، طول نصّ الصفحة وأوّله، واسم وحدة الـJS المحمّلة، وعدد المحاولات.
  فأربع احتمالات (وحدة لم تُحمَّل، أو حُمّلت ولم تُركّب، أو رُكّبت بلا لوحة، أو
  الصفحة على مسار آخر) تُقرأ من السطر بدل أن تُخمَّن.
- **سطر جاهزية في كلّ تشغيل**: `⏱ الملخص: ركّب في …ms · … محاولة من 150 · استقرّ
  عند …px`. التشغيل الأخضر يحمل رقمه أيضًا؛ رقمٌ يُرى فقط في التشغيل الفاشل لا
  يُقارَن بشيء. (القياس المحلّي: 312ms وخصيصتان.)
- **نبات للرسالة نفسها**: `SUMMARY_PRINT_PLANT_NOMOUNT=1` ينزع اسم اللوحة في كلّ
  دورة فلا تُركَّب أبدًا. أُعيد، وأخرج 1، وطبع: «hash=#/summary ready=complete ·
  .summary-panel غائب · أبناء #root=1 · طول نصّ الصفحة=8634 · الوحدة=./assets/
  index-C-nM5bGs.js» ثم «لا استثناء ولا خطأ طرفية ولا سجلّ». أي أنّ المسار يعمل
  ويسمّي ما وجده، لا أنه يطبع جملة جاهزة. والنباتات الأخرى أُعيدت بعده: نبات الحشو
  أخفق بـ2027px فوق 1033، ونبات الوصل أخفق على ثلاثة مسارات.

**والحدوث الثاني، فالتسمية تتغيّر (48527385971 على 296b6fc):** أخفق المسار نفسه
بالرسالة نفسها بعد 47 ث. فوصف «لم يتكرّر على هذا المشغّل» لا يصلح هنا — تكرّر
مرّتين متتاليتين. والرقم الفاصل: في التشغيل الأخضر 48501832612 رُكّب الملخص في
**310 مللي**، فالسقف 45 ث ليس هامشًا ضيّقًا بل 145 ضعف الزمن السليم؛ والفارق ليس
بطئًا بل **توقّف** — شيءٌ انتظر. التسمية: **توقّف على هذا المشغّل، غير مُفسَّر
بعد**، والرسالة الجديدة هي التي ستسمّيه: أوّل تشغيل بعد b44a711 يحمل الهاش
و`readyState` ووجود اللوحة وعدد أبناء `#root` واسم الوحدة وأخطاء الصفحة، فيقرأ
القارئ السبب بدل أن يخمّنه. ولا يُرفع السقف قبل ذلك: سقفٌ يُرفع ليُمرّر توقّفًا
يخفي عيبًا، وذلك لا يُفعل هنا. وما يُميّز هذا عن `check:sim` أنّ البوّابات التي
تليه في الترتيب نفسه (الخطة، المفاهيم) مرّت على المتصفّح نفسه في التشغيل الفاشل
نفسه، فالمرشّح «المتصفّح لا يقلع» ساقط، والمرشّح الباقي هو ما تفعله هذه البوّابة
وحدها: بذر `sessionStorage` بمحاولة كاملة ثم الانتقال إلى `#/summary`.

**والبذر نفسه سقط بالقياس، لا بانتظار تشغيل آخر.** ثلاثة أسئلة، وقياسها محلّيًّا
على البناء نفسه بمسبار مستقلّ (`Page.navigate` إلى `BASE`، زرع، ثم `#/summary`،
وقياس حتى ظهور `.summary-panel`):

| الحالة | الحجم المزروع | التركيب | ما بقي بعد الانتقال |
|---|---|---|---|
| المحاولة الحقيقية (83 سؤالًا) | 6,924B | 110ms | 6,924B صالح · اللوحة 6,021 حرفًا |
| ×5 (415 عنصرًا) | 34,631B | 117ms | صالح |
| ×10 (830 عنصرًا) | 69,286B | 137ms | صالح |
| ×40 (3,320 عنصرًا) | 279,536B | 397ms | صالح · اللوحة 171,850 حرفًا |
| بلا بذرة إطلاقًا | — | 107ms | 0B · اللوحة 81 حرفًا (حالة فارغة) |
| بذرة غير صالحة | 63B | 104ms | اللوحة 81 حرفًا |
| بذرة ثم انتظار 6 ث قبل الانتقال | 6,924B | 106ms | 6,924B صالح |

فأربعون ضعفًا لأكبر محاولة يمكن أن ينتجها التطبيق تكلّف 397ms، والزمن لا يتضاعف
إلا عند 3,320 عنصرًا؛ وللوصول إلى 45 ث يلزم نحو مئة ضعفٍ آخر، والتطبيق لا ينتج
أكثر من 83 سؤالًا. **فالحجم ليس السبب.** والشقّ الثاني سقط أيضًا: **اللوحة
تُركَّب بلا بذرة إطلاقًا في 107ms**، وببذرة غير صالحة في 104ms، فذهاب البذر أو
فساده — وهو ما يبدو كتوقّف — لا يمنع التركيب، بل يعطي حالة فارغة. وسقوط التبديل
أيضًا مُقاس: بذرة ثم ستّ ثوانٍ انتظار ثم الانتقال تُركّب في 106ms والبذر سليم،
فلا أحد يمحوها في الأثناء. النتيجة: كلّ ما تفعله هذه البوّابة وحدها يسقط كسبب،
والسؤال صار عند تحميل الصفحة نفسها، وهو ما تسمّيه الرسالة الجديدة: `readyState`
واسم الوحدة وعدد أبناء `#root` وطول النصّ.

**ثم مرّ التشغيل، والرقم صار مكتوبًا من الجهتين.** 48530271766 (2cf8e53، أوّل
تشغيل يحمل الرسالة الجديدة) أخضر في البوّابات والنشر، وسطر الجاهزية على CI:
`⏱ الملخص: ركّب في 312ms · 2 محاولة من 150 · استقرّ عند 929px` — أي الرقم المحلّي
نفسه (312ms محلّيًّا) والرقم الأخضر القديم (310ms في 48501832612). فالسقف 45 ث
يبقى كما هو، والحالة **«توقّفان متتاليان ثم أخضر بالسطر نفسه»**، وهي تسمية تُقرأ
بلا تفسير مخترع: التوقّف حقيقي في سجلّين، والصفحة تُركَّب في 0.3 ث حين تُركَّب.
ولاحظ أنّ 48530271766 هو أيضًا أوّل تشغيل أخضر للتجميد: كلّ سطر مسار فيه يحمل
«الصفحة مجمّدة أثناء اللقطة»، فالتجميد والتوقّف سؤالان منفصلان لم يختلطا.

**وعند التكرار الثالث، هذه الخمسة تُجمع قبل أي تفسير** — كُتبت الآن، لا وقت
الحمرة، حتى لا يُعاد الجدل تحت تشغيل فاشل:

1. ما طبعه سطر الجاهزية حرفيًّا (زمن التركيب وعدد المحاولات والمحتوى المستقرّ)، أو
   أنّ السطر لم يُطبع أصلًا.
2. عدد المحاولات من 150، وهل انقضت كلّها أم توقّف السطر قبلها.
3. هل كان التجميد حيًّا في ذلك التشغيل (سطر المسار يقول «مجمّدة» أو «حيّة»)، لأنّ
   سؤالين اختلطا مرّة فلن يختلطا مرّتين.
4. حِمل المشغّل في تلك اللحظة: عدد عمليات كروم الحيّة والعمليات والخيوط مقابل
   سقفها — وهو ما يجمعه `check-sim` عند التوقّف، وتقرأه بوّابة الطباعة من عدد
   العمليات الحيّة.
5. هل رُكّب الشجرة نفسها في إعادة تشغيل للرأس نفسه، وبأي زمن.

**وإن لم تسمِّ الخمسة سببًا، فالحكم أنّها حالة عشوائية على المشغّل، ويُغلق البند
بهذا الوصف لا بنظرية خامسة**، والسقف 45 ث والسطر المطبوع هما التخفيف: التوقّف
يُقرأ في السطر ويُعاد التشغيل، ولا يُرفع السقف ولا يُخفَّف الشرط.

### مرشّح غير مُثبت: فضاء العمليات مرفوض على CI (2026-12-10)

في التشغيل 48506875027 أخفق `check:sim` على volcano: الشرائط لم تُركَّب خلال 12
ثانية، ثم 25 «شريط مفقود». وفي تشغيلٍ سابق بخمس وعشرين دقيقة وعلى الشيفرة نفسها
رُكّبت في 907ms. وإعادة تشغيل الرأس نفسه نجحت. فالوصف الصحيح **«لم يتكرّر على هذا
المشغّل» لا «ارتجاف»**: الارتجاف يُقرأ مغلقًا، وهذا مفتوح — إعادة تشغيلٍ ناجحة هي
ما يبدو عليه الحدث الواحد، وهي أيضًا ما يبدو عليه تراكمٌ احتماليّ على مشغّل جديد.

والرقم يستحقّ سطره: 12038ms مقابل 907ms ثلاثة عشر ضعفًا، وثلاثة عشر ضعفًا ليس
تذبذبًا بل **توقّف** — شيءٌ انتظر. فالتسمية: **تنازع على المشغّل، غير مُثبت**،
والبصمة مسجّلة (12038 مقابل 907 و745 و1530 في التشغيلات الخضراء). فإن تكرّر بزمن
تركيب مختلف، فذلك الفرق هو الدليل.

الملاحظة: في سجلّ ذلك التشغيل **28** سطرًا «✗ عزل: النواة رفضت unshare». أي أنّ كلّ
بوّابة على CI تعمل بلا فضاء عمليات، فما تتركه من أيتام لا يجمعها أحد — وهو بالضبط
ما وُجد الفضاء لأجله على هذا الصندوق.

ولم يُثبَت أنّ ذلك هو السبب: بوّابة الطباعة، وهي تعمل بعد المحاكيات في المهمّة
نفسها، طبعَت «عمليات كروم حيّة الآن: 0» في التشغيل الناجح. فالتراكم غير مُشاهَد،
والسبب غير معروف بعد، ولا يُقال إنه معروف.

**تصحيح (2026-12-10، بعد سؤالٍ عن ثبات العدد): العدد ليس ثابتًا، وهو عدُّ بوّابات
لا مؤشّر.** عُدّت الأسطر في أربعة سجلّات: **45** في التشغيل الأخضر 48501832612،
و**37** في 48523473889، و**28** في 48506875027، و**26** في تشغيل أقدم. وفي كلّ
سجلّ يساوي العدد عدد نداءات `gate-run.sh` بالضبط — 45=45، 37=37، 28=28، 26=26 —
والنصّ واحد لا يتغيّر حرفًا. أي أنه سطر واحد لكلّ بوّابة تشغيل، يُطبع دائمًا حين
ترفض النواة، لا سطر لكلّ عطب. والتشغيل الأخضر هو الأكثر عددًا لأنه شغّل كلّ
البوّابات؛ والأحمر أقلّ لأنه توقّف عند البوّابة الفاشلة فلم تُشغَّل التي بعدها (في
48523473889 ستّ بوّابات لم تُشغَّل: `check:print-floor`, `check:print`, `check:rail`,
`check:route-state`, `check:touch`, `check:worksheet-print`). فالعلاقة معكوسة: العدد
يقيس كم بقي من البوّابات لا صحة التشغيل. ولهذا يسقط من هذه الزاوية: ليس سببًا لأيّ
إخفاق ولا يُنفق عليه شيء. ويبقى السؤال الحقيقي — هل تترك البوّابات أيتامًا على CI؟
— يُحسم بما في القائمة أدناه، لا بعدّ الأسطر.

**ما يحسمه**، ولا يُحسم بغيره:
1. طبع عدد عمليات كروم الحيّة وعدد العمليات والخيوط في **لحظة بدء check:sim**، لا
   عند الطباعة وحدها، في تشغيلات متتالية. إن ظهر العدد كبيرًا في التشغيل الفاشل
   وقريبًا من الصفر في الناجح، فالمرشّح قائم؛ وإن كان قريبًا من الصفر في الاثنين،
   فقد سقط.
2. إعادة تشغيل الرأس نفسه: التراكم يعطي فشلًا شبه حتميّ في الموضع نفسه، أمّا
   الفشل الذي لا يتكرّر بنفس الترتيب فيشير بعيدًا عنه.
3. سطر `SIM-READY` (زمن تركيب كلّ محاكٍ، وسياق WebGL، وعدد أخطاء الصفحة) يُطبع في
   كلّ تشغيل ويُقرأ عبر التشغيلات: الرقم الواحد لا يقول إن كان ينجرف قبل أن يفشل،
   والسطر يجعل التشغيل التالي يقرأ اتجاهًا لا حادثة.

**وحدّ التوقّف مكتوب الآن، لأنّ أداةً تسجّل ولا يقرؤها أحد ليست أداة.** المهلة 12
ثانية والتركيب الأخضر بين 745ms و1530ms؛ فحدّ التوقّف **5000ms**: أكثر من ثلاثة
أضعاف أعلى قيمة خضراء وبعيدة عن المهلة. تجاوزه يُطبع سطر `⚠ SIM-STALL` (وإشعار
GitHub في CI) يرفع الحالة من «تنازع غير مُثبت» إلى تحقيقٍ باسمه — ولا يُفشل
التشغيل، لأنّ التوقّف ليس عيبًا في الصفحة بالضرورة. ونباته `SIM_STALL_PLANT=1`
يخفض الحدّ إلى 1ms فيُشغّل السطر ويُقرأ نصّه: حدٌّ لا يُرى يعمل ليس حدًّا.

**وقاعدة التصعيد مكتوبة معه، لأنّ تنبيهًا يتكرّر بلا تصعيد يصير سطرًا يُقرأ مرّة
ثم يُتخطّى.** الأرخص ما لا يحتاج حالة بين التشغيلات (البوّابة تبدأ من صفر كلّ مرّة):
1. التوقّف الأوّل: يُطبع، ويُجمع معه في اللحظة نفسها ما يحسم المرشّح — عدد عمليات
   كروم الحيّة، وعدد العمليات، والخيوط مقابل `threads-max`، والذاكرة المتاحة —
   ويُكتب في ملخّص الخطوة في CI.
2. توقّف ثانٍ في التشغيل نفسه (المحاكيان كلاهما): **يُفشل التشغيل**. توقّفان ليسا
   حدثًا واحدًا، وأحدهما قد يكون تنازعًا عابرًا. نباته `SIM_STALL_ESCALATE_PLANT=1`
   يخفض العتبة إلى واحد فيُرى المسار كاملًا، وقد أُخفق به.
3. عبر التشغيلات: `SIM-READY` والدليل المجموع يجعلان التاريخ مقروءًا، فالوقوع
   الثالث يجد دليله جاهزًا لا يحتاج جمعًا جديدًا.

## بصمة البناء تحمل مصدرها (2026-12-08)

`check:contrast` يرفض أن يقيس على بناء غير الذي سُجِّلت عليه الأرقام. في CI run 275
رفض فعلًا: الخطّ المسجَّل `aac610fd798c139e`، والبناء الحالي `7c22664df7f36e1c`.
الرفض كان صحيحًا والسجل كان خاطئًا: البناء الذي سُجِّل عليه الخطّ صُنع في 00:03:57
والرأس أُودع في 00:08:59، أي أنّ السجل جاء من شجرة أقدم من الشجرة المُودعة. والباقي
(26 بوابة تُقرأ خضراء محليًّا) كان قياسًا على بناءٍ لا يوافق الرأس.

الدليل على أنّ الفرق ليس بيئة: نُزّل أثر CI (`github-pages`، 16109541993) وقُسِّم
ملفًّا ملفًّا أمام بناء محلي جديد للرأس نفسه: 50 ملفًا، 50 تطابقًا، والبصمة الكلّية
`7c22664df7f36e1c` في الاثنين. CI يبني هذه الشجرة كما يبنيها هذا الجهاز.

الحارس صار ميكانيكيًّا: يُقارن الآن بصمةَ المصدر (`src`, `public`, `index.html`,
`package.json`, وإعدادات vite/postcss/tailwind) مع بصمة الـdist، ويطبع زمن بناء
الـdist بجانبهما. الخطأ المطبوعة صارت: «recorded build <زمن> (dist <بصمة>)،
current dist built <زمن> (<بصمة>)»، فتقرأ الحالة بلا تخمين.

ولماذا لا يُقارَن زمن البناء بزمن الإيداع كما طُلب أصلًا: البناء يسبق الإيداع دائمًا
في المسار السليم، فذلك الحارس كان سيرفض كل تسجيل صحيح. بصمة المصدر ترفض الحالة التي
وقعت بالضبط، ولا ترفض غيرها. الحدود والطرائق لم تُمَسّ.

الأرقام بعد إعادة القياس على البناء الصحيح: التباين 15 مسارًا عند 360x780 و4+4 عند
1440x900، كلها نظيفة، والأسوأ 4.69 (rock) عند العرضين — أي أنّ البناء القديم كان
خاملًا بالنسبة للتباين: 4.69 قبل و4.69 بعد. التسميات: 0°→5.76 · 90°→6.78 ·
180°→4.40 · 270°→12.61، الأسوأ 4.40 عند 180°، النصّ/التعبئة 15.18، الهامش 1.40،
مقطوعة 0. وتشغيل ثانٍ للبوابة نفسها على البناء نفسه أعطى 0°→5.73: 0.03 داخل
الانتشار ±0.4 المسجَّل، و0° بين 5.73 و5.86 عبر البناءين. الخلاصة المسجَّلة: البصمة
تهمّ الحارس، لا الأرقام.

## كلمة في وثيقة تحرّك البناء (2026-12-08)

Tailwind 4 يمسح المشروع كله، Markdown فيه. إيداع ddf571c أضاف جملة إلى هذا الملف
فيها «antialiased»، فأنشأت الكلمة أداة `.antialiased` حقيقية (82 بايت CSS) وتحرّكت
كل بصمة في dist. أي أنّ إيداع وثائق وحده يُبطل خطّ التباين ويُفشل CI — وليس ذلك
الثمن العادل الذي اتُّفق عليه لإيداع وثائق.

صار سطح المسح صريحًا في `src/index.css`: `source(none)` ثم `@source "./**/*.{ts,tsx}"`
و`@source "../index.html"`، أي ما يُبنى منه التطبيق. الحساب الكامل لما سقط: ستّ
أدوات — `antialiased, filter, invisible, outline, right-6, shadow` — ولا واحدة أُضيفت.
والدليل على أنّ لا شيء مستعملًا ضاع: مجموعة أصناف الـDOM المقروءة من 12 مسارًا ومن
حالة الاختبار المجابة ومن نافذة البحث = 566 صنفًا، ولا واحد من الستة فيها. الأدوات
التي تُركَّب وقت التشغيل لا يراها مسح ساكن، ولهذا كان القياس من الـDOM لا من الشيفرة.

### الحلّ البنيوي: فضاء عمليات لكل بوابة (2026-12-08)

الجثث على هذا الصندوق أيتام: 874 من 875 أبوها PID 1، وهو (runch-agent) لا يجمع
أبناءه، فكلّ يتيم يبقى جثّة إلى الأبد. لذلك لا يكفي تقليل الأيتام؛ اللازم ألّا
يستطيع يتيم أن يفلت.

صار كل فحص يعمل داخل `unshare -Ur --pid --fork --mount-proc`
(`scripts/lib/gate-run.sh`): ما يتركه الفحص يعود إلى PID 1 داخل الفضاء، وعند خروج
الفحص تقتل النواة ما بقي فيه، فلا يصل إلى PID 1 في المضيف شيء. القياس:
`check:rail` كان يضيف 14 جثّة، وصار 0؛ و`check:sim` كذلك 0.

وإن مُنعت فضاءات الأسماء (CI على Ubuntu يمنع غير المميّزة عبر AppArmor) يُشغَّل
الفحص عاديًّا ويُطبع سطر بذلك: جهاز CI جديد في كل تشغيل ولا تتراكم فيه جثث.

يبقى فحص الهامش (خيوط/عمليات) كما هو: الحارس لا يُرفع ولا يُخفَّض، والفضاء يمنع
الزيادة من أصلها.

#### تصحيح: الفحص يُثبت الوصل لا الدخول (2026-12-08)

`check:isolation` كان يقول في سطر نجاحه إنّ كل بوابة «تعمل داخل فضاء عمليات»، وهو
ادّعاء لم يقسه: الفحص يقرأ package.json وself-wrap، أي يُثبت أنّ كل من يُشغّل Chrome
يمرّ بالغلاف. أمّا دخول الفضاء فيُقرأ من سطر gate-run.sh في كل تشغيل، وقد يختلف من
جهاز إلى آخر — على CI رفضت النواة unshare في 279 و280، فكل بوابة طُبعت بلا فضاء
وسطر الفحص في 280 كان يقول «داخل فضاء». ادّعاءان لا يصحّان معًا.

صار سطر النجاح: «وصل البوابات … هذا إثبات وصلٍ لا إثبات دخول». والادّعاء الوحيد
بدخول الفضاء هو سطر gate-run.sh نفسه، لكل تشغيل.

#### البوابة تبحث عن العنصر باسمه المرسوم (2026-12-08)

`check:sim` يجد منزلق العزم بالاسم الذي يراه المستخدم: «مقياس ريختر (العزم)». وحين
صُحّح الاسم إلى «مقياس العزم (Mw)» — لأنّ Mw مقياس العزم لا ريختر — لم يجد المنزلق،
فانتهت مهلته بعد 12 ثانية وطبع 12 إخفاقًا حقيقيًا في موضعه: شريط مفقود عند ثلاث
قيم، وسقف PGA، وسبعة حدود تُقرأ بوسم واحد. البوابة كانت محقّة: لا تقيس ما لا تجده.

الإصلاح إعادة توجيه الباحث إلى الاسم الجديد، لا تمديد المهلة ولا تخفيف الشرط. وأول
سطر في الإخفاق سمّى الشريط المفقود («الشرائط لم تُركَّب خلال 12061ms — … مقياس
ريختر (العزم)…»)، فدلّ على السبب من سطر واحد.

القاعدة: كل اسم مرسوم تبحث به بوابة هو جزء من سطح ذلك الاسم. قبل دفع أي تغيير في
اسم زر أو منزلق أو تبويب، ابحث عن النصّ القديم في `scripts/`: كل تطابق هو بوابة
ستسقط عند أول تشغيل، ووقوعها بعد الدفع يعني تشغيلًا أحمر على main.

#### حراسة النصّ المرسوم: `check:rendered` (2026-12-08)

على `#/quake` كانت منطقة حيّة تنطق «الشدة المقدرة [object Object] على مقياس
ميركالي»: قالبٌ أدخل الكائن كلّه بدل خاصيّته. الحبر مقصوص (`sr-only`)، فبوّابة
التباين والتخطيط لا ترى شيئًا؛ والنصّ نصّ حقيقي، فبوّابة النسخ وقائمة الكلمات
ترى جملة سليمة؛ والقارئ الوحيد الذي يلقاه قارئ الشاشة. هذه الحالة لا تمسكها أي
بوّابة قائمة بحكم بنيتها، فوجبت واحدة.

ما يُفحص: ثلاث طبقات في كل مسار، لا عيّنة — `مرسوم` (innerText داخل main)،
و`sr-only`، و`[aria-live]`. ويطبع الفحص في كل تشغيل ما غطّاه:
«مرسوم ٣٣٩٠٥ محرفًا · sr-only ١١ عنصرًا · مناطق حيّة ٧ عنصرًا». نجاحٌ لا يقول
أيّ نصّ نظر إليه ليس دليلًا على أنّه نظر إلى موضع العلّة.

الرموز: `[object Object]`، `undefined`، `NaN`، `null`، `None`، `True`، `False`،
`{{`، `}}`، `%s`، `${`، `&amp;`، `&#` — الأربعة الأولى رُصدت فعلًا، والبقية
نفس العلّة بلغة أخرى أو قالب لم يُنفَّذ. وقاعدة أعمّ: كلمة لاتينية صغيرة داخل
نصّ عربي، تُمسك ما لا تُمسكه قائمة (معرّف شارد، مفتاح لم يُترجم). تُستثنى وحدات
القياس (`km`، `kg`، `cm`، `mm`، `ms`، `g`، `m`، `s`، `pa`) لأنّها لاتينية بحقّ
في نصّ عربي، والرموز العلمية الكبيرة (`VEI`، `Mw`، `PGA`، `SiO₂`) لا تدخل
القاعدة أصلًا لأنّها ليست صغيرة.

الغرس: `RENDERED_PLANT=1` يحقن «[object Object]» في منطقة حيّة، والفحص يخرج
بـ«✓ الغرس كُشف: ٦ إصابات»؛ ولو مرّ أخضر لكان فحصًا لا يكشف. جُرِّب قبل الاعتماد.

حدّ الادّعاء: تعداد مناطق `aria-live` (٧ عناصر) يُثبت أنّ النصّ يقع في عنصر
يُعلَن عند تغيّره، ولا يُثبت أنّ إعلانًا وقع فعلًا — لا قارئ شاشة في المتصفّح
المروَّس. الادّعاءان لا يُخلطان.

#### تصنيف ثانٍ في الحراسة نفسها: نصّ صحيح مرسومًا وخطأ مقروءًا (2026-12-08)

تسمية التعليل في الاختبار تنتهي بنقطتين داخل وسم مستقل، فيقرأ القارئ
«الشرح العلمي:الصفيحتان» جملةً واحدة: الهامش في التخطيط يفصل، والفراغ في النصّ
لا وجود له. الصنف نفسه الذي أنتج `[object Object]` — النصّ يُقرأ لا يُرى.

أُضيفت قاعدة إلى `check:rendered`: نقطتان أو فاصلة أو فاصلة منقوطة يلتصق بها
حرف بلا فراغ. والقاعدة تُقاس على `innerText` المجموع لا على الوسوم المرسومة،
لأنّ الوسوم تفصل والقراءة لا تفصل.

وللغرس صنفان الآن، وكلٌّ يُشترط على حدة: حقن «[object Object]» وحقن
«ميركالي:قوي» في منطقة حيّة. النتيجة على البناء الحالي: «٩ إصابة للكائن
المُسلسَل و٣ للنقطة الملتصقة». غرسٌ واحد كان سيترك القاعدة الثانية غير مُثبتة.

#### تدقيق الغرس: أي بوّابة شوهدت حمراء؟ (2026-12-08)

بوّابة لم تُشاهَد حمراء مرّة هي بوّابة جُرِّبت لا اختُبرت. جُردت ٣٢ بوابة،
ووجدت ٢٢ تحمل نوعًا من التحكّم السلبي، وتسعًا لا تحمله بالاسم. ثم قُرئت التسع
واحدة واحدة، لأنّ الاسم ليس الحكم: `check-notes` كان يحمل «النموذج السلبي»
داخله ولم تره مطابقة الاسم.

ما أُضيف في هذه الجولة، ولكلٍّ غرس يُشترط أن يُرى أحمر:

| البوّابة | الغرس | ما ظهر |
| --- | --- | --- |
| check:numerals | كتابة «١٢٣» في ملف داخل `src/` | «١ إصابة»، والملف يُرفع بعدها |
| check:vocab | كتابة كلمة قسم بيدها في `src/__plant-vocab.tsx` | «١ إصابة» |
| check:model | زحزحة معامل التوهين b بمقدار +0.4 في نسخة من المصدر | ١٠ إخفاقات |
| check:dist | إدخال مرجع إلى ملف غير موجود في `index.html` ثم إعادته | «١ مشكلة» |
| check:data | مؤشر جواب خارج نطاق خياراته في نسخة من `content.ts` | «١ إخفاق» |

قاعدتان تكرّرتا في أثناء العمل، وكلتاهما أمسكتها التجربة لا القراءة:
1) كتلة الغرس تُوضع **قبل** مخرج الإخفاق، وإلا خرجت البوّابة حمراء بالطريقة
العادية ولم يُطبع سطر «الغرس كُشف» — فيبدو الغرس إخفاقًا حقيقيًا. وقع هذا في
`check-model` و`check-data` كلتيهما.
2) الغرس يجب أن يكون شرطًا بنيويًا لا كميًا: زحزحة نسبة طبقة في `content.ts`
لم تُسقط شيئًا (الفحص يقارن نسب الوشاح والنواة، والقشرة مستثناة بالقصد)، أما
مؤشر جواب خارج النطاق فأسقطه فورًا. الغرس الذي يمرّ قد يعني أن الشرط غير
مُقاس، لا أن الغرس ضعيف.

الباقي بلا غرس حتى الآن، وهو ستّ بوّابات كلها متصفّح: focus، overflow، print،
rays، stage، lab-verdict. تُعالج في الجولة التالية، ولكلٍّ منها غرس مرئي: إزالة
مؤشر التركيز، توسيع عنصر، إخفاء جسم المختبر في وسائط الطباعة، زحزحة ثابت في
ماسح الأشعة، تحريك وسم، وتبديل رقم في `data-stations`.

## غرس الطباعة ولقطة الصفائح (2026-12-08)

`check:print` كان مكتوبًا وغير موصول بـ`verify:render`، فمرّ أخضر ضمنيًا وهو أحمر:
صفحة الصفائح تطبع 8 أسطر بأرضية 10. وُصل الآن، وثلاثة أغرس فيه:

| الغرس | ما يسقطه | ما لم يُثبته |
|---|---|---|
| `PRINT_PLANT=1` (إخفاء `.lab-stage`) | عدّ أسطر النصّ في 3 من 7 مسارات | المسارات الأربعة التي تطبع جسمها خارج `.lab-stage` |
| `PRINT_PLANT=uniform` (لقطة بلون واحد) | قياس تباين الصورة المستخرجة من PDF | أن اللقطة تتبع الحالة |
| `PRINT_PLANT=frozen` (تجميد أول لقطة) | فرق الصورة بين الحالة الافتراضية وبعد إطفاء «الأسماء» | التباين |

الصورة تُقاس بالبكسل: تُستخرج من PDF الطباعة (`pdfimages`)، تُفكّ PNG في العقدة،
ويُحسب الانحراف ومستويات السطوع. وجود `<img>` أو سلسلة base64 لا يُعدّ دليلًا.

عيب حقيقي كشفه تشغيل البوّابة: لوحة تحكّم الزلازل مكتوبة `sm:absolute`، وقاعدة
الطباعة كانت تطابق `.absolute` وحدها، فبقيت مثبّتة داخل مسرح ارتفاعه صفر وطُبع
منها أول شاشة: 10 أسطر من أصل 41. أُضيف `.print-flow` صريح إلى اللوحة (وليس
مُطابقة كل بادئة: `[class*=":absolute"]` جرّبتها فدفعت الورقة إلى مئات الصفحات).

## أغرس جديدة (2026-12-08)

| البوّابة | الغرس | ما لم يُثبته |
|---|---|---|
| `check-focus` | إلغاء كل حلقات التركيز | شقّ «لم يُبلَغ بالـTab» |
| `check-overflow` | عنصر أعرض من الشاشة | القصّ الرأسي، والتلميح المغطّي |
| `check-rays` | تحريف الكاوستيك في المرجع +3° | الفيزياء (لب سائل/صلب، عمق الحد) |
| `check-lab-verdict` | حذف أرقام الجملة المنقوشة | شقّ «الكرة تتبع المنزلق» |

## لا ترميز أسّي في نصّ مرسوم (2026-12-08)

`0.00e+0 g` ظهر مكان تسارع PGA قبل أوّل هزة: `pga < 0.001` كانت تشمل الصفر،
والصفر يُصاغ بـ`toExponential`. رُصد في إطار الطباعة، لا في أي بوّابة.

- صياغة العرض انتقلت إلى `src/utils/format.ts` (`pgaText`، `numText`): لا دالة
  عرض تُخرج أسًّا، والصفر «0.000».
- `check:rendered` صار يرفض `\d(.\d+)?[eE][+-]?\d` في النصّ المرسوم والمنطوق
  والحيّ، مع غرس `RENDERED_PLANT=expo` شوهد أحمر (12 إصابة في 12 مسارًا).

## طباعة الزلازل: ما لا يمسكه عدّ الأسطر (2026-12-08)

الورقة كانت تطبع لوحة التحكّم كاملة، لكن صناديق `sm:absolute` (زرّ الإطلاق
والراسم) بقيت مثبّتة أسفل المسرح، فطُبعت **فوق** اللوحة: نصّ على نصّ. عدّ
الأسطر يمرّ لأن كل النصّ موجود؛ العيب أنه مرسوم فوق غيره.

- `.print-flow` أُضيف إلى الصندوقين، فتدفّقا بعد اللوحة.
- راسم الموجات صندوق أداة حيّة: قماشه مخفي في الطباعة، فبقي عنوانه وحده على
  صفحة كاملة. يُخفى كلّه على الورق (`print:hidden`).
- الفحص المطلوب لهذا الصنف (تراكب وتجاوز أفقي في وسائط الطباعة عند عرض 794)
  أُضيف إلى `check:print` في `a06e1a0`: 242 صندوق نصّ، 0 تراكب و0 تجاوز، مع
  قائمة استثناءات مسمّاة (0 مدخلات) وغرس `PRINT_PLANT=overlap` يعيد صندوقًا
  إلى `absolute` فيُسمّى الصندوقان المتصادمان.

## غرس المشهد (check:stage) واعتماد الطباعة في CI (2026-12-08)

`check:stage` كانت أكبر بوّابة بلا غرس: 508 سطرًا، 25 شرطًا، ولا دليل واحد على
أنها ترى عيبًا في المشهد. أُضيف `STAGE_PLANT=stage-inflate`: يُسمِّن شريط الوشاح
العلوي **المرسوم** (نصف قطره × 0.82) ويُعاد بعد كل رسم من React، فتصير السماكة
المرسومة لا تطابق بيانات الشريط.

- الشرط ليس «أخفق شيء»: الغرس لا يُعدّ كشفًا إلا بإخفاق يسمّي `upper-mantle`
  و«سماكة» معًا. بوّابة تُخفق لسبب آخر لا تُثبت أنها ترى هذا العيب.
- شوهد أحمر: `✗ «upper-mantle»: سماكة الشريط المرسومة لا تطابق بياناته`، وسطر
  الغرس `✓ الغرس «stage-inflate» كُشف` قبل قائمة الإخفاقات (الموضع المطلوب).
- في CI يُمرَّر `STAGE_PLANT_CI=1` فيُطبع السطر بوصفه أحمر مقصودًا، لا انحدارًا.
- الاختيار في `workflow_dispatch` صار `[none, print-hide-stage, print-uniform,
  print-frozen, stage-inflate]`، والافتراضي `none`.

**اعتماد CI:** أوّل تشغيل بلغ `check:print` (cb2d063) أخفق بـ«أحتاج pdftotext
وpdfinfo (poppler-utils)». البوّابة لم تكن معطوبة — لم تُبلَغ قبل ذلك، لأن كل
تشغيل سابق سقط في بوّابة أبكر (numerals، contrast). أُضيفت خطوة في مهمّة
`gates`: `apt-get install -y poppler-utils`، وهي نفس الأداة التي تُقاس بها
محليًا. لم تُغيَّر البوّابة ولم تُخفَّف: البديلان المرفوضان هما الخروج «لم تُقس»
(أخضر لم يقس شيئًا، وهو العيب الذي تُوجد البوّابة لمنعه)، واستبدال poppler
بمستخرج JS (فتقيس البوّابة بكود غير الذي أقيس به، فيفقد اتفاق المحلي وCI معناه).

**حدّ الطباعة في CI (1f4614a):** بعد أن توفّر poppler بلغت البوّابة الطباعة فعلًا،
فانقضى السقف الزمني مرّتين على `quake` و`volcano` (`spawnSync google-chrome
ETIMEDOUT`) بينما طُبعت 5 مسارات من 7 في الجلسة نفسها. خمس تنجح واثنتان تتوقّفان
مرّتين ليستا صفحتين ثقيلتين، بل جهازًا توقّف. تغييران، ولا أحدهما يخفّف حكمًا:

- `--disable-dev-shm-usage`: مساحة `/dev/shm` على GitHub Actions صغيرة، وكروم
  يتوقّف بلا رسالة عند امتلائها.
- السقف 90 ← 180 ث، وهو حدّ تعليق لا حدّ سرعة: البوّابة تحكم على الـPDF، والطباعة
  المحلية 14–27 ث، فـ180 ث لا تمرّر صفحة فاشلة، إنما تمنح آلة CI وقتًا بدل أن
  يُترجم بطؤها إلى «الصفحة لا تُطبع».
- الرايات صارت في مصفوفة واحدة: المحاولة الثانية كانت نسخة حرفية من الأولى.

## قاعدة مصطلح مقيَّدة بمسار (2026-12-08)

`check:rendered` صار يحمل قائمة `TERMS`: لكل مدخل مسارٌ وكلمةٌ ممنوعة وسببٌ.
المدخل الوحيد الآن: في `waves` لا تُرسم «البؤرة»، لأن تقاطع دوائر المحطات على
السطح يعطي **المركز السطحي**، والموسوعة تعرّف البؤرة بأنها «النقطة داخل باطن
الأرض». القاعدة مقيَّدة بالمسار عن قصد: مختبر الزلازل يقول «عمق البؤرة» عن عمق
صحيح، فمنع الكلمة في التطبيق كلّه كان سيمنع جملة سليمة.

الغرس `RENDERED_PLANT=epicenter` يحقن «حُدد موقع البؤرة…» في صفحة الموجات،
والفحص لا يخرج أخضر: `✓ الغرس كُشف: 1 إصابة لمصطلح «البؤرة» في مسار الموجات`.

درس من كتابته: أُضيفت القاعدة أول مرة فمرّ الغرس **أخضر بلا إصابة**. السبب أن
`got.drawn` نصّ واحد لا مصفوفة، والتكرار `for (const s of list)` عليه يمرّ
محرفًا محرفًا، فلا يجد `indexOf` شيئًا. الغرس هو ما كشف ذلك؛ قاعدة بلا غرس
كانت ستبقى خضراء إلى الأبد وهي لا تفحص شيئًا. القاعدة الآن تلفّ المرسوم في
مصفوفة، والفرق مكتوب في تعليق عندها.

## نقرة باردة ونقرة دافئة في رحلة الاختبار (2026-12-08)

`check:journey` كان يحكم على **كل** نقرة بحدّ 300 مللي. أخفق على CI مرتين في
أوّل نقرة على الإجابة: 584 مللي (427809f) و697 (01b239e)، وفي تشغيلين آخرين
كانت 63 و12 مللي، والنقرة الثانية 6–27 مللي في كل التشغيلات. أي أن الحدّ كان
يقيس شيئين مختلفين في رقم واحد: أوّل تفاعل في صفحة باردة (يدفع ثمن JIT وأوّل
رسم لبطاقة الإجابة) والتفاعل الدافئ بعده.

- حدّ 300 مللي بقي كما هو، ويحكم النقرة الثانية وما بعدها.
- أوّل نقرة تُطبع رقمًا باردًا بحدّها الخاص **1500 مللي**، وهو حدّ تعليق لا حدّ
  سرعة: يمسك انحدارًا حقيقيًا (نقرة تعلّق) ولا يحاكم برودة الآلة.
- **الحدّ البارد ليس ميزانية أداء.** إن أراد تغييرٌ مستقبليّ أوّل نقرة أسرع،
  فذاك رقم آخر بدليله: تخفيض حدّ التعليق لتبدو نسخة سريعة هو الطريق نفسه الذي
  يجعل هذه البوّابة ضجيجًا مرة أخرى.
- يُطبع الرقمان في كل تشغيل (`answer 1 (cold) -> … (cold bound 1500)`)، فالسجل
  يتراكم بدل أن يُستنتج.

## مدخل المستشار في الشريط: مغلق بالأرقام (٨ ديسمبر ٢٠٢٦)

مدخل المستشار على سطح المكتب زرٌّ في شريط علوي رفيع (41px، يحجز 44px من main).
السؤال المفتوح كان: أيكون أرخص في كتلة الشريط العلوية بجانب أيقونة البحث؟ الجواب
قيس، لا استُنتج، على dist مبنيّ في Chrome بلا واجهة:

- الشريط عمود ثابت 76px خارج `main`. لا يفيض في الأحجام الثلاثة
  (`scrollHeight = clientHeight` = ارتفاع النافذة)، لأن قائمة الأقسام هي الابن
  المرن: 632px عند 1440x900، و500 عند 1366x768، و452 عند 1280x720.
- المرونة نفسها هي الثمن. اثنا عشر رابطًا في تلك القائمة، مقاسها التصميمي 48px:
  48.0px عند 900 (طبيعي)، **37.3px عند 768**، **35.8px عند 720** — أي أن الشريط
  مضغوط أصلًا تحت مقاسه في الحجمين الصغيرين.
- زرٌّ 40px وفاصله يأخذ 40px من القائمة: 460 عند 768 و412 عند 720، فيصير الرابط
  34.3 و30.8px. الرابط يحتاج نحو 35px (أيقونة 18 + فاصل 4 + نصّ 11) قبل أن يبدأ
  نصّه بالقصّ: عند 768 على الحدّ تمامًا، وعند 720 تحته.
- المقابل: الشريط العلوي يأخذ 44px من ارتفاع main في كل مسار سطح مكتب، وهي بالضبط
  سطرا القصّ المسجّلان بسبب في `07eb0e8` (layers@1440 من ١ إلى ٣، rock@1440 من ١
  إلى ٢). إزالته تُعيدهما إلى ١.

**القرار: الشريط العلوي يبقى.** المقايضة مرفوضة بنصّ صاحب المشروع: «صفحة تُمرَّر
سطرًا أبعد هو شخص يُمرِّر؛ شريط تُقصّ فيه التسميات هو شخص لا يستطيع قراءة القائمة.»
أي أن 44px من ارتفاع الصفحة مقابل تسميات مقصوصة عند 720 ليست مقايضة بل نقل للضرر
إلى موضع أصعب رؤيةً وأصعب تراجعًا. لا يُعاد فتح هذا القرار على قوّة حدس: الأرقام
أعلاه هي ما يُقرأ قبل أي إعادة نظر، ومَن يريد 44px عائدة يبدأ بمعالجة سعة الشريط
عمدًا (القسم السابق) لا بضغطه.

## الأثر المشتقّ يُشتقّ في البوّابة (٨ ديسمبر ٢٠٢٦)

`docs/claims.md` جدول مولَّد من `src/data/content.ts` و`docs/claims-reviews.json`.
وجدته بعد ثلاث إعادات كتابة (البنود ١ و٢ و٤) يصف جملة بيناتوبو القديمة: البطاقة
تقول «من الصخور والرماد» والجدول يقول «من الرماد». جدول مراجعات يصف نصًّا لا يُشحن
يقرأ كتغطية وهو ليس تغطية، ولا أحد يشكّ في جدول مكتمل.

`check:claims` يُعيد التوليد ويقارن. رسالته تقول ما قاسه وما لا تقيسه: تطابق الجدول
مع المولَّد، لا صحة الادّعاءات. غرسه `--plant` يزرع فرقًا في نسخة الذاكرة فتُخفق.
وهو في `verify:code` فتشغّله `npm run prepush` محليًا في أقل من ثانية.

القاعدة: كل ملف مولَّد في المستودع له فحص يقارنه بمولّده. النمط الذي أضرّ مرتين في
ليلة واحدة — تحويل الأرقام الشامل الذي أعطب غرسه، والجدول الذي لم يُعَد توليده —
واحد: أثر مشتقّ لا يعيد أحد اشتقاقه. الفحص يجعله يُشتقّ أو يُخفق.

## العدد المكتوب بيد يتقادم، فليكن مقروءًا من مصدره (٩ ديسمبر ٢٠٢٦)

ترويسة `reading-state.md` كانت تقول ٣٤ فحصًا (١١ مصدرًا و٢٣ عرضًا)، والحقيقة
١٣ و٢٩. الرقم كان صحيحًا يوم كُتب، وخالف من البوّابة التالية. والعدد في تعليق
`Misconceptions.tsx` («واحد وعشرون خطأً في سبع وحدات») تقادم بالطريقة نفسها بعد
أن صارت تسعًا وسبعًا وعشرين.

- `check:inventory` يفكّ `verify:code` و`verify:render` من `package.json`، ويقرأ
  الأعداد الثلاثة من الترويسة، ويُخفق إذا اختلفت. أمسك نفسه عند وصوله: صار
  العدد ٤٥ و١٦ بعد أن أُضيف، والترويسة كانت تقول ٤٤ و١٥.
- والقاعدة أوسع من الترويسة: أي عدد يصف مجموعةً تُبنى من الشيفرة يُقرأ من
  الشيفرة. التعليق الذي يحمل عددًا يتقادم بلا صوت لأن لا بوّابة تقرأ التعليقات.

## Mw قوة، لا شدة (٩ ديسمبر ٢٠٢٦)

المعجم يعرّف الاثنين منفصلين: «مقياس العزم الزلزالي Mw» قوةً (طاقة منبعثة)،
و«الشدة الزلزالية (ميركالي)» مقياسًا وصفيًّا من I إلى XII لآثار الزلزال على الناس
والمباني. والاختبار يسأل الفرق صريحًا: «الشدة تتغير من مكان لآخر، بينما القوة رقم
واحد لكل زلزال». وثلاثة أسطر مرسومة كانت تخلطهما: بطاقة الرئيسية «أقصى شدة زلزال
بالمحاكاة (Mw) 9.5»، وسطر تقرير المختبر «شدة 7.2 Mw»، وسطر حالة التطبيق للقارئ
الصوتي «الزلزال: شدة 7.2 Mw». رقم صحيح معلَّق على الكمية الأخرى — العائلة نفسها
التي يسمّيها هذا الملف متكررةً.

- `check:mw-wording` يقرأ كل سطر مرسوم في `src` ويفشل إذا وقعت «شدة» داخل 32 محرفًا
  من «Mw». الغرس `MW_WORDING_PLANT=1` يحقن سطرًا مخالفًا فيُخفق ويسمّيه.
- وحدّه: يقيس التجاور لا المعنى. الجملة التي تقابل الاثنين («الشدة على السطح تختلف
  والقوة لا») تبعد أكثر من النافذة فلا تُغرَق، وجملة تخلط بينهما على مسافة أطول
  تمرّ. ولا يحكم على صحة الرقم ولا على الترادفات التي تأتي بلا Mw (مقدار، عزم).

## الورقة تجد تصحيحها أو تُخفق (٩ ديسمبر ٢٠٢٦)

ورقة الأخطاء الشائعة تُطبع من ثلاثة أزواج لكل وحدة: ما يقوله الطالب خطأً،
والتصحيح. والتصحيح لا يُكتب في `teaching.ts`، بل يُسحب من بنك الوحدة بشرط مطابقة
لفظ السؤال. فإعادة صياغة سؤال في البنك تُبقي `teaching.ts` على لفظه القديم،
فتُطبع الورقة بلا تصحيح أو بتصحيح سؤال آخر، ولا يفشل شيء.

- `check:teaching-links` يفحص هذا الشرط وحده: ٢٧ خطأً في ٩ وحدات، كلٌّ منها يجد
  سؤالًا واحدًا بالضبط. الغرس `TEACHING_PLANT=dangling` يُخفق ويسمّي الوحدة.
- ولا يقيس صحة السؤال ولا التصحيح: تلك تُقرأ، ويُقال ذلك في مخرجاته.

## أرقام نثر الخطط تُقارن بمصادرها، والجمل تُقرأ (٩ ديسمبر ٢٠٢٦)

نثر الخطط في `teaching.ts` أكبر سطح مطبوع بلا مراجعة ادّعاءات. والفحص يأخذ نصف
المشكلة الذي يُقاس: كل رقم مكتوب بيد في الخطة يجب أن يوجد في بيانات وحدته —
بنكها ومعجمها ومجموعتها (الطبقات، الصفائح، الكوارث).

- الرقم المأخوذ من ثابت (`${SILICA_RANGE.max}`) لا يُعدّ مكتوبًا بيد: قيمته من
  الثابت الذي يقرأه المنزلق، وهو الشكل المطلوب. الغرس `PLAN_NUMBERS_PLANT=1`
  يحقن 9876 فيُخفق ويسمّي الموضع.
- **وما لا يقيسه يُقال في مخرجاته**: تسع وثلاثون جملة بلا أي رقم تُسمّى واحدةً
  واحدةً، وهي خارج الفحص. ولا يحكم على موضع الرقم: رقم موجود في الوحدة ومعلَّق
  على كمية أخرى يمرّ من هنا.
- والدليل على الحدّ: خطة الزلازل قالت «ارفع القوة درجة واحدة… الجواب ألف ضعف»
  والدرجة ٣٢ ضعفًا. الرقم مكتوب كلمةً، فلم تره البوّابة، وأمسكته القراءة.

## البطاقة تسمّي الأطوال التي تقبلها الورقة (٩ ديسمبر ٢٠٢٦)

بطاقة الرئيسية كانت تقول «خطة حصة: خمس وأربعون دقيقة لكل وحدة، من ملاحظتها، على
ورقة واحدة». كل كلمة فيها صادقة، والجملة كوعد كاذبة: الورقة تقبل ٤٠ و٤٥ و٥٠
(`PERIODS` في `LessonPlan.tsx`، و٤٥ هو الافتراضي حين لا يُذكر `p=` في الرابط)،
فالمعلم يقرأ طولًا واحدًا حيث الورقة تقبل ثلاثة. وهي عائلة هذا الملف نفسها: قيمة
صحيحة معلَّقة على كمية أخرى.

- `check:plan-card` يقرأ النصّ المرسوم في رابط `#/plan` من `Home.tsx` (بعد نزع
  الوسوم والسمات والتعبيرات، فلا تدخل أرقام Tailwind)، ويقرأ `PERIODS` من
  `LessonPlan.tsx`، ويُخفق إن اختلف العدد أو القيم أو الترتيب. الغرس
  `PLAN_CARD_PLANT=1` يُسقط الطول الأخير فيُخفق.
- **وما لا يقيسه يُقال في مخرجاته**: «على ورقة واحدة» يقيسها `check:plan-print`
  (صفحة A4 واحدة لكل طول، كلٌّ يُطبع على حدة)، لا هذه البوّابة؛ وبقية الجملة نثرٌ
  يُقرأ.
- والدليل على أن البوّابة ترى العيب الذي وُجدت له: شُغّلت على الشجرة قبل الإصلاح
  فقرأت النصّ القديم وأخفقـت — «البطاقة تسمّي لا طولًا، والورقة تقبل 3».

## وحدة مكرّرة في نصّ لا يراه أحد (٩ ديسمبر ٢٠٢٦)

المنطقة الحيّة على `#/layers` كانت تنطق «العمق 660 – 2890 كم كم»: `depthKm` يحمل
«كم» في بياناته، والقالب أضافها مرة ثانية. النصّ sr-only، فلا عين تراه ولا بوّابة
كانت تنظر إليه، وقارئ الشاشة يقرأه مرتين.

- `check:route-state` تنقر زرّ الطبقة الثالث وتشترط أن تحمل المنطقة الحيّة اسم
  الطبقة، وأن يحمل الرابط `layer=`، وألّا تحمل وحدة مكرّرة. والدليل: شُغّلت قبل
  الإصلاح فقرأت «اختيار الطبقة: المنطقة الحيّة تقول «كم كم» — الوحدة مرتين في
  «الوشاح السفلي: العمق 660 – 2890 كم كم…»».
- وأُضيف إلى `check:rendered` فحص وحدة مكرّرة في المرسوم والحيّ وsr-only، لكن
  **حدّه أنّه يقرأ الحالات التي تُفتح عند التحميل**: النصّ المعطوب كان يظهر بعد
  اختيار طبقة، فلم يره. البوّابة التي تنقر هي التي أمسكته.

## اختيار الصفيحة: طريقان إلى حالة واحدة (٩ ديسمبر ٢٠٢٦)

`check:route-state` تقيس الآن أن اختيار الصفيحة من القائمة ومن القماش يصل إلى
الحالة نفسها: تُقرأ أسماء الخيارات من `[data-plate-select] option[data-plate-id]`
(لا من نسخة في البوّابة)، ويُختار خياران، ويُشترط أن يكون نصّ اللوحة
`[data-selected-plate]` مساويًا لنصّ الخيار حرفًا بحرف وأن يحمل الرابط `p=<id>`؛ ثم
يُنقر القماش عند مرساة صفيحة أخرى (`window.__plateAnchors()`) ويُشترط الأمر نفسه.

- الغرس: تغيير كلمة واحدة في نصّ اللوحة يُخفق البوّابة في المواضع الثلاثة —
  «الصفائح: الخيار يقول «صفيحة المحيط الهادئ» واللوحة تقول «صفيحة المحيط الهادئ —»
  — نسختان افترقتا».
- وما لا تقيسه: أن يكون الاختيار مفيدًا، وأن يفهم القارئ الملاحظة. تقيس أن النصّ
  واحد وأن الحالة واحدة.
- ولماذا قائمة لا صفّ أزرار: صفّ ١٣ زرًّا في عمود ضيّق قصّ أربعة أسماء، فأخفق
  `check:contrast` («تخطّى 4 نصًّا مقصوصًا والخطّ 0 — قفزة في القصّ»). البوّابة
  كانت محقّة، والاختيار صار قائمة أصلية تأخذ سطرًا.

## كل مسار يوصف بنفسه (٩ ديسمبر ٢٠٢٦)

`<meta name="description">` كان وسمًا واحدًا في `index.html` لكل الرابط: يسمّي
الطبقات والزلازل والبراكين والصفائح والاختبار والموسوعة والسلامة، ولا يسمّي
الموجات والصخور والزمن والكوارث، ولا يصف الصفحة التي فُتحت. والعنوان كان يتبع
المسار وحده (`document.title` من `NAV`)، فالوسم يقول شيئًا والعنوان يقول غيره.
الفرق يُرى في تبويب المتصفح وفي نتيجة البحث، لا في الصفحة، فلم تمسكه بوّابة.

- الإصلاح: `desc` في كل عنصر من `NAV` (`src/nav.ts`)، مكتوب من كلمات صفحته
  المرسومة، ويضعه `App` في الوسم مع العنوان في الأثر نفسه. ووصف الرئيسية هو
  نفسه المكتوب في `index.html`، فيبقى للزائر بلا جافاسكربت وصفٌ صحيح.
- `check:rendered` تقيسه في اتجاهين: تقرأ `nav.ts` و`index.html` وتُخفق إن غاب
  وصف، أو لم يسمِّ الوصفُ صفحتَه، أو شارك مساران وصفًا واحدًا، أو اختلف وصف
  الرئيسية بين الملفّين؛ ثم تفتح كل مسار وتقارن الوسم المرسوم بوصف مساره.
- الغرس `RENDERED_PLANT=metadesc` يكتب وصف الرئيسية على صفحة الطبقات، فيُقرأ
  إخفاقًا: «layers: الوصف المرسوم «جيولاب — منصة…» ليس وصف المسار «محاكاة طبقات
  الأرض…»».
- وما لا تقيسه: صحة العربية ولا صدق الوصف ولا طوله الأمثل — تقيس أن الوصف لكل
  مسار، وأنه يسمّي صفحته، وأنه ليس وصفًا مشتركًا، وأنه بين ٦٠ و٢٠٠ محرف. أما
  أنه يصف الصفحة فعلًا فذاك يُقرأ.

## الاختيار في اللوحة يكتب رابطه (٩ ديسمبر ٢٠٢٦)

لوحة الخطة تقرأ طول الحصة من الرابط (`p=40|45|50`) و٤٥ هو الافتراضي، وكان زرّ
الطول يغيّر اللوحة وحدها ويترك الرابط كما فُتح. فالمعلم يختار ٥٠ ويطبع الورقة على
٥٠، ثم يحدّث الصفحة أو يرسل الرابط لزميل، فيصل الطول ٤٥ والورقة التي بين يديه
تقول ٥٠. وهذا عكس ما وُجدت له `check:route-state`: هناك الرابط يقود الشاشة، وهنا
الشاشة لا تقود الرابط، فحالة يعرفها الرابط تُفقد عند التحديث.

- الإصلاح: النقر يكتب `p=` في الهاش ويُبقي `m=` إن كان، بـ`history.replaceState`
  كما تكتب `SeismicLab` بؤرتها و`Worksheet` توليفتها؛ ويُبلَّغ `App` بالطول، فما
  في اللوحة وما في الرابط شيء واحد لا نسختان.
- `check:route-state` تقيس الآن الاتجاهين: خمس حالات قديمة (الرابط يقود الشاشة)،
  وحالتان جديدتان (`#/plan/quake` و`#/plan/quake?m=2`) تنقر «حصة ٥٠ دقيقة»، ثم
  تفتح الرابط الناتج من جديد، وتشترط أن يكون الزرّ المضغوط ٥٠ والمدّة المعروضة
  «٥٠ دقيقة» وأن يبقى `m=2` في الرابط.
- الغرس `ROUTE_WRITE_PLANT=1` يعيد الرابط بعد النقر، فيُقرأ إخفاقًا في الحالتين:
  «الرابط بعد النقر «#/plan/quake» ولا يحمل p=50».
- والدليل على أن الحالة ترى العيب: شُغّلت على الشجرة قبل الإصلاح، فقرأت بعد النقر
  الرابط `#/plan/quake` بلا `p=`، وأعادت إعادةُ التحميل الطولَ إلى ٤٥.
- وما لا تقيسه: صحة أرقام الخطة نفسها لكل طول — تلك يقرأها `check:plan-print`
  بورقة A4 لكل طول، وهذه البوّابة تقيس الرابط وحده.

## بوّابة لا تفرّق «العيب موجود» من «لم أستطع أن أنظر» تعلّم الناس أن يتجاهلوها (٩ ديسمبر ٢٠٢٦)

سقط `check:print` في CI (run 48330332909، 15:22:54) لأن كروم انقضى سقفه مرّتين على
معمل quake: `spawnSync google-chrome ETIMEDOUT`. وستة معامل طُبعت سليمة في الجلسة
نفسها، وقالت البوّابة نفسها إن 0 من 7 معامل بنصّ ناقص و0 إخفاق لقطة. أي أن الورقة
لم تُقرأ، لا أنها مكسورة — والرسالة كانت الأحمر نفسه الذي يعنيه «الورقة مكسورة».
والخطوة كلها استغرقت 22 دقيقة، فأُعيد تشغيل المهمة.

- صار للبوّابة ثلاثة مخرجات بأسماء وبرموز: 0 قِيس ومرّ، 1 قِيس وسقط (نصّ ناقص،
  صفحة بلا نصّ، ورقة انتهت في ثلثها، تصادم)، 2 **تعذّر القياس** — كروم لم يُكمل
  الطباعة في محاولتين، فالبوّابة لم ترَ الورقة.
- الرمز 2 يُفشل البناء كالرمز 1، لأنه ليس شهادة سلامة، لكنه يقول شيئًا آخر: «أعد
  التشغيل»، لا «أصلح الورقة». وحين يقع الاثنان معًا يُسمّى كلٌّ منهما في السطر نفسه.
- المحاولة الثانية كانت موجودة قبل هذا (سقف 180 ثانية لكل محاولة، والطباعة المحلية
  14–27 ثانية)، فالمطلوب لم يكن محاولةً أخرى بل **اسمًا مختلفًا** لما يقع بعدها.
- الإثبات: `PRINT_UNMEASURED_PLANT=1` يجعل السقف 1 ملّي ثانية فينقضي حتمًا؛ قُرئ
  الرمز 2 ورسالته «تعذّر القياس، لا حكم على الورقة: 7 من 7 معملًا لم يُطبع أصلًا».
  وغرس النصّ القديم ما زال يُقرأ رمز 1، فلا يُخلط الاثنان.
- وما لا يقيسه: لا يفرّق سبب تعذّر القياس (جهاز بطيء، ذاكرة، انهيار كروم)، ولا
  يعيد المحاولة أكثر من مرّة — تعمّدًا: إعادة المحاولة إلى ما لا نهاية تُخفي جهازًا
  معطوبًا، والرمز 2 يسمّيه.

## الصخر لا يحترق: «حارق» للسحابة والتدفق، لا للصخر (٩ ديسمبر ٢٠٢٦)

المعجم يعرّف الماغما «صخرًا منصهرًا»، ويصف صخور التدفق البيروكلاستي بأنها
«ملتهبة»، ويستعمل «حارق» للسحابة والتدفق. وكان تعريف التدفق البيروكلاستي يقول
«الغاز والرماد والحصى **الحارق**» — والحصى صخر، والصخر ينصهر أو يلتهب ولا يحترق.
اسمٌ صحيح معلَّق على الشيء الآخر، في صوت التطبيق نفسه لا في صوت الطالب.

- `check:hot-rock` يقرأ كل نصّ مرسوم في `src`، ويُخفق إذا وقع «حارق» داخل 24 محرفًا
  من اسم صخر (صخر، صخور، صخرة، حصى، حصاة، حجر، حجارة، بازلت، جرانيت، ريوليت).
  الغرس `HOT_ROCK_PLANT=1` يحقن سطرًا مخالفًا فيُخفق ويسمّيه.
- **ويستثني `src/data/teaching.ts` صراحةً**، ويقول ذلك في مخرجاته: نصّ الطالب هناك
  يُحفظ بصيغته لا بصيغة الكتاب، وتصحيح مفرداته يمحو الشيء الذي وُجد ليحفظه. سؤال
  الطالب «الصخر الحارق» يبقى كما قاله.
- **وما لا يقيسه يُقال في مخرجه**: لا يحكم على المعنى — جملة تقول إن الصخر حارّ
  بكلمات أخرى تمرّ — ولا على صحة الجملة. يقيس التجاور لا الفهم.
- والدليل أنه يرى العيب الذي وُجد له: شُغّل على الشجرة قبل الإصلاح فقرأ
  `content.ts:141 «حارق» قريب من «حصى»` وحده، وأخفق.

## البوّابة التي لم تُشغَّل ليست بوّابة نجحت (10 ديسمبر 2026)

سقط تشغيل البوّابات (run 48552103163، 15:0x) في خطوة `sudo apt-get install
poppler-utils`: `E: Unable to locate package`, رمز 100. ولم تكن بوّابة واحدة قد
بدأت. المهمّة كلها قُرئت «أخفق»، والشجرة لم تُقس: 29 بوّابة رسم و18 بوّابة نموذج
بلا نتيجة، ولا سطر واحد يقول ذلك. والحالتان المحيطتان بالحادثة تُظهران أن هذا ليس
حادثًا واحدًا بل شكل عطب:

- في التشغيل السابق للحادثة (48550272735) كان الرمز 2 «تعذّر القياس» موجودًا في
  `check:print` وحده، فحين لم يستطع كروم الطباعة قال البوّابة كلامًا صحيحًا — لكن
  السلسلة `&&` في `verify:render` تُرجع أوّل رمز غير صفري، فالسجلّ كله يصير رقمًا
  واحدًا لا يقول أيّ فحص تعذّر وأيّها لم يُشغَّل أصلًا.
- وقبلها (48527385971، 48523473889) سقط التشغيل في منتصف البوّابات فقُرئ إخفاقًا،
  والفحوص التي لم تصل إليها لا ذكر لها.

فصار للبوّابات سجلّ واحد، `scripts/lib/gates-ledger.mjs`، يشغّل 47 فحصًا بنفس
الترتيب الذي كانت تشغّله الخطوتان، ويسجّل لكلّ فحص واحدة من أربع:

| الحالة | الرمز | المعنى |
| --- | --- | --- |
| نجح | 0 | الشيء المقيس سليم |
| أخفق | 1 | الشيء المقيس عطب |
| تعذّر القياس | 2 | البوّابة لم تستطع أن تنظر (اعتماد ناقص، سقف وقت، انهيار متصفّح) |
| لم يُشغَّل | — | لا نتيجة لهذا الفحص في هذه الشجرة |

- **السطر الأخير يسمّي الأربعة أعداد**، ويسرد أسماء ما أخفق وما تعذّر قياسه وما لم
  يُشغَّل. والمهمّة تُفشل إن كان أيٌّ من الثلاثة الأخيرة أكبر من صفر: تعذّر القياس
  ليس شهادة سلامة، ولم يُشغَّل ليس شهادة سلامة، والقارئ لا يحتاج أن يستنتج ذلك.
- **خطوتا الاعتماد صارتا `continue-on-error: true`**: غياب poppler أو Pillow لم يعد
  يُسقط المهمّة قبل أن تبدأ، بل تصل البوّابة إلى مكانها وتقول «تعذّر القياس» بنفسها،
  فيُقرأ السبب في سطر البوّابة لا في خطوة تثبيت لا يعرفها أحد.
- **و`check:print` صار يخرج 2 لا 1 حين يغيب poppler**، كحال كروم المنقضي سقفه:
  غياب الأداة ليس حكمًا على الورقة. (الرمز 2 يُفشل المهمّة كالرمز 1، لكنه يقول
  «أعد التشغيل» لا «أصلح الورقة».)
- **والحارس الأخير خطوة `always()`**: السجلّ نفسه قد يُقتل، وحينها لا سطر أخير.
  الخطوة تقرأ `gates-ledger.json` وتسأل: هل كل فحص متوقّع له نتيجة؟ وغياب التقرير
  نفسه يُقرأ «لم يُشغَّل» ويُفشل المهمّة. السجلّ يكتب التقرير بعد كل فحص لا في
  النهاية، فالتشغيل المقتول يترك ما وصل إليه مكتوبًا.
- **الإثبات، لا الادّعاء**: `GATES_SKIP_PLANT=check:words` يُقرأ «لم يُشغَّل» ويخرج 1؛
  `GATES_UNMEASURED_PLANT=check:words` يُقرأ «تعذّر القياس» ويخرج 1؛ و`PATH` بلا
  pdftotext يُشغّل `check:print` الحقيقي فيقرأ 2 ويسمّيه السجلّ «تعذّر قياسه» ويخرج 1؛
  وتقرير جزئي فيه فحصان من 47 يُقرأ `47 متوقّعًا · 2 له نتيجة · 45 بلا نتيجة` ويخرج 1؛
  وغياب التقرير كله يُقرأ `لا تقرير للسجلّ … 47 فحصًا بلا نتيجة`.
- **والقائمة المتوقّعة مكتوبة، لا مشتقّة**: `scripts/gates-expected.txt`، سطرًا لكل
  فحص. لم تُشتقّ من `package.json` عن عمد: المشتقّة تُنقص مجموعها عند الحذف بلا اسم،
  و46 فحصًا كلها خضراء تبدو نجاحًا تامًّا. السجلّ يقارن الاتجاهين قبل أن يشغّل شيئًا:
  فحصٌ في الملف وليس في `package.json` يُسمّى «حُذف من التشغيل؟»، وفحصٌ في
  `package.json` وليس في الملف يُسمّى «غير مسجَّل؟»، والعدد يُقرأ من الملف في السطر
  الأخير. وإضافة فحص تعني سطرًا هناك، لا رقمًا يُعدّل في مكان آخر.
- **`continue-on-error` على خطوتي الاعتماد لا يجعل تشغيلًا أخضر**: الخطوة تُسجَّل
  فاشلة ويمضي التشغيل، ثم تصل البوّابة المعنيّة إلى موضعها وتقول «تعذّر القياس»
  (أو تُخفق)، والسجلّ يُفشل المهمّة بسبب ذلك العدد نفسه — لا بسبب خطوة لاحقة وقعت.
  والدليل: `PATH` بلا pdftotext يقرأ `check:print` الرمز 2، فيُقرأ السطر
  «47 متوقّعًا · … · 1 تعذّر قياسه · 0 لم يُشغَّل» ويخرج السجلّ 1. وكذلك
  `check:contrast` صار يخرج 2 حين لا يعمل `contrast-ink.py` (لا python3 أو لا
  Pillow) بدل أن ينفجر فيُقرأ إخفاقًا في الصفحة.
- **وما لا يقيسه**: لا يحكم على صحة الفحص نفسه — بوّابة خاطئة تُشغَّل وتُسجَّل
  «نجحت» بلا اعتراض. السجلّ يعرف الوصول والحكم، لا الصواب.

## جرد السقوف: أيّ حدّ يُقاس على آلة سريعة ينقضي على بطيئة (10 ديسمبر 2026)

تشغيلان للسجلّ نفسه: 18 دقيقة على عامل (48559694541) و26 دقيقة على آخر
(48565030579). الفرق 44%، وهو كافٍ ليجعل أي سقف زمني مضبوط على الأول يسقط على
الثاني. لكن القياس، لا النسبة، هو ما يسمّي الخطر:

| البوّابة | التشغيل السريع | التشغيل البطيء |
| --- | --- | --- |
| التباين 18 مسارًا | 100 ث | 98 ث |
| التباين 8 مسارات | 57 ث | 53 ث |
| التباين 10 مسارات | 62 ث | 59 ث |
| تركيب الملخّص | 312ms | 310ms |
| طباعة quake | 93 ث | **280 ث** |
| طباعة volcano | **164 ث** | 85 ث |

فالفرق ليس بطئًا عامًّا في الجهاز: بوّابات التباين والملخّص لم تتحرّك. الفرق كلّه
في مسارَي طباعة، أحدهما أخذ محاولتين. وهذا يغيّر الجواب: ليس «ارفع كل السقوف»، بل
«سقف واحد كان على الحدّ، وموضوعه هو البند المفتوح أصلًا».

**الجرد، وما قيس عليه:**

| الحدّ | الموضع | القيمة | ما يحكمه | الحكم |
| --- | --- | --- | --- | --- |
| سقف محاولة طباعة | `check-print.mjs` | 180 → **300 ث**، محاولتان | PDF لمسار واحد | أبطأ طباعة **نجحت** في قياس: volcano 164 ث (48559694541)، فالسقف 1.8× لها. و3× (هامش التباين) = 492 ث للمحاولة، ومع محاولتين تتجاوز السقف العام وحده. **فهذا هو السقف الوحيد بلا هامش 3×، ويُقال صريحًا**: هو كاشف تعليق لا حدّ سرعة، والحارس الحقيقي هو السقف العام أدناه. |
| ميزانية البوّابة الطباعية | `check-print.mjs` | **900 ث** (جديدة) | البوّابة كلها | مشتقّة من مجموع مقيس لا من رقم مستدير: مجموع المسارات السبعة 302 ث (48559694541) و397 ث (48565030579)، وأسوأ حالة مرصودة بمسارَي الطباعة في أقصاهما معًا (quake 280 + volcano 164 + الباقي 45) = **489 ث**. فـ900 = 1.8× تلك الحالة و2.3× أسوأ مجموع. وبلا سقف عام: 7 مسارات × محاولتين × 300 = 70 دقيقة. عند الانقضاء تخرج 2 وتسمّي المنقضي. والسطر الأخير يطبع المجموع والسقف والهامش في كل تشغيل. |
| ميزانية شريط التباين | `check-contrast.mjs` | 24 ث/مسار + 15 إقلاع، وهامش 25% معلن | زمن الشريط | سقوف 447/255/207 ث والحدّ 335/191/155، والمقيس 100/62/57 ث — هامش 3× على العامل البطيء. لا تُمسّ. |
| مهلة CDP لكل نداء | contrast/search/sim 25 ث · rendered-text/text-layout 15 ث | لكل نداء لا لكل تشغيل | نداء واحد | لم تتغيّر بين التشغيلين؛ ليست على الحدّ. |
| سقف الفحص محليًا | `verify-local.mjs` | 300 ث، و**1200 ث لبوّابات الطباعة** | فحص واحد | السقف الموحّد كان يقتل الطباعة على آلة بطيئة ويسمّيها KILLED — إخفاق كاذب. صار لكل نوع سقفه. |
| المحاولات | contrast 3/مسار · touch 3 · print 2 | — | تقلّب | لم تتغيّر. |
| **بلا حدّ أصلًا** | `check-summary-print` · `note-print` · `plan-print` · `mis-print` · `ws-print` · `print-floor` | لا مهلة على كروم ولا على CDP | طباعة معلّقة تحجب حتى سقف المهمّة (360 د) | **الضمان المكتوب، لا الصمت**: لا سقف لكل بوّابة؛ السقف هو سقف المهمّة 360 دقيقة؛ والمهمّة المقتولة تُقرأ «لم يُشغَّل» من حارس `always()` في السجلّ — صادق وبطيء. **وجولة محدّدة بتاريخ**: 2026-12-17، لكل بوّابة سقف مشتقّ من مجموعها المقيس هي (كما اشتُقّ 900 لبوّابة الطباعة)، لا رقم مخترَع. |
| سقف خطوة البوّابات | `deploy.yml` | **3060 ث (51 د)**، ومعه `timeout-minutes: 51` | مهمّة gates كلها | مشتقّ من **1515 ث** (48616836414، أوّل تشغيل يحوي `check:tap`) ×2، والهامش 1710 ث. **والتشغيل التالي على الشجرة نفسها جاء 1350 ث (−10.9%)**، فهو أحدث قياس لا مصدر السقف: السقف مقصود على الأبطأ لا على الأحدث، وإلا نُصف الهامش على قراءة واحدة. الرقمان مكتوبان هنا معًا ليقرأ القارئ أيّهما المصدر وأيّهما أحدث، ولا يعيد الاشتقاق من 1350. |

- **الدرس المطبَّق**: السقف يُقاس على أبطأ تشغيل مرصود لا على أسرع، ويُسمّى هامشه
  في السطر نفسه (كما يفعل التباين). والسقف الذي لا هامش له ليس حذرًا، بل بوّابة
  تُخفق على جهاز مزدحم وتُقرأ عيبًا في الصفحة.
- **وحدّ فحص سير العمل نفسه**، مكتوبًا في `scripts/check-workflow.mjs`: إن حُذف
  `workflow-lint.yml` أو انكسر مُشغِّله، لم يبقَ في المستودع من يحرسه — ذلك سقف
  GitHub لا سقفنا. الفرق أن حذف ملف يظهر في الالتزام، واسم خطوة بنقطتين لا يظهر في شيء.

## A red that is not in the ledger is not recorded (2026-12-11)

The tap-radius gate's fourth shard — «a tap inside a drawn label names its plate» — was written,
run and **failed** on 1280: the anchors never settled («آخر حركة أكبر من 0.05 بكسل» after 4.5s of
waiting) and two label clicks named nothing («صفيحة أمريكا الجنوبية» and «صفيحة نازكا»). It was
then reverted so the gate count stays 55, which is right: a shard is not counted before it passes.

But the red itself existed only in a chat message, and a red that lives in a message dies with it.
So it is written here, with its numbers and the hypothesis to test first:

- **Where:** `scripts/check-tapradius.mjs`, a fourth shard at 1280×800; not registered in
  `package.json` and not in `scripts/gates-expected.txt` until it passes locally.
- **What failed:** `anchors()` never reached 0.05px between two readings, so every coordinate used
  afterwards was a coordinate of a moving scene; and two of four label boxes, clicked at their own
  centre, selected nothing.
- **Hypothesis, testable in two prints:** `spinOff()` clicks the first button whose text matches
  /دوران/. At 1280 that match may land on an element that is not the spin button, so the globe keeps
  rotating. Print the pressed button's own text, then read `__platePose` twice a second apart — if
  the pose moves, the spin is still on and the fault is the matcher, not the click.
- **Not yet known:** whether the two silent label clicks are a consequence of the motion or a second
  defect in `pick`'s label branch. The stability fix decides that; do not treat the second as proven.

The rule this entry records is general: **a measurement that failed is written where the next reader
looks, in the same commit that removed it** — otherwise the next run rediscovers it, or worse,
concludes it never happened.

**Closed (2026-12-11).** The hypothesis was wrong and the print said so: the pressed button reads
«دوران», and `__platePose` returned 3.574 twice with 0.00px of anchor movement. The real cause was
the shard clicking that button a second time — the toggle turned the spin back on, so the anchors
never settled. The shard now measures the pose before touching the button and only clicks when the
globe is moving. The negative control was wrong too: `choose(null)` leaves an existing selection
alone, so «the selection did not change» proved nothing; it now clears the selection first, then
clicks outside the box. And the first plant — a listener that emptied the select — did nothing,
because React rewrote the value from its own state; the plant that works swallows the click with
`stopImmediatePropagation` and reddens all four label clicks. Shard 4 is now registered
(`check:tapradius:4`), 56 checks: 21 source, 35 render.

## A right number describing the wrong quantity: the damping was in frames, not seconds (2026-12-11)

The tilt-and-damping slice shipped with `dampingFactor = 0.35`, chosen from a measured series
(0.05 → 290px coast, 0.20 → 96px, 0.35 → 37px). The number was right. The quantity it named was
not: `OrbitControls` multiplies the rotation delta by `1 - dampingFactor` **once per rendered
frame**, so 0.35 meant 18 frames, never a duration.

Measured on one tree, one gesture (140px drag), the series read from inside the page every 100ms:

| width | CPU throttle | fps | coast px | coast ° | settle s | frames to settle |
|-------|--------------|-----|----------|---------|----------|------------------|
| 360   | ×1           | 13  | 55       | 27.92   | 1.4      | 18               |
| 360   | ×4           | 7   | 47       | 27.92   | 2.6      | 18               |
| 1280  | ×1           | 5   | 50       | 9.69    | 3.5      | 18               |
| 1280  | ×4           | 2   | 61       | 9.69    | 7.6      | 18               |

Eighteen frames in all four. The throttle is the witness: same tree, same width, same gesture, and
four times the throttle doubled the time without touching the damping. The seconds were the
runner's frame rate. And the shipped 1.5s floor could only be met by a fast machine.

Two things followed, and both are recorded because each is a rule:

1. **The decay is now per second.** `frameDamping(base, dt)` (src/lib/time-damping.ts) returns
   `1 - (1 - base)^(dt × 60)`, so on 60fps `base` applies literally — the approved feel is kept
   exactly — and on 5fps the same wall-clock decay happens in fewer frames. Reference 60 because
   that is what a user sees today, not because 60 is sacred: 0.3s is the duration they see, and it
   is not to be replaced by a duration measured on a software-GL renderer.
   After the change: 360 → coast 1px/0.5°, settle 0.40s in 5 frames × 79ms; 1280 → 0px/0°, 0.40s in
   2 frames × 201ms. Same wall-clock drift on both, at 13fps and at 5fps.

2. **The gate stops asserting wall-clock seconds.** `check:tapradius:3` now measures at 360 and at
   1280, prints fps, dt and frame count beside every reading, and asserts `frames × dt` — the
   rendered time — plus a coast bound in **degrees** (6°, measured 0–0.5°), a unit that depends on
   neither the canvas width nor the frame rate. The pixel bound (60px, measured 0–2px) stays as the
   finger sees it. Degrees were added because the pixel coast is width-blind only by coincidence:
   measured 47–61px at both widths, while as a fraction of width that is 16.5% at 360 and 4.3–5.2%
   at 1280 — so a "17% of canvas width" bound would have been 197px at 1280, three and a half times
   what is measured, and would have passed a 150px regression. The relative threshold was the
   obvious fix and it was the wrong one; the measurement said so before the code did.

**The plant had to change with it.** Restoring the old per-frame application is invisible at 60fps
(`dt × 60 = 1`), so that plant would pass green on a fast runner — a plant that cannot be seen is
not a plant. The plant now weakens the damping tenfold in the served `time-damping` chunk
(`n * 0.1`), and reddens at any frame rate: coast 139px/370.65°, 2.88s rendered, against 1px/0.5°/
0.40s shipped.

The general rule this adds to the ledger, next to "a series that cannot fail is not a measurement":
**a true number can describe a quantity the reader does not think it describes.** 0.35 was right,
"1.4s" was right, and neither was a duration.

### التخميد في صندوق بلا GPU: يُقاس أو يُعلَن، لا يُخترع (2026-12-11)

تخميد المشاهد الثلاثة لا يُقاس في صندوق التشغيل هذا، والسبب مقيس: عدّاد حلقة
المشهد نفسه (`window.__sceneFrames`) يرسم **0.5 إلى 3.9 إطار/ث** في ستّ تركيبات
(360 و1280 × بركان/زلزال/طبقات). عند 0.5 إطار/ث يكون `dt` ثانيتين، فيستقرّ
التخميد في إطار واحد، والانزلاق 0.2° ليس فضيلة بل أثر جهاز لا يرسم.

فالقسم في `scripts/check-touch.mjs` يطبع القراءة ومعدّل الإطارات، ويرفض أن يحكم
تحت 20 إطار/ث، ولا يُشغَّل افتراضيًّا. يُشغَّل بأمر واحد على جهاز حقيقي أو مُصيّر
سريع:

    SCENE_SETTLE=1 sh scripts/lib/gate-run.sh scripts/check-touch.mjs

وعندها يحكم بالحدّين المعتمدين: انزلاق ≤40° واستقرار ≤1.5 ث زمنًا مرسومًا. وقاعدة
البوّابة نفسها: رقمٌ وُصف به كمّية ليست التي يظنّها القارئ لا يُبلَّغ.

### بند مفتوح: بصمة التباين تغطّي كل `src` — وهذا يكلّف قياسًا كاملًا لكل مسبار (2026-12-11)

`check:contrast` يرفض أن يقيس إن تغيّرت بصمة `src` أو `public` كاملةً
(`INPUT_ROOTS` في `scripts/check-contrast.mjs`). والرفض صواب في أصله: بناءٌ قديم
لشجرة قديمة قد يبقى مطابقًا للـdist فيُسجَّل قياسٌ لا يصف الشجرة. لكن الثمن
المتكرّر ليس صوابًا:

- إضافة مسبار قراءة واحد (`window.__sceneFrames`) في ثلاثة مكوّنات أبطلت الختم،
  فأُعيد قياس **18 مسارًا عند 360×780 مرّتين** (مرّة للطباعة ومرّة للتأكيد) و**8+8
  عند 1440×900 مرّتين** — أي أربعة تشغيلات كاملة من أجل أسطر لا تُرسم.
- تكرّر ذلك أربع مرّات اليوم، وكل مرّة بثلاثة إخفاقات حمراء في CI (`check:contrast`
  و`:wide` و`:wide:2`) لا علاقة لها بأي عيب صفحة.

**العيب في التصميم لا في البوّابة:** البصمة يجب أن تغطّي ما يؤثّر في الرسم —
الأنماط والخطوط والمكوّنات المرسومة والنصوص — لا كل ملف في `src`، ولا مسبارًا
مُعلَّقًا على `window`. وحتى يُصلَح: كل مسبار جديد يُكلّف أربعة تشغيلات، وهذا
مكتوب هنا حتى لا يُقرأ لاحقًا كتقلّب.

**لم يُصلَح اليوم، ولا يُصلَح بتخفيف الرفض:** إسقاط الرفض يفتح الباب الذي وُجد
ليُغلق. يُصلَح ببصمة على ما يُرسم، مع إثبات أن مسبارًا لا يُغيّرها وأن لونًا
يُغيّرها.

### متى تُدفع دفعة والختم مطلوب: استثناء بشرطين (2026-12-11)

القاعدة: لا دفع و CI يعمل. السبب مقيس: دفعٌ أثناء تشغيل يُلغيه
(`861bf67` أُلغي بـ`b29be85`، و`c57099d` أُلغي بـ`6240b3d`)، فيضيع حكم كامل
من 56 بوابة بلا مقابل.

الاستثناء الوحيد: **دفعة الختم**. تُدفع و CI يعمل، بشرطين لا ثالث لهما:
1. الأحمر المعلوم مذكور باسمه قبل الدفع — «التباين سيرفض لأن البصمة تغيّرت من
   كذا إلى كذا»، لا «أظنّ أنه سيرفض».
2. ألّا تحمل الدفعة أي تغيير آخر: لا إصلاح، لا ميزة، لا توثيق. ختمٌ فقط.

ودفعة «ختم + تغيير» تعود إلى القاعدة الأصلية وتنتظر. الغاية ليست تسريع الدفع،
بل ألّا يُقرأ إلغاء تشغيل كأنه لم يكن.

### صندوق أضيق من حرفه لا يحتمل خلفية — والعيب كان قديمًا (2026-12-11)

`check:contrast` يقيس البكسل: يقصّ صندوق النصّ من اللقطة، ويأخذ الشائع فيه خلفيةً،
وأبعد لون عنه حبرًا. فصندوق **5×17** لرمز «كم» بخطّ 15 لا يحتمل خلفية: الشائع فيه
هو حدّ الحرف المضاد للتحويل، فتُقرأ نسبة لا تصف شيئًا (1.87).

والعيب كان قائمًا قبل أن يظهر: الحدّ القديم كان `w < 4`، فصندوق بعرض 4 بالضبط
يُمرَّر ويُحكم عليه. ورفع الخطّ 13←15 كبّر صندوق الرمز إلى 5، فصار مرئيًّا.
فتعديل `contrast-ink.py` (تخطّي ما عرضه أو ارتفاعه أقلّ من 0.6 من مقاس خطّه، مع
طبع العدد) ليس إصلاحًا لكسرٍ جديد بل كشفٌ لعيب قديم في الأداة.

**وأربع محاولات ضاعت قبل ذلك، والدرس فيها:** جرّبت هالة داكنة (`paintOrder: stroke`)
وتغيير لون الشريط، ولم يكونا الإصلاح. والهالة **تعمل** في هذه البوّابة لأنها تقرأ
البكسل — لكنها وُضعت على عناصر ليست المقيسة. وملفّ القياس
(`/tmp/contrast-<route>-<view>-*.json`) كان مكتوبًا على القرص من أول تشغيل، وفيه
الصندوق واللون والمقاس. الفرق بين «جرّبت حتى صار أخضر» و«قرأت ماذا يقيس» أربع
محاولات.

### بصمة لكل مسار: قِيست قبل أن تُبنى، فسقطت — والكلفة مقبولة (2026-12-12)

المقترح كان: بصمة على DOM كل مسار وعلى قواعد الأنماط التي يستعملها، فيُعاد قياس
المسارات التي تغيّر نصّها وحده، ويُختم الباقي بقياس سابق حقيقي.

قِيست قبل أن يُكتب منها سطر، والقياس هو الذي أسقطها:

- **كلفة إعادة الختم اليوم، مقيسة:** التباين 360×780 — 18 مسارًا في 109 ث.
  1440×900 — 8 مسارات في 67 ث، و10 في 79 ث. النباتات السبعة — 30 ث لكل واحد،
  210 ث. `check:tap` نظيف — 30 ث. المجموع ≈ **465 ث (8 دقائق)** وإيداعٌ معها.
- **أين يذهب الزمن داخل المسار** (من سطر البوّابة نفسه، لا من التخمين): انتظار
  3613 مللي · قياس 361 · حبر 238. أي أن 3.6 من 4.2 ثانية انتظارُ جهوزية، والقياس
  الذي يُتخطّى جزءٌ صغير منه.
- **والبصمة تحتاج الانتظار نفسه:** قِيست بصمة DOM+CSS لستة مسارات عند 900 و1800
  و2700 و3600 مللي. خمسة استقرّت عند 900، و«layers» اختلفت عند 900 وثبتت عند
  1800 (283 عنصرًا ← 306). فالبصمة لا تُقرأ قبل الجهوزية، والجهوزية هي الكلفة.
- **الحصيلة:** تُسقط البصمة نحو 1.8 ث من نحو 6 ث لكل مسار = ~28% من نصف المسارات،
  وصفرًا من النباتات = **~16% من إعادة الختم كلها**. مقابل ذلك يُفتح في البوّابة
  التي تحمي التباين بابُ «مسارات مخدومة بختمها» لا يُقاس فيها شيء، وهو باب لا
  يُفتح لِـ16%.

**القرار: لا تُبنى.** الكلفة مقبولة كما هي — 465 ثانية وإيداع لكل تغيير في `src`.
تُدفع مقابل أن كل رقم تباين في هذا المشروع مقيس لا مفترض، وهذا سعر رخيص.

**وما يستحقّ العمل فعلًا لو صارت الكلفة مؤلمة:** النباتات السبعة تُشغّل سبعة
متصفّحات، 210 ث = **45% من إعادة الختم**. جمعها في تشغيل واحد (متصفّح واحد، سبع
حقن متتابعة) يُسقطها إلى نحو 60 ث دون أن يمسّ معنى أي نبات: كل نبات يبقى شرطًا
أن تُسقط البوّابة. هذا أرخص وأخطر من البصمة، ولم يُنفَّذ لأنه تغيير في أداة
النباتات نفسها، لا في حساب التباين.

## منظرُ القياس يرى طبقةً واحدة من خمس — حقيقة تُكتب لا عيب يُصلَح

**قِيست في ١٤ ديسمبر.** مرور التصنيف في `?probe=1` (كل سطح بلون تعريف مسطّح بلا إضاءة)
يقرأ الطبقة الأمامية في كل خلية من شبكة 120×68، والكاميرا مجمَّدة على (17، 9، 20) — وهو
المنظر نفسه الذي تقيس عليه بوّابات التباين واللمس:

| العرض | القشرة | الوشاح العلوي | الوشاح السفلي | النواة الخارجية | النواة الداخلية |
|---|---|---|---|---|---|
| 360×780 | 3769 خلية | 0 | 0 | 0 | 0 |
| 1440×900 | 1050 خلية | 0 | 0 | 0 | 0 |

والنقر يوافق الهندسة في كل نقطة قِيست: حيث رسم المرور «سطحًا» أعاد النقر القشرة، وحيث
رسم «فراغًا» لم يُرجع شيئًا (٨٧ نقطة عند 360، وكل نقطة على النصف الأيسر من القماش).

**لماذا هذا ليس عيبًا:** النموذج نصف كرة مقطوع بمستوى يمرّ بمركزه، والمنظر المجمَّد يرى
النصف الباقي وحده، فالأغلفة الأربعة الداخلية غير مرسومة فيه أصلًا — ولا يُنقر ما لم يُرسم.
وهي تظهر حين يستدير المقطع نحو الكاميرا أثناء الدوران.

**ما يمنعه:** أي جملة تقول إن الطبقات الخمس قابلة للاختيار من الكرة تكون كاذبة عند منظر
القياس بالتحديد. الطريق الموثوق للطبقات الأربع هو قائمتها في غرفة التحكم، لا الكرة.

## تركيب الصورة: الإزاحة على الإطار لا على الكاميرا

**قِيست في ١٤ ديسمبر.** النموذج نصف كرة، ومركز الكرة ليس مركز ما يُرى، والكاميرا كانت
تصوّب مركز الكرة:

| | مركز الكتلة المرسومة − مركز القماش | حدود المرسوم عند 360 | خلايا مرسومة |
|---|---|---|---|
| قبل | +69 بكسل عند 360 · +77 عند 1440 | x 165..346 في قماش 13..347 | 3830 |
| بعد | −1 بكسل عند 360 · −2 عند 1440 | x 87..304، بلا قصّ | 4173 |

**الطريقة:** `camera.setViewOffset` بـ79 بكسل على إطار العرض، لا إزاحة للكاميرا وهدف
المدار. لو أُزيح الاثنان لدار المشهد حول نقطة داخل النصف المرئي فانجرفت الصورة أثناء
الدوران، وكان كل قياس ساكن صحيحًا عن حالة لا يبقى فيها المستخدم. ومسبار البوّابة
(`?probe=1`) لم يحتج تعديلًا لأنه يقرأ الإطار نفسه الذي يراه المستخدم — وهذا دليل على أن
الإصلاح وقع في الطبقة الصحيحة.

**وليس نقلًا فقط:** 18 بكسل كانت مقصوصة عند الحدّ الأيمن قبل الإزاحة، وعدد الخلايا
المرسومة ارتفع من 3830 إلى 4173 — أي أن الإصلاح أعاد محتوى بعد أن أزاحه.

## الأداة تطابق الكمّية: فرق البكسل في مشهد متحرّك لا يقيس شيئًا

**قِيست في ١٤ ديسمبر.** سؤال: هل اختيار طبقة من غرفة التحكم يصل إلى الكرة؟ أول قياس
قارن اللقطة بلقطة بكسلًا ببكسل فأعطى **82% من بكسلات القماش متغيّرة** — رقم صحيح عن
لا شيء: الكرة تطفو في كل إطار (`g.position.y = Math.sin(t*0.8 + i) * 0.05`)، فأي
لقطتين تختلفان مهما فعلت.

القياس الذي يجيب: متوسّط الإضاءة داخل مستطيل القماش. ثلاث لقطات بلا اختيار أعطت
25.82 ثم 25.68 ثم 25.56 (ضجيج ±0.26)، وبعد اختيار القشرة 31.98 (‎+24%)، وبعد اختيار
الوشاح العلوي 29.62 (‎+16%) — عشرون ضعف الضجيج، فيُقرأ الفرق.

**القاعدة:** الأداة تُطابق الكمّية المقيسة. مشهد متحرّك يُقاس بإحصاء (متوسّط، توزيع)
لا بمقارنة موضعية؛ ونصّ عربي في PDF يُقاس بالصفحة المرسومة لا بالترتيب المستخرج.

## ما يستدعي كل بوّابة — الجدول الذي يُعدَّد لا يُتذكَّر

**كُتب في ١٤ ديسمبر، بعد أن أسقط `check:print` مدفوعةً كاملة** لأن جملة جديدة في
`.lab-stage` لم تُشغِّل البوّابة التي تقرأ الورقة المطبوعة. القاعدة التي تُتذكَّر لا
تُعدَّد؛ فما ليس في جدول لا يعمل ولا يشتكي.

**واقرأ هذا أولًا، فهو شرط قراءة الجدول لا خاتمته:** البوّابات في هذا المشروع صنفان
لا صنف واحد. صنفٌ **يقرأ** `dist/index.html` — `check:dist` · `check:numerals` ·
`check:rendered` · التباين · `check:print` — فيُمسك ما يظهر في الصفحة المبنية. وصنفٌ
**يقود** الصفحة فعلًا — `check:overflow` · `check:lab` · `check:stage` ·
`check:labels` · `check:text-layout` · `check:sim` · `check:focus` · `check:a11y` ·
`check:route` · `check:rail` · `check:touch` · `check:tap` — فيُمسك ما لا يُرى في
الشيفرة. الأولى تُقرأ، والثانية تُقاد، ولا تُغني إحداهما عن الأخرى: قائمة واحدة تُقرأ
كأنها تكفي، وهي لا تكفي.

والجدول تحته مشتقّ من `gates-ledger.json` (56 بوّابة) ومن المسارات التي يفتحها كل فحص:

| ما تغيّر | البوّابات التي يستدعيها |
|---|---|
| أي ملف في `src/` | **الدفتر كله**: `typecheck` · `build` · `check:dist` · التباين 18+18 · `check:tap` · `check:print` · `check:words` · `check:numerals` · `check:vocab` |
| نصّ عربي جديد أو معاد صياغته | `check:words` (قائمة الكلمات) · `check:numerals` · `check:print` · `check:contrast` · `check:text-layout` · `check:vocab` |
| نصّ داخل `.lab-stage` أو أي سطح مطبوع | كل ما سبق **و`check:print` قبل الدفع** — الطول يخرج عن الورقة قبل أن يخرج عن الشاشة |
| مكوّن واجهة (تخطيط، عرض، طبقة) | التباين 18+18 · `check:tap` · `check:print` · `check:overflow` · `check:labels` · `check:rendered` · `check:focus` · `check:a11y` |
| `dist/` أو `index.html` | `check:dist` · `check:numerals` · `check:rendered` · التباين 18+18 · `check:print` |
| `docs/` | `check:claims` · `check:inventory` · `check:plants` · `check:tap` (الدفتر) |
| `scripts/` أو `.github/` | `check:workflow` · `check:isolation` · `verify:ledger` |
| بصمة الطبع (`BASELINE_*`) | التباين 18+18 وحده يعيد القياس؛ ولا تُحدَّث البصمة بلا بناء جديد |
