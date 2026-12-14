import fs from "node:fs";
// فحوص سلامة المحتوى: تُشغَّل في CI قبل البناء حتى لا ينشر خطأ في البيانات موقعاً مكسوراً
// الغرس: DATA_PLANT=1 ينسخ content.ts إلى نسخة فيها نسبة طبقة مزحزحة، ويجب أن
// يخرج الفحص أحمر. القراءة ديناميكية لهذا الغرض وحده؛ المسار الافتراضي هو
// المصدر الحقيقي، ولا يمرّ أي شيء آخر عبر هذا الباب.
const PLANT = process.env.DATA_PLANT === "1";
let dataSrc = "../src/data/content.ts";
if (PLANT) {
  const orig = fs.readFileSync("src/data/content.ts", "utf8");
  // غرس بنيوي: مؤشر جواب خارج نطاق خياراته — شرط لا يجوز أن يمرّ.
  const shifted = orig.replace("a: 0,", "a: 9,");
  if (shifted === orig) { console.error("✗ الغرس لم يُطبَّق: لم أجد مؤشر جواب في content.ts"); process.exit(1); }
  fs.writeFileSync("src/data/__plant-content.ts", shifted);
  dataSrc = "../src/data/__plant-content.ts";
}
process.on("exit", () => { if (PLANT) { try { fs.unlinkSync("src/data/__plant-content.ts"); } catch { /* رُفع */ } } });
const {
  earthLayers, plates, boundaries, glossary, quiz, disasters,
  quakeSafety, volcanoSafety, aiLocalAnswers, boundaryTypeAr,
} = await import(dataSrc);
import { isEpicenterId } from "../src/data/seismic.ts";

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

// نسب طبقات الأرض في النموذج تقارب أعماقها الحقيقية (باستثناء القشرة المكبَّرة للرؤية)
{
  const R = 6371;
  // الوشاح العلوي مستثنى: سطره الخارجي هو حد القشرة المكبَّرة للرؤية
  const want = { "النواة الداخلية": 1221, "النواة الخارجية": 3480, "الوشاح السفلي": 5711 };
  for (const l of earthLayers) {
    const target = want[l.name];
    if (!target) continue;
    const modelKm = l.rOuter * (R / 10);
    if (Math.abs(modelKm - target) > 120) warn(`طبقة ${l.name}: نصف القطر في النموذج ${Math.round(modelKm)} كم والمتوقع ${target} كم`);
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

// سرعات الصفائح معقولة (سم/سنة): لا شيء أسرع من 12 ولا أبطأ من 0.5
for (const p of plates) {
  const nums = (p.speed.match(/[0-9.]+/g) || []).map(Number);
  if (!nums.length) warn(`صفيحة ${p.name}: سرعة بلا رقم`);
  for (const v of nums) if (v < 0.5 || v > 12) warn(`صفيحة ${p.name}: سرعة غير معقولة (${v} سم/سنة)`);
}

// كارثتان في السنة نفسها بالإحداثيات نفسها = تكرار
for (let i = 0; i < disasters.length; i++) {
  for (let j = i + 1; j < disasters.length; j++) {
    const a = disasters[i], b = disasters[j];
    if (a.year === b.year && Math.abs(a.lat - b.lat) < 0.5 && Math.abs(a.lon - b.lon) < 0.5) {
      warn(`كارثة مكررة: «${a.name}» و«${b.name}» (${a.year})`);
    }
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

// كل سؤال يسمّي محاكاة موجودة فعلاً، وحالة موجودة فعلاً داخلها
for (const q of quiz) {
  if (!q.sim) continue;
  if (!MODULE_CAT[q.sim.page]) warn(`سؤال «${q.q}»: محاكاة غير معروفة «${q.sim.page}»`);
  if (q.sim.epi && !isEpicenterId(q.sim.epi)) warn(`سؤال «${q.q}»: بؤرة غير معروفة «${q.sim.epi}» في رابط المحاكاة`);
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

// ---------- تعارض بين الأسئلة: عبارة صحيحة في سؤال وخاطئة في آخر ----------
// القاعدة: التعارض الحقيقي (نفس الخيار جواباً صحيحاً في سؤال وخياراً خاطئاً في سؤال شبه مطابق) يُفشل البناء.
// وما دون ذلك يُطبع لقائمة مراجعة بشرية، ولا يُفشل إلا إذا ظهر علمٌ جديد غير موجود في ملف الأساس
// (scripts/collision-baseline.json). إزالة علمٍ من الملف مسموحة دائماً؛ الزيادة تحتاج قراراً صريحاً.
const AR_DIACRITICS = /[\u064B-\u0652\u0670\u0640]/g;
const norm = (s) =>
  String(s)
    .replace(AR_DIACRITICS, "")
    .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(/[^\u0621-\u064A0-9\s%]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const STOP = new Set(["من","في","على","الى","عن","ان","التي","الذي","مع","ثم","هو","هي","هذا","هذه","لا","ما","بين","عند","كل","بعد","قبل","حول","دون","او","و","يكون","تكون"]);
const toks = (s) => norm(s).split(" ").filter((w) => w && !STOP.has(w));
const setOf = (a) => new Set(a);
const jac = (A, B) => { let i = 0; for (const x of A) if (B.has(x)) i++; return i / (A.size + B.size - i); };

const rights = quiz.map((q) => ({ q, text: q.opts[q.a], n: norm(q.opts[q.a]), t: setOf(toks(q.opts[q.a])) }));
const wrongs = [];
quiz.forEach((q) => q.opts.forEach((o, i) => { if (i !== q.a) wrongs.push({ q, text: o, n: norm(o), t: setOf(toks(o)) }); }));
const stemT = (q) => setOf(toks(q.q));

const FLAGS = [];
const flag = (kind, phrase, a, b, note) => FLAGS.push({ kind, phrase, a, b, note });
const keyOf = (f) => `${f.kind}|${f.phrase}|${[f.a, f.b].sort().join(" || ")}`;

for (const r of rights) {
  const rs = stemT(r.q);
  for (const w of wrongs) {
    if (r.q === w.q) continue;
    const same = r.n && r.n === w.n;
    if (!same) {
      if (r.t.size >= 3 && w.t.size >= 3) {
        const j = jac(r.t, w.t);
        if (j >= 0.6) flag("option-near", r.text, r.q.q, w.q.q, `تشابه ${j.toFixed(2)}`);
      }
      continue;
    }
    const stemSim = jac(rs, stemT(w.q));
    if (stemSim >= 0.6) {
      warn(`تعارض: «${r.text}» جواب صحيح في «${r.q.q}» وخيار خاطئ في سؤال شبه مطابق «${w.q.q}»`);
    } else {
      flag("option-exact", r.text, r.q.q, w.q.q, `تشابه الجذر ${stemSim.toFixed(2)}`);
    }
  }
}
const seenRight = new Map();
for (const r of rights) {
  if (!r.n) continue;
  if (seenRight.has(r.n)) flag("answer-dup", r.text, seenRight.get(r.n).q.q, r.q.q, "الجواب نفسه في سؤالين");
  else seenRight.set(r.n, r);
}
for (const q of quiz) {
  const whyN = norm(q.why);
  if (!whyN) continue;
  for (const r of rights) {
    if (r.q === q) continue;
    if (r.n.length < 10) continue;
    if (!whyN.includes(r.n)) continue;
    const isWrongHere = q.opts.some((o, i) => i !== q.a && norm(o) === r.n);
    if (isWrongHere) warn(`تعارض: شرح «${q.q}» يذكر «${r.text}» وهو جواب صحيح في «${r.q.q}» وخيار خاطئ هنا`);
    else flag("why-mention", r.text, q.q, r.q.q, "شرح يذكر جواب سؤال آخر");
  }
}

const baselineUrl = new URL("./collision-baseline.json", import.meta.url);
const BASELINE_NOTE = "أعلام تعارض راجعها إنسان، ولكلٍّ سبب مكتوب في reasons بمفتاح بصمته. علم بلا سبب أو بصمة زائدة أو بترتيب غير قانوني تُفشل البناء. إزالة علم مسموحة.";
let baselineKeys = new Set();
// بصمة وحدها لا تقول شيئًا: «روجعت وصحيحة» و«روجعت ومرّت» تبدوان متطابقتين في
// قائمة بصمات، فتصير القائمة أرشيفًا لما توقّفنا عن النظر إليه. لذلك كل علم في
// ملف الأساس يحمل سببًا مكتوبًا، والعلم الذي لا سبب له يُعامل كغير مراجَع.
let baselineReasons = {};
try {
  const parsed = JSON.parse(fs.readFileSync(baselineUrl, "utf8"));
  baselineKeys = new Set(parsed.keys || []);
  baselineReasons = parsed.reasons || {};
} catch { baselineKeys = new Set(); baselineReasons = {}; }
const keys = FLAGS.map(keyOf);
if (process.env.WRITE_COLLISION_BASELINE === "1") {
  // الكتابة تحفظ أسباب ما بقي من البصمات: إعادة التوليد ليست إذنًا بمحو المراجعة.
  const keepReasons = {};
  for (const k of keys) if (String(baselineReasons[k] || "").trim()) keepReasons[k] = baselineReasons[k];
  fs.writeFileSync(baselineUrl, JSON.stringify({ note: BASELINE_NOTE, keys, reasons: keepReasons }, null, 2) + "\n");
  console.log(`↻ كُتب ملف الأساس: ${keys.length} علماً`);
} else {
  // PRINT_COLLISION_KEYS=1 يطبع البصمات الحالية وحدها، لمقارنتها بملف الأساس
  // حين يظهر علم لم يعد يقابل تعارضًا: الفرق يقول أي تعارض زال وأي بقي.
  if (process.env.PRINT_COLLISION_KEYS === "1") console.log(keys.join("\n"));
  const fresh = FLAGS.filter((_, i) => !baselineKeys.has(keys[i]) || !String(baselineReasons[keys[i]] || "").trim());
  if (fresh.length) {
    for (const f of fresh) {
      const k = keyOf(f);
      const why = !baselineKeys.has(k) ? "أضفه إلى scripts/collision-baseline.json بعد المراجعة" : "مسجّل بلا سبب — اكتب سبب مراجعته";
      warn(`تعارض غير مُراجَع: ${f.note} — «${f.phrase}» بين «${f.a}» و«${f.b}» (${why})`);
    }
  }
  if (FLAGS.length) console.log(`• تعارضات مراجَعة في ملف الأساس: ${FLAGS.length} — منها ${FLAGS.filter((_, i) => String(baselineReasons[keys[i]] || "").trim()).length} بسبب مكتوب (جديد أو بلا سبب: ${fresh.length})`);
  // بصمة زائدة لها سببان فقط: تغيّر نص السؤال فتحرّكت البصمة، أو كُتبت بيد
  // إنسان بشكل لا يطابق ما يحسبه keyOf. كلاهما يستحق أن يوقف البناء.
  const liveKeys = new Set(keys);
  const stale = [...baselineKeys].filter((k) => !liveKeys.has(k));
  for (const k of stale) warn(`بصمة في ملف الأساس لا تقابل تعارضًا حاليًا: ${k} — احذفها، واكتب سببًا للبصمة الجديدة إن كان النص قد تغيّر`);
  // الصيغة القانونية: kind|phrase|الجانبان مرتّبان. بصمة بترتيب مقلوب لا تطابق
  // شيئًا أبدًا، فتبدو مراجَعة وهي ليست كذلك.
  const malformed = [...baselineKeys].filter((k) => {
    const i = k.indexOf("|"); const j = k.indexOf("|", i + 1);
    if (i < 0 || j < 0) return true;
    const sides = k.slice(j + 1).split(" || ");
    return sides.length !== 2 || sides.slice().sort().join(" || ") !== sides.join(" || ");
  });
  for (const k of malformed) warn(`بصمة في ملف الأساس ليست بصيغتها القانونية: ${k} — الجانبان يجب أن يكونا مرتّبين، وإلا فهي لا تقابل شيئًا`);
  console.log(`• ملف الأساس: ${baselineKeys.size} بصمة، منها ${stale.length} زائدة و${malformed.length} غير قانونية (المطلوب صفر)`);
}

// ===== صيغة العدد (src/utils/ar.ts) =====
// الصيغة تُشتقّ لا تُكتب: العدد كلمةً في نصّ لوحة يورّث نفسه في كل جملة تحمله،
// ولو صار عدد المحطات أربعًا لكذبت «الثلاث» في أربعة مواضع بلا أن يسقط اختبار.
{
  const { arDefCount, arCountWord } = await import("../src/utils/ar.ts");
  const F = { plain: "دائرة", two: "دائرتان", few: "دوائر", many: "دائرة", gender: "f", defFew: "الدوائر", defPlain: "الدائرة", defTwo: "الدائرتان" };
  const M = { plain: "سؤال", two: "سؤالان", few: "أسئلة", many: "سؤالًا", gender: "m", defFew: "الأسئلة", defPlain: "السؤال", defTwo: "السؤالان" };
  const cases = [
    [2, F, "الدائرتان"], [2, M, "السؤالان"],
    [3, F, "الدوائر الثلاث"], [3, M, "الأسئلة الثلاثة"],
    [10, F, "الدوائر العشر"], [10, M, "الأسئلة العشرة"],
    [11, F, "الدوائر 11"], [11, M, "الأسئلة 11"],
    [103, F, "الدوائر الثلاث"],
  ];
  let checked = 0;
  for (const [n, forms, want] of cases) {
    const got = arDefCount(n, forms);
    checked++;
    if (got !== want) errors.push(`arDefCount(${n}) أعطى «${got}» والمتوقّع «${want}»`);
  }
  // الصيغة غير المعرّفة بكلمة: 3-10 كلمة، وما عداها رقم
  const words = [
    [1, F, "دائرة"], [2, F, "دائرتان"], [3, F, "ثلاث دوائر"], [3, M, "ثلاثة أسئلة"],
    [10, F, "عشر دوائر"], [10, M, "عشرة أسئلة"], [11, F, "11 دائرة"], [11, M, "11 سؤالًا"],
  ];
  for (const [n, forms, want] of words) {
    const got = arCountWord(n, forms);
    checked++;
    if (got !== want) errors.push(`arCountWord(${n}) أعطى «${got}» والمتوقّع «${want}»`);
  }
  // والمصدر لا يحمل العدد مكتوبًا: يُشتقّ من STATIONS.length
  const seis = fs.readFileSync("src/components/SeismicLab.tsx", "utf8");
  for (const lit of ["الدوائر الثلاث", "المحطات الثلاث", "ثلاث محطات", "الثلاثة في نقطة"]) {
    if (seis.includes(lit)) errors.push(`«${lit}» ما زالت مكتوبة في SeismicLab.tsx — العدد يُشتقّ من STATIONS.length`);
  }
  if (!errors.length) console.log(`• صيغة العدد: ${checked} حالة (2 و3 و10 و11 و103 في الجنسين) — والنصّ يشتقّها`);
}

if (PLANT) {
  if (!errors.length) { console.error("✗ الغرس لم يُكشف — كُتب مؤشر جواب خارج النطاق والفحص مرّ أخضر"); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${errors.length} إخفاقًا بعد كتابة مؤشر جواب خارج نطاق خياراته في نسخة من content.ts`);
  process.exit(0);
}
if (errors.length) {
  console.error(`✗ فحص المحتوى: ${errors.length} مشكلة`);
  for (const e of errors) console.error("  - " + e);
  process.exit(1);
}
console.log(`✓ فحص المحتوى سليم: ${earthLayers.length} طبقة، ${plates.length} صفيحة، ${boundaries.length} حداً، ${glossary.length} مصطلحاً، ${quiz.length} سؤالاً، ${disasters.length} كارثة`);
