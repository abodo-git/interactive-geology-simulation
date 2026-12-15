// حراسة النموذج العددي في مختبر الزلازل:
// 1) معاملات معادلة التوهين تُقرأ من المصدر وتُقيَّم عند نقاط مرجعية منشورة.
// 2) حدود نطاقات الشدة (PGA → MMI) تطابق جدول مونتانا الذي يتبعه المختبر.
// أي انحراف يفشل البناء — لأن الرقم الصامت يعود إلى قيمته القديمة دون أن يشتكي أحد.
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { MMI_TABLE, MMI_TOP } from "./lib/mmi-table.mjs";
import { frameDamping } from "../src/lib/time-damping.ts";

// الغرس: MODEL_PLANT=1 ينسخ المصدر إلى ملف مؤقّت ويزحزح معامل التوهين b بمقدار
// +0.4، ويجب أن يخرج الفحص أحمر. البوّابة تقرأ مسارًا قابلًا للاستبدال لهذا
// الغرض وحده؛ المسار الافتراضي هو المصدر الحقيقي.
const PLANT = process.env.MODEL_PLANT || "";
const EQ_PATH = "src/components/Earthquake.tsx";
const VOL_PATH = "src/components/Volcano.tsx";
let eqPath = EQ_PATH, volPath = VOL_PATH;
const temp = [];
if (PLANT) {
  let eqSrc = readFileSync(EQ_PATH, "utf8");
  const apply = (name, fn) => {
    const out = fn(eqSrc);
    if (out === eqSrc) { console.error(`✗ الغرس ${name} لم يُطبَّق: لم أجد موضعه في المصدر`); process.exit(1); }
    eqSrc = out;
  };
  // 1 = زحزحة معامل التوهين (الغرس الأصلي). والباقي يغرس عيبًا في جدول الشدة وحده،
  // فكل تأكيد جديد في هذا الملف له نبات يثبت أنه يُرى أحمر.
  if (PLANT === "1" || PLANT === "b") apply("b", (t) => t.replace(/(const logPGA = -?[\d.]+ \+ )([\d.]+)( \* mw)/, (m, a, b, c) => a + (Number(b) + 0.4).toFixed(2) + c));
  if (PLANT === "bound") apply("bound", (t) => t.replace("if (pgaG < 0.0017)", "if (pgaG < 0.002)"));
  if (PLANT === "label") apply("label", (t) => t.replace('"عنيف — أضرار جسيمة في المباني"', '"كارثي — أضرار جسيمة في المباني"'));
  if (PLANT === "top") apply("top", (t) => t.replace("const MMI_TOP = 1.24;", "const MMI_TOP = 1.3;"));
  if (PLANT === "literal") apply("literal", (t) => t.replace('role="status"', 'data-plant="أعلى من 1.24 g" role="status"'));
  if (PLANT === "shape") apply("shape", (t) => t.replace(/(const logPGA = )([^;\n]+);/, "$1($2);"));
  if (!["1", "b", "bound", "label", "top", "literal", "shape"].includes(PLANT)) { console.error(`✗ غرس غير معروف: ${PLANT}`); process.exit(2); }
  eqPath = "/tmp/__plant-earthquake.tsx";
  writeFileSync(eqPath, eqSrc); temp.push(eqPath);
}
process.on("exit", () => { for (const f of temp) { try { unlinkSync(f); } catch { /* رُفع */ } } });
const src = readFileSync(eqPath, "utf8");
const failures = [];
const fail = (m) => { failures.push(m); };

// ===== 1) معادلة التوهين =====
const eq = src.match(/const logPGA = (-?[\d.]+) \+ ([\d.]+) \* mw - ([\d.]+) \* Math\.log10\(Math\.max\(1, Rhypo\)\) - ([\d.]+) \* Rhypo/);
// القاعدة: قراءة فاشلة تُسجَّل ثم تُتخطّى التأكيدات التي تعتمد عليها، ولا تُسقط
// الملف. السقوط على eq.slice(1) كان يقتل العملية قبل بقية الفحوص، فيبقى نصف
// البوّابة كودًا لم يُشاهد — وهذا أسوأ من فحصٍ يفشل: انهيارٌ يلبس ثوب بوّابة.
const skipped = [];
const [a, b, c, d] = eq ? eq.slice(1).map(Number) : [];
const pga = eq ? (mw, depthKm) => {
  const R = Math.sqrt(depthKm * depthKm + 25);
  return Math.min(2.5, Math.pow(10, a + b * mw - c * Math.log10(Math.max(1, R)) - d * R));
} : null;

// نوافذ مرجعية: PGA بالـ g لزلزال بعمق 15 كم (منحنيات Boore–Atkinson وبيانات ShakeMap)
const windows = [
  { mw: 4, lo: 0.01, hi: 0.06, note: "Mw4 ضحل" },
  { mw: 5, lo: 0.03, hi: 0.15, note: "Mw5 ضحل" },
  { mw: 6, lo: 0.08, hi: 0.30, note: "Mw6 ضحل" },
  { mw: 7, lo: 0.20, hi: 0.65, note: "Mw7 ضحل" },
  { mw: 8, lo: 0.50, hi: 1.30, note: "Mw8 ضحل" },
  { mw: 9, lo: 1.00, hi: 2.50, note: "Mw9 ضحل" },
];
// غياب القراءة ليس حكمًا على التوهين. بقية الفحوص لا تعتمد عليه.
if (!pga) skipped.push(`معادلة التوهين في Earthquake.tsx: ${windows.length} نوافذ و6 أحكام تغيّر؛ تغيّر شكل المعادلة ولم تُقرأ`);
for (const w of pga ? windows : []) {
  const v = pga(w.mw, 15);
  if (v < w.lo || v > w.hi) fail(`${w.note}: PGA = ${v.toFixed(3)} g خارج النافذة ${w.lo}–${w.hi} g`);
}

// لا تشبّع في النصف الأوسط من المنزلق: كل درجة يجب أن ترفع الشدة فعلاً
if (pga) {
  for (let mw = 4; mw <= 8; mw++) {
    if (!(pga(mw + 1, 15) > pga(mw, 15) * 1.5)) fail(`المنزلق ميت عند Mw${mw}: زيادة الدرجة لا ترفع PGA بما يكفي`);
  }
  // العمق يجب أن يخفّض الشدة عند ثبات المقدار.
  if (!(pga(7, 300) < pga(7, 10) / 4)) fail("العمق لا يخفّض PGA بما يكفي — منزلق العمق ميت");
}

// ===== 2) حدود نطاقات الشدة: الجدول المنشور، لا أرقام تبدو معقولة =====
// الجدول في scripts/lib/mmi-table.mjs: نسخة واحدة يقرأها هذا الحكم وحكم المحاكي،
// بمصدرها ورابطها. وكان هنا جدول مكتوب بيد فيه 0.002 — الرقم الذي يحرس الرقم كُتب معه.
// البند 22 راجع الشريطين الرابع والثامن بالعين (docs/reading-state.md).
const PUBLISHED = MMI_TABLE;
const norm = (t) => t.replace(/[\u064B-\u0652\u0670\u0640]/g, "");
const body = src.slice(src.indexOf("function mmiFromPGA"), src.indexOf("export default function Earthquake"));
const th = [...body.matchAll(/pgaG < ([A-Za-z0-9_.]+)\) return \{ label: "([^"]+)"/g)].map((m) => ({ bound: m[1], label: m[2] }));
const openBand = /return \{ label: "([^"]+)", color: "[^"]+", bound: null \}/.exec(body);
if (openBand) th.push({ bound: null, label: openBand[1] });
const topDecl = /const MMI_TOP = ([\d.]+);/.exec(src);
if (!topDecl) fail("لا ثابت MMI_TOP — الحدّ الأعلى مكتوب بيد في كل موضع");
else if (Number(topDecl[1]) !== MMI_TOP) fail(`MMI_TOP = ${topDecl[1]} والمنشور ${MMI_TOP}`);
if (th.length !== PUBLISHED.length) fail(`عدد نطاقات الشدة ${th.length} بدل ${PUBLISHED.length}`);
let prevMax = -Infinity;
th.forEach((band, i) => {
  const pub = PUBLISHED[i];
  if (!pub) return;
  if (pub.max === null) {
    if (band.bound !== null) fail(`الشريط ${i + 1} (${pub.word}): يجب أن يكون مفتوحًا من الأعلى، وحدّه ${band.bound}`);
  } else if (i === PUBLISHED.length - 2) {
    if (band.bound !== "MMI_TOP") fail(`الشريط ${i + 1} (${pub.word}): الحدّ ${band.bound} مكتوب بيد، والمطلوب MMI_TOP`);
    if (topDecl && Number(topDecl[1]) !== pub.max) fail(`الشريط ${i + 1} (${pub.word}): ${topDecl[1]} والمنشور ${pub.max} g`);
    prevMax = pub.max;
  } else {
    const v = Number(band.bound);
    if (!Number.isFinite(v)) fail(`الشريط ${i + 1} (${pub.word}): الحدّ «${band.bound}» ليس رقمًا`);
    else {
      if (Math.abs(v - pub.max) > 1e-9) fail(`عتبة الشدة ${i + 1} (${pub.word}): ${v} بدل ${pub.max} g`);
      if (!(v > prevMax)) fail(`عتبة الشدة ${i + 1} (${pub.word}): ${v} لا تزيد على ${prevMax} g`);
      prevMax = v;
    }
  }
  if (!norm(band.label).startsWith(pub.word)) fail(`الشريط ${i + 1}: الكلمة «${band.label}» لا تبدأ بالمعتمدة «${pub.word}»`);
});
// 1.24 لا يُكتب بيد في نصّ: بعد نزع التعليقات يبقى ذكر واحد، هو تعريف الثابت.
const bare = src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1 ");
const literals = (bare.match(new RegExp(String(MMI_TOP).replace(".", "\\."), "g")) || []).length;
if (literals !== 1) fail(`«${MMI_TOP}» مذكور ${literals} مرّة خارج التعليقات، والمطلوب مرّة واحدة (تعريف MMI_TOP)`);

// ===== 3) البركان: أس اللزوجة وجدول حجم VEI =====
const vol = readFileSync(volPath, "utf8");
const exp = vol.match(/const VISC_EXP = (\d+);/);
const e = exp ? Number(exp[1]) : null;
if (e === null) { fail("لم أجد VISC_EXP في Volcano.tsx"); skipped.push("تأكيدا اللزوجة"); }
else {
  // البازلت 10² Pa·s والريولايت يصل 10¹² — الأس 8 كان يترك السقف مرتبتين تحت المنشور
  if (e !== 10) fail(`أس اللزوجة ${e} بدل 10 — السقف سيكون 10^${2 + e} لا 10¹²`);
  if (Math.pow(10, 2 + e) !== 1e12) fail("سقف اللزوجة ليس 10¹²");
}

// حدود حجم المقذوفات وفق Newhall & Self (1982) — كل درجة عشرة أضعاف تقريباً
const ladder = [null, 1e4, 1e4, 1e6, 1e6, 1e7, 1e7, 1e8, 1e8, 1e9, 1e9, 1e10, 1e10, 1e11, 1e11, 1e12, 1e12, 1e13];
// الدرجة 0 مفتوحة من الأسفل: Newhall & Self لا ينشر لها حدًّا أدنى، و 10³ كانت اختلاقًا
const flat = [...vol.matchAll(/\{\s*lo: (null|[\d.e+]+), hi: ([\d.e+]+)\s*\}/g)].flatMap((m) => [m[1] === "null" ? null : Number(m[1]), Number(m[2])]);
if (flat.length !== ladder.length) fail(`جدول VEI فيه ${flat.length} حداً بدل ${ladder.length}`);
flat.forEach((v, i) => { if (v !== ladder[i]) fail(`حد VEI ${i}: ${v} بدل ${ladder[i]} م³`); });
console.log(`✓ نموذج البركان سليم: اللزوجة 10²–10¹²، وجدول VEI ${flat.length / 2} درجة على مقياس Newhall & Self، والدرجة 0 بلا حدّ أدنى منشور`);

if (pga) console.log(`· قُرئت معادلة التوهين: معاملات ${a}/${b}/${c}/${d}، وقورنت عند ${windows.length} نقاط مرجعية`);
console.log(`· قُرئت ${th.length} نطاقات شدة وقورنت بجدول PGA↔MMI المنشور`);

// بقاء جزء الحركة بعد 0.3 ث: المرجع المستقل هو 18 خطوة على 60 إطار/ث.
// نقارن نفس المدة بأربع سلاسل منتظمة وسلسلة متغيرة، لا نختبر زمن رسم المشهد.
const schedules = [20, 30, 60, 120].map((fps) => ({ name: `${fps} fps`, deltas: Array.from({ length: fps * 0.3 }, () => 1 / fps) }));
schedules.push({ name: "uneven", deltas: [0.012, 0.038, 0.05, 0.009, 0.091, 0.1] });
const bases = [0.06, 0.35];
const tolerance = 1e-12;
let worst = 0, controlMisses = 0;
const remaining = (deltas, coefficient) => deltas.reduce((r, dt) => r * (1 - coefficient(dt)), 1);
for (const base of bases) {
  const expected = (1 - base) ** 18;
  for (const { name, deltas } of schedules) {
    const got = remaining(deltas, (dt) => frameDamping(base, dt));
    const error = Math.abs(got - expected);
    if (!Number.isFinite(error) || error > tolerance) fail(`التخميد العددي عند ${name} بمعامل ${base}: الباقي ${got} بدل ${expected}`);
    worst = Math.max(worst, error);
    // ضابط سلبي: المعامل ثابت لكل إطار كما كان قبل الإصلاح.
    const wrong = Math.abs(remaining(deltas, () => base) - expected) > tolerance;
    if (wrong) controlMisses++;
    if (wrong !== (name !== "60 fps")) fail(`ضابط التخميد الثابت لم يميّز ${name} بمعامل ${base}`);
  }
}
console.log(`· التخميد العددي عند 0.3 ث: ${bases.length * schedules.length} حالة · أكبر فرق ${worst.toExponential(2)} · فرق الضابط الثابت في ${controlMisses} حالات؛ لا قياس للمتصفّح`);

// كل الفحوص نُفِّذت حتى آخر سطر: الإخفاقات تُجمع وتُطبع معًا. توقّف الملف
// عند أول إخفاق كان يخفي بقية الفحوص، فيبقى نصف البوابة كودًا لم يُشاهد.
// سطر الحصيلة: كم تأكيدًا جرى وكم تُخطّي ولماذا. التخطّي بسبب قراءة فاشلة
// إخفاق لا تخطٍّ — وإلا صار «أفشل ثم أكمل» يعني «أفشل، وتخطَّ تسعة، واطبع
// نجاحًا». التخطّي المُعلَّل بسبب غير القراءة يبقى تخطيًا ويُطبع باسمه.
const ran = (pga ? windows.length + 6 : 0) + th.length + (flat.length ? 1 : 0) + (e === null ? 0 : 2) + 2 * bases.length * schedules.length;
console.log(`• الحصيلة: ${ran} تأكيدًا جرى، ${skipped.length} مجموعة تُخطّيت${skipped.length ? ` — ${skipped.join(" · ")}` : ""}`);
if (skipped.length) {
  console.error(`✗ تعذّر القياس: ${skipped.join(" · ")}`);
  for (const f of failures) console.error("  ✗ في الأقسام المقيسة: " + f);
  process.exit(2);
}
if (PLANT === "shape") {
  console.error("✗ غرس شكل معادلة التوهين لم يُكشف");
  process.exit(1);
}
if (PLANT) {
  const what = { "1": "زحزحة معامل التوهين b بمقدار 0.4", b: "زحزحة معامل التوهين b بمقدار 0.4", bound: "حدّ شدة مُزحزَح 0.0017 ← 0.002", label: "كلمة شريط مبدَّلة عنيف ← كارثي", top: "ثابت MMI_TOP محرَّك إلى 1.3", literal: "«1.24» مكتوب بيد في نصّ" }[PLANT];
  if (!failures.length) { console.error(`✗ الغرس لم يُكشف: ${what} — والفحص مرّ أخضر`); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${what} — ${failures.length} إخفاقًا: ${failures.slice(0, 2).join(" · ")}`);
  process.exit(0);
}
if (failures.length) {
  console.error(`\n✗ ${failures.length} إخفاق:`);
  for (const f of failures) console.error("  ✗ " + f);
  process.exit(1);
}
console.log("✓ اكتمل الملف كله بلا إخفاق");
process.exit(0);
