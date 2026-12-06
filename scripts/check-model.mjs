// حراسة النموذج العددي في مختبر الزلازل:
// 1) معاملات معادلة التوهين تُقرأ من المصدر وتُقيَّم عند نقاط مرجعية منشورة.
// 2) حدود نطاقات الشدة (PGA → MMI) تطابق عتبات USGS المعتمدة.
// أي انحراف يفشل البناء — لأن الرقم الصامت يعود إلى قيمته القديمة دون أن يشتكي أحد.
import { readFileSync } from "node:fs";

const src = readFileSync("src/components/Earthquake.tsx", "utf8");
const fail = (m) => { console.error("✗ " + m); process.exit(1); };

// ===== 1) معادلة التوهين =====
const eq = src.match(/const logPGA = (-?[\d.]+) \+ ([\d.]+) \* mw - ([\d.]+) \* Math\.log10\(Math\.max\(1, Rhypo\)\) - ([\d.]+) \* Rhypo/);
if (!eq) fail("لم أجد معادلة التوهين في Earthquake.tsx — تغيّر شكلها، راجع هذه الحراسة.");
const [a, b, c, d] = eq.slice(1).map(Number);
const pga = (mw, depthKm) => {
  const R = Math.sqrt(depthKm * depthKm + 25);
  return Math.min(2.5, Math.pow(10, a + b * mw - c * Math.log10(Math.max(1, R)) - d * R));
};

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

console.log(`✓ نموذج الزلزال سليم: معاملات ${a}/${b}/${c}/${d}، ${windows.length} نقطة مرجعية، ${th.length} عتبة شدة`);
