// حراسة مقياس الأرض في مختبر الطبقات:
// 1) منفّذ الأشعة في المتصفح يجب أن يطابق مرجع بايثون على مقاطع ثابتة (لا ينجرف صامتاً).
// 2) الفيزياء نفسها: لب سائل يقطع موجات S، ولب صلب يمرّرها، وتغيير عمق الحد يحرّك الحافتين.
import { readFileSync, writeFileSync } from "node:fs";
import { buildProfile, curve, trace } from "../src/utils/rays.mjs";

// الغرس: تحريف قيمة في المرجع — الأرضية التي يُقاس عليها المنفّذ. البوّابة
// يجب أن ترى انحرافًا، وإلا فهي تقارن شيئًا بنفسه. فيزياء النموذج (لب سائل
// مقابل صلب، وعمق الحد) لم تُغرَز، فسطر النجاح يقول ذلك.
const PLANT = process.env.RAYS_PLANT === "fixture";
const FIXTURE = "scripts/fixtures/rays-reference.json";
if (PLANT) {
  const orig = readFileSync(FIXTURE, "utf8");
  const j = JSON.parse(orig);
  j[0].edges.caustic = j[0].edges.caustic + 3;
  writeFileSync(FIXTURE, JSON.stringify(j, null, 1));
  process.on("exit", () => { try { writeFileSync(FIXTURE, orig); } catch { /* */ } });
}
const ref = JSON.parse(readFileSync(FIXTURE, "utf8"));
const failures = [];
const fail = (m) => { failures.push(m); };
const causticOf = (pts) => {
  const bins = new Map();
  for (const p of pts) {
    if (p.branch !== "PKP" || p.delta < 110) continue;
    bins.set(p.delta, (bins.get(p.delta) || 0) + p.n);
  }
  return [...bins.entries()].sort((a, b) => b[1] - a[1])[0][0];
};
const edgesOf = (pts) => ({
  directP_end: Math.max(...pts.filter((p) => p.phase === "P" && p.branch === "direct").map((p) => p.delta)),
  S_end: Math.max(...pts.filter((p) => p.phase === "S").map((p) => p.delta)),
  PKP_start: Math.min(...pts.filter((p) => p.branch === "PKP").map((p) => p.delta)),
});

let worstT = 0, worstEdge = 0, rows = [];
for (const c of ref) {
  const pts = curve(buildProfile(c.r_cmb, c.r_icb, c.solid_outer));
  const e = edgesOf(pts);
  e.caustic = causticOf(pts);
  const dCaustic = Math.abs(e.caustic - c.edges.caustic);
  const dEdge = Math.max(Math.abs(e.directP_end - c.edges.directP_end), Math.abs(e.S_end - c.edges.S_end), Math.abs(e.PKP_start - c.edges.PKP_start));
  const byKey = new Map(pts.map((p) => [p.phase + "|" + p.branch + "|" + p.delta, p.tMin]));
  let maxT = 0, missing = 0;
  for (const p of c.curve) {
    const k = p.phase + "|" + p.branch + "|" + p.delta;
    if (!byKey.has(k)) { missing++; continue; }
    maxT = Math.max(maxT, Math.abs(byKey.get(k) - p.t_min));
  }
  worstT = Math.max(worstT, maxT); worstEdge = Math.max(worstEdge, dEdge);
  if (dCaustic > 0) fail(`${c.name}: الكاوستيك ${e.caustic}° مقابل ${c.edges.caustic}° في المرجع — انحراف.`);
  rows.push([c.name, e.directP_end, e.S_end, e.PKP_start, e.caustic, dEdge, maxT.toFixed(3), missing]);
}
console.log("المقطع        P ينتهي   S ينتهي   PKP يبدأ   الكاوستيك   فرق الحافة   أقصى فرق زمن   نقاط ناقصة");
for (const r of rows) console.log(r.map((x) => String(x).padStart(8)).join(" "));

if (worstEdge > 1) fail(`حواف المتصفح تبتعد عن مرجع بايثون بمقدار ${worstEdge}° — المنفذ انجرف.`);
if (worstT > 0.06) fail(`أزمنة الوصول تختلف عن المرجع بـ ${worstT.toFixed(3)} دقيقة — المنفذ انجرف.`);

// الحافة البعيدة (الكاوستيك): أكثر درجة تتجمع فيها أشعة PKP — تُقاس بـ400 شعاع وبـ3100
const caustic = (n) => {
  const prof = buildProfile(3480, 1221.5, false);
  const bins = new Map();
  for (const q of trace(prof, "P", n)) {
    if (q[3] >= prof.rCmb || q[3] <= prof.rIcb) continue;
    const d = Math.round(q[0] > 180 ? 360 - q[0] : q[0]);
    if (d < 110) continue;
    bins.set(d, (bins.get(d) || 0) + 1);
  }
  return [...bins.entries()].sort((a, b) => b[1] - a[1])[0][0];
};
const c400 = caustic(400), c3100 = caustic(3100);
console.log(`\nالكاوستيك: 400 شعاع ${c400}° · 3100 شعاع ${c3100}° · الفرق ${Math.abs(c400 - c3100)}°`);
if (Math.abs(c400 - c3100) > 2) fail(`عدد الأشعة يحرّك الحافة البعيدة ${Math.abs(c400 - c3100)}° — لا تُشحن بهذا العدد.`);
if (c400 < 140 || c400 > 150) fail(`الكاوستيك ${c400}° خارج المدى المنشور 140–150.`);

// الفيزياء: لب سائل يقطع S، ولب صلب يمرّرها إلى القطب
const liquid = edgesOf(curve(buildProfile(3480, 1221.5, false)));
const solid = edgesOf(curve(buildProfile(3480, 1221.5, true)));
if (liquid.S_end > 110) fail(`لب سائل لكن S تصل إلى ${liquid.S_end}° — النموذج لا يقطع القص.`);
if (solid.S_end < 170) fail(`لب صلب لكن S تتوقف عند ${solid.S_end}° — الطالب لا يرى فرقاً.`);
if (!(liquid.directP_end > 90 && liquid.directP_end < 105)) fail(`حافة P المباشرة ${liquid.directP_end}° خارج المعقول.`);
// تغيير عمق الحد يجب أن يحرّك الحافة القريبة بمقدار محسوس
const deep = edgesOf(curve(buildProfile(3000, 1221.5, false)));
if (!(deep.directP_end - liquid.directP_end > 5)) fail("رفع حد اللب لم يحرّك حافة P — المتغيّر بلا أثر.");
console.log(`\n✓ مطابقة المرجع: أقصى فرق حافة ${worstEdge}° · أقصى فرق زمن ${worstT.toFixed(3)} دقيقة`);
console.log(`✓ لب سائل: S تنتهي ${liquid.S_end}° · لب صلب: S تنتهي ${solid.S_end}° · حد أعمق: P تنتهي ${deep.directP_end}° بدل ${liquid.directP_end}°`);

// كل الفحوص نُفِّذت حتى آخر سطر: الإخفاقات تُجمع وتُطبع معًا. توقّف الملف
// عند أول إخفاق كان يخفي بقية الفحوص، فيبقى نصف البوابة كودًا لم يُشاهد.
if (PLANT) {
  if (!failures.length) { console.error("✗ الغرس لم يُكشف — حُرِّف الكاوستيك في المرجع بثلاث درجات ومرّ كل شيء"); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${failures.length} إخفاق بعد تحريف المرجع؛ والفيزياء (لب سائل/صلب، عمق الحد) لم تُغرَز فلم تُشهَد حمراء`);
  process.exit(0);
}
if (failures.length) {
  console.error(`\n✗ ${failures.length} إخفاق:`);
  for (const f of failures) console.error("  ✗ " + f);
  process.exit(1);
}
console.log("✓ اكتمل الملف كله بلا إخفاق");
process.exit(0);
