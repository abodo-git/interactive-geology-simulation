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

// ---------- توازن مواضع الجواب في أوراق العمل ----------
// الخوارزمية منسوخة حرفياً من src/data/worksheet.ts — أي تعديل هنا يجب أن يقابله تعديل هناك.
const MODULE_CAT = {
  layers: "طبقات", quake: "زلازل", volcano: "براكين", plates: "صفائح",
  rock: "صخور", waves: "موجات", time: "زمن", history: "كوارث", safety: "سلامة",
};
const LETTERS = ["أ", "ب", "ج", "د"];

function hashSeed(s) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function orderFor(q, attempt) {
  const rand = mulberry32(hashSeed(q.q) + attempt * 2654435761);
  const idx = q.opts.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = idx[i];
    idx[i] = idx[j];
    idx[j] = tmp;
  }
  return { opts: idx.map((i) => q.opts[i]), a: idx.indexOf(q.a) };
}
function buildSheet(questions) {
  const cap = Math.max(2, Math.floor(questions.length * 0.4));
  const counts = [0, 0, 0, 0];
  const picks = questions.map((q) => {
    let best = { a: q.a, max: Number.MAX_SAFE_INTEGER, after: counts };
    for (let attempt = 0; attempt < 64; attempt++) {
      const o = orderFor(q, attempt);
      const after = counts.slice();
      after[o.a] += 1;
      const max = Math.max(...after);
      if (max < best.max) best = { a: o.a, max, after };
      if (max <= cap) break;
    }
    for (let i = 0; i < 4; i++) counts[i] = best.after[i];
    return { q, a: best.a };
  });
  if (questions.length >= 4) {
    const tally = [0, 0, 0, 0];
    picks.forEach((it) => { tally[it.a] += 1; });
    for (let letter = 0; letter < 4; letter++) {
      if (tally[letter] > 0) continue;
      let fixed = false;
      for (let i = 0; i < picks.length && !fixed; i++) {
        if (picks[i].a === letter) continue;
        for (let attempt = 0; attempt < 64; attempt++) {
          const o = orderFor(picks[i].q, attempt);
          if (o.a !== letter) continue;
          const after = tally.slice();
          after[picks[i].a] -= 1;
          after[letter] += 1;
          if (Math.max(...after) > cap) continue;
          picks[i] = { q: picks[i].q, a: o.a };
          for (let k = 0; k < 4; k++) tally[k] = after[k];
          fixed = true;
          break;
        }
      }
    }
  }
  return picks;
}

console.log("توزيع الحروف في أوراق العمل:");
for (const [page, cat] of Object.entries(MODULE_CAT)) {
  const qs = quiz.filter((q) => q.cat === cat);
  if (!qs.length) { warn(`ورقة ${page}: لا أسئلة للفئة «${cat}»`); continue; }
  const items = buildSheet(qs);
  const counts = [0, 0, 0, 0];
  items.forEach((it) => { counts[it.a] += 1; });
  const missing = LETTERS.filter((_, k) => counts[k] === 0);
  if (missing.length) warn(`ورقة ${page}: حروف غائبة عن المفتاح ${missing.join("، ")} (${counts.join("/")})`);
  const share = Math.max(...counts) / qs.length;
  if (share > 0.4) warn(`ورقة ${page}: حرف واحد ${Math.round(share * 100)}% من الأسئلة (${counts.join("/")})`);
  console.log(`  ${page} (${qs.length}): ${counts.join(" / ")}`);
}

// ---------- تدقيق إملائي سريع على العربية المولّدة ----------
const SPELL = [
  [/(?<![\u0621-\u064A])اسوأ/g, "أسوأ"],
  [/(?<![\u0621-\u064A])اغرق/g, "أغرق"],
  [/(?<![\u0621-\u064A])اكثر/g, "أكثر"],
  [/(?<![\u0621-\u064A])اكبر/g, "أكبر"],
  [/(?<![\u0621-\u064A])اهم(?=\s)/g, "أهم"],
  [/(?<![\u0621-\u064A])اخطر/g, "أخطر"],
  [/(?<![\u0621-\u064A])اسرع/g, "أسرع"],
  [/(?<![\u0621-\u064A])ابعد/g, "أبعد"],
  [/(?<![\u0621-\u064A])اقرب/g, "أقرب"],
  [/الال/g, "أل مكررة"],
  [/ {2,}/g, "مسافتان"],
];
function spellSweep(label, text) {
  if (!text) return;
  for (const [re, fix] of SPELL) {
    const m = String(text).match(re);
    if (m) warn(`${label}: «${m[0]}» — يُرجّح «${fix}» في: ${String(text).slice(0, 70)}`);
  }
}
for (const g of glossary) { spellSweep(`مصطلح ${g.t}`, g.t); spellSweep(`مصطلح ${g.t}`, g.d); }
for (const q of quiz) {
  spellSweep(`سؤال ${q.q}`, q.q);
  spellSweep(`شرح ${q.q}`, q.why);
  q.opts.forEach((o) => spellSweep(`خيار ${q.q}`, o));
}
for (const d of disasters) {
  spellSweep(`كارثة ${d.name}`, d.name);
  spellSweep(`كارثة ${d.name}`, d.place);
  spellSweep(`كارثة ${d.name}`, d.story);
  spellSweep(`كارثة ${d.name}`, d.lesson);
}
for (const [label, sections] of [["الزلازل", quakeSafety], ["البراكين", volcanoSafety]]) {
  for (const s of sections) {
    spellSweep(`سلامة ${label} ${s.title}`, s.title);
    [...(s.dos || []), ...(s.donts || [])].forEach((x) => spellSweep(`سلامة ${label}`, x));
  }
}

if (errors.length) {
  console.error(`✗ فحص المحتوى: ${errors.length} مشكلة`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log(`✓ فحص المحتوى سليم: ${earthLayers.length} طبقة، ${plates.length} صفيحة، ${boundaries.length} حداً، ${glossary.length} مصطلحاً، ${quiz.length} سؤالاً، ${disasters.length} كارثة`);
