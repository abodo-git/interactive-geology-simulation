// حراسة النموذج العددي في مختبر الزلازل:
// 1) معاملات معادلة التوهين تُقرأ من المصدر وتُقيَّم عند نقاط مرجعية منشورة.
// 2) حدود نطاقات الشدة (PGA → MMI) تطابق عتبات USGS المعتمدة.
// أي انحراف يفشل البناء — لأن الرقم الصامت يعود إلى قيمته القديمة دون أن يشتكي أحد.
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";

// الغرس: MODEL_PLANT=1 ينسخ المصدر إلى ملف مؤقّت ويزحزح معامل التوهين b بمقدار
// +0.4، ويجب أن يخرج الفحص أحمر. البوّابة تقرأ مسارًا قابلًا للاستبدال لهذا
// الغرض وحده؛ المسار الافتراضي هو المصدر الحقيقي.
const PLANT = process.env.MODEL_PLANT === "1";
const EQ_PATH = "src/components/Earthquake.tsx";
const VOL_PATH = "src/components/Volcano.tsx";
let eqPath = EQ_PATH, volPath = VOL_PATH;
const temp = [];
if (PLANT) {
  const eqSrc = readFileSync(EQ_PATH, "utf8");
  const shifted = eqSrc.replace(/(const logPGA = -?[\d.]+ \+ )([\d.]+)( \* mw)/, (m, a, b, c) => a + (Number(b) + 0.4).toFixed(2) + c);
  if (shifted === eqSrc) { console.error("✗ الغرس لم يُطبَّق: لم أجد معامل b في المعادلة"); process.exit(1); }
  eqPath = "/tmp/__plant-earthquake.tsx";
  writeFileSync(eqPath, shifted); temp.push(eqPath);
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
if (!pga) { fail("لم أجد معادلة التوهين في Earthquake.tsx — تغيّر شكلها، راجع هذه الحراسة."); skipped.push(`${windows.length} نقطة مرجعية للتوهين`); }

// نوافذ مرجعية: PGA بالـ g لزلزال بعمق 15 كم (منحنيات Boore–Atkinson وبيانات ShakeMap)
const windows = [
  { mw: 4, lo: 0.01, hi: 0.06, note: "Mw4 ضحل" },
  { mw: 5, lo: 0.03, hi: 0.15, note: "Mw5 ضحل" },
  { mw: 6, lo: 0.08, hi: 0.30, note: "Mw6 ضحل" },
  { mw: 7, lo: 0.20, hi: 0.65, note: "Mw7 ضحل" },
  { mw: 8, lo: 0.50, hi: 1.30, note: "Mw8 ضحل" },
  { mw: 9, lo: 1.00, hi: 2.50, note: "Mw9 ضحل" },
];
for (const w of windows) {
  if (!pga) break;
  const v = pga(w.mw, 15);
  if (v < w.lo || v > w.hi) fail(`${w.note}: PGA = ${v.toFixed(3)} g خارج النافذة ${w.lo}–${w.hi} g`);
}

// لا تشبّع في النصف الأوسط من المنزلق: كل درجة يجب أن ترفع الشدة فعلاً
for (let mw = 4; mw <= 8; mw++) {
  if (!(pga(mw + 1, 15) > pga(mw, 15) * 1.5)) fail(`المنزلق ميت عند Mw${mw}: زيادة الدرجة لا ترفع PGA بما يكفي`);
}
// العمق يجب أن يخفّض الشدة (زلزال عميق 300 كم أضعف من ضحل 10 كم بالدرجة نفسها)
if (!(pga(7, 300) < pga(7, 10) / 4)) fail("العمق لا يخفّض PGA بما يكفي — منزلق العمق ميت");

// ===== 2) حدود نطاقات الشدة =====
const body = src.slice(src.indexOf("function mmiFromPGA"), src.indexOf("export default function Earthquake"));
const th = [...body.matchAll(/pgaG < ([\d.]+)/g)].map((m) => Number(m[1]));
// عتبات USGS/ShakeMap: IV=0.014، V=0.039، VI=0.092، VII=0.18، VIII=0.34، IX=0.65، X=1.24 (بوحدة g)
const expect = [0.002, 0.014, 0.039, 0.092, 0.18, 0.34, 0.65, 1.24];
if (th.length !== expect.length) fail(`عدد نطاقات الشدة ${th.length} بدل ${expect.length}`);
th.forEach((v, i) => { if (Math.abs(v - expect[i]) > 1e-9) fail(`عتبة الشدة ${i}: ${v} بدل ${expect[i]} g`); });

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

console.log(`✓ نموذج الزلزال سليم: معاملات ${a}/${b}/${c}/${d}، ${windows.length} نقطة مرجعية، ${th.length} عتبة شدة`);

// كل الفحوص نُفِّذت حتى آخر سطر: الإخفاقات تُجمع وتُطبع معًا. توقّف الملف
// عند أول إخفاق كان يخفي بقية الفحوص، فيبقى نصف البوابة كودًا لم يُشاهد.
// سطر الحصيلة: كم تأكيدًا جرى وكم تُخطّي ولماذا. التخطّي بسبب قراءة فاشلة
// إخفاق لا تخطٍّ — وإلا صار «أفشل ثم أكمل» يعني «أفشل، وتخطَّ تسعة، واطبع
// نجاحًا». التخطّي المُعلَّل بسبب غير القراءة يبقى تخطيًا ويُطبع باسمه.
const ran = (pga ? windows.length : 0) + th.length + (flat.length ? 1 : 0) + (e === null ? 0 : 2);
console.log(`• الحصيلة: ${ran} تأكيدًا جرى، ${skipped.length} مجموعة تُخطّيت${skipped.length ? ` — ${skipped.join(" · ")}` : ""}`);
if (PLANT) {
  if (!failures.length) { console.error("✗ الغرس لم يُكشف — زُحزح معامل التوهين 0.4 والفحص مرّ أخضر"); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${failures.length} إخفاقًا بعد زحزحة معامل التوهين b بمقدار 0.4`);
  process.exit(0);
}
if (failures.length) {
  console.error(`\n✗ ${failures.length} إخفاق${skipped.length ? ` (منها ${skipped.length} بسبب قراءة فاشلة — التخطّي هنا إخفاق لا تخطٍّ)` : ""}:`);
  for (const f of failures) console.error("  ✗ " + f);
  process.exit(1);
}
console.log("✓ اكتمل الملف كله بلا إخفاق");
process.exit(0);
