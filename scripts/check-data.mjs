// فحوص سلامة المحتوى: تُشغَّل في CI قبل البناء حتى لا ينشر خطأ في البيانات موقعاً مكسوراً
import {
  earthLayers, plates, boundaries, glossary, quiz, disasters,
  quakeSafety, volcanoSafety, aiLocalAnswers, boundaryTypeAr,
} from "../src/data/content.ts";

const errors = [];
const warn = (m) => errors.push(m);

function uniqueIds(list, label, key = "id") {
  const seen = new Set();
  for (const item of list) {
    const id = item[key];
    if (!id) warn(`${label}: عنصر بلا ${key}`);
    else if (seen.has(id)) warn(`${label}: ${key} مكرر «${id}»`);
    else seen.add(id);
  }
}

// طبقات الأرض
uniqueIds(earthLayers, "طبقات الأرض");
if (earthLayers.length < 3) warn("طبقات الأرض: عدد الطبقات أقل من 3");
for (const l of earthLayers) {
  if (!(l.rOuter > l.rInner)) warn(`طبقة ${l.id}: نصف القطر الخارجي يجب أن يكون أكبر من الداخلي`);
  if (l.rInner < 0) warn(`طبقة ${l.id}: نصف قطر داخلي سالب`);
  for (const f of ["name", "depthKm", "temp", "pressure", "state", "thickness", "composition", "fact"]) {
    if (!l[f] || !String(l[f]).trim()) warn(`طبقة ${l.id}: الحقل ${f} فارغ`);
  }
}

// الصفائح
uniqueIds(plates, "الصفائح");
for (const p of plates) {
  if (!(p.lat >= -90 && p.lat <= 90)) warn(`صفيحة ${p.id}: خط عرض خارج النطاق (${p.lat})`);
  if (!(p.lon >= -180 && p.lon <= 180)) warn(`صفيحة ${p.id}: خط طول خارج النطاق (${p.lon})`);
  if (!p.name || !p.note) warn(`صفيحة ${p.id}: بيانات ناقصة`);
}

// الحدود التكتونية
for (const b of boundaries) {
  if (!boundaryTypeAr[b.type]) warn(`حدود «${b.name}»: نوع غير معروف (${b.type})`);
  if (!Array.isArray(b.pts) || b.pts.length < 2) warn(`حدود «${b.name}»: أقل من نقطتين`);
  for (const [lat, lon] of b.pts ?? []) {
    if (!(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180)) {
      warn(`حدود «${b.name}»: إحداثي خارج النطاق (${lat}, ${lon})`);
    }
  }
}

// الموسوعة
uniqueIds(glossary.map((g) => ({ id: g.t, ...g })), "الموسوعة");
for (const t of glossary) {
  for (const f of ["t", "cat", "d", "ex"]) if (!t[f] || !String(t[f]).trim()) warn(`مصطلح «${t.t}»: الحقل ${f} فارغ`);
}

// الاختبار
uniqueIds(quiz.map((q, i) => ({ id: q.q || `q${i}`, ...q })), "الاختبار");
for (const q of quiz) {
  if (!Array.isArray(q.opts) || q.opts.length < 2) warn(`سؤال «${q.q}»: أقل من خيارين`);
  if (!(Number.isInteger(q.a) && q.a >= 0 && q.a < q.opts.length)) warn(`سؤال «${q.q}»: مؤشر الجواب خارج النطاق`);
  if (!q.why || !q.why.trim()) warn(`سؤال «${q.q}»: بلا شرح علمي`);
  if (new Set(q.opts).size !== q.opts.length) warn(`سؤال «${q.q}»: خيارات مكررة`);
}

// الكوارث
uniqueIds(disasters.map((d) => ({ id: d.name, ...d })), "الكوارث");
for (const d of disasters) {
  if (!["volcano", "quake"].includes(d.kind)) warn(`كارثة «${d.name}»: نوع غير معروف`);
  if (!(d.lat >= -90 && d.lat <= 90)) warn(`كارثة «${d.name}»: خط عرض خارج النطاق (${d.lat})`);
  if (!(d.lon >= -180 && d.lon <= 180)) warn(`كارثة «${d.name}»: خط طول خارج النطاق (${d.lon})`);
  for (const f of ["year", "place", "scale", "power", "victims", "story", "lesson"]) {
    if (!d[f] || !String(d[f]).trim()) warn(`كارثة «${d.name}»: الحقل ${f} فارغ`);
  }
}

// السلامة
for (const [label, sections] of [["الزلازل", quakeSafety], ["البراكين", volcanoSafety]]) {
  if (sections.length !== 3) warn(`السلامة (${label}): المتوقع 3 أقسام، الموجود ${sections.length}`);
  for (const s of sections) {
    if (!s.dos?.length || !s.donts?.length) warn(`السلامة (${label}) «${s.title}»: قائمة فارغة`);
  }
}

// المكتبة المحلية للمستشار
for (const a of aiLocalAnswers) {
  if (!a.keys?.length) warn("مكتبة المستشار: مدخل بلا كلمات مفتاحية");
  if (!a.a?.trim()) warn(`مكتبة المستشار: إجابة فارغة للمفاتيح ${a.keys?.join("/")}`);
}

if (errors.length) {
  console.error(`✗ فحص المحتوى: ${errors.length} مشكلة`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log(`✓ فحص المحتوى سليم: ${earthLayers.length} طبقة، ${plates.length} صفيحة، ${boundaries.length} حداً، ${glossary.length} مصطلحاً، ${quiz.length} سؤالاً، ${disasters.length} كارثة`);
