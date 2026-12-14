// بوّابة المفردات: كلمة قسم مكتوبة بيدها في ملف ثانٍ تُفشل البناء.
//
// السبب: اسم قسم يُكتب في كل مكوّن يحتاجه ينحرف في واحد منها ولا ينحرف في
// الباقي، فيختلف عنوان الصفحة عن اسم الشريط ولا يرى ذلك أحد حتى يراه مستخدم.
// المفردات تُعرَّف في src/data/copy.ts وحدها، وتُستورد في كل مكان آخر.
//
// الاستثناء الوحيد المعلن: src/utils/ar.ts — جدول صيغ العدد (مفرد/مثنى/جمع)،
// وفيه «كوارث» صيغةُ جمعٍ لا اسمَ قسم. الاستثناء يُطبع بعدده في كل تشغيل، ولا
// يُوسَّع بلا سطر مكتوب هنا.
//
// الاستخدام: node scripts/check-vocab.mjs
//
// القاعدة الثالثة: كل لوحة تُفتح فوق الصفحة تُغلق بـEscape. المستشار كان الوحيد
// بلا مستمع، فيُغلق بزرّ × وحده، بينما القاعدة مكتوبة في Tour.tsx: من فتح لوحةً
// بلوحة المفاتيح يخرج منها بالمفتاح نفسه. الغرس: OVERLAY_PLANT=1 ينزع المستمع من
// AIExpert في الذاكرة، فيجب أن يُقرأ إخفاقًا.

//
// القاعدة الثانية في هذا الملف: الجولة التعريفية لا تسمّي موضعًا على الشاشة.
// المدخل يتنقّل بالعرض — «المساعد الجيولوجي» في الشريط العلوي على سطح المكتب
// وفي الشريط السفلي على الهاتف — فجملة «في الأسفل» صحيحة على 360 وخاطئة على
// 1280. قِيست على 1280×900: الزرّ الظاهر عند y=2 من أعلى الشاشة، والشريط السفلي
// غير معروض أصلًا. الغرس: TOUR_POS_PLANT=1 يضيف «في الأسفل» إلى نصّ محطة، فيجب
// أن يُقرأ إخفاقًا.
import { readFileSync, readdirSync, statSync, writeFileSync, unlinkSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = "src";
const COPY = "src/data/copy.ts";
const EXEMPT = new Map([["src/utils/ar.ts", "جدول صيغ العدد: «كوارث» صيغة جمع لا اسم قسم"]]);
// استثناء مُقيَّد بكلمة بعينها: عنوان صفحة ومصطلح علمي قد يتفق حرفهما وهما
// شيئان مختلفان. «دورة الصخور» في content.ts مصطلحُ موسوعة، لا عنوان صفحة.
// والاستثناء الذي لم يعد يقابل شيئًا خطأ: يُمحى ولا يبقى يطبع صفرًا للأبد.
const SCOPED = new Map([["src/data/content.ts", { words: ["دورة الصخور"], why: "مصطلحات موسوعة، لا عناوين أقسام" }]]);

// ماسح بسيط: يجمع النصوص الحرفية خارج التعليقات، لأن تعليقًا يذكر كلمة ليس
// كتابةً لها في الواجهة.
function literals(code) {
  const out = [];
  let i = 0, line = 1, st = "code", buf = "", start = 0;
  while (i < code.length) {
    const c = code[i], n = code[i + 1];
    if (c === "\n") line++;
    if (st === "code") {
      if (c === "/" && n === "/") { st = "line"; i += 2; continue; }
      if (c === "/" && n === "*") { st = "block"; i += 2; continue; }
      if (c === '"' || c === "'" || c === "`") { st = c; buf = ""; start = line; i++; continue; }
      i++; continue;
    }
    if (st === "line") { if (c === "\n") st = "code"; i++; continue; }
    if (st === "block") { if (c === "*" && n === "/") { st = "code"; i += 2; continue; } i++; continue; }
    // داخل نص حرفي
    if (c === "\\") { buf += code.slice(i, i + 2); i += 2; continue; }
    if (c === st) { out.push({ text: buf, line: start }); st = "code"; i++; continue; }
    buf += c; i++;
  }
  return out;
}

const vocab = [...new Set(literals(readFileSync(COPY, "utf8")).map((l) => l.text))];
const vocabSet = new Set(vocab);
if (vocab.length < 5) { console.error(`✗ المفردات: قرأت ${vocab.length} كلمة فقط من ${COPY} — القراءة نفسها معطوبة`); process.exit(1); }

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(p)) out.push(p);
  }
  return out;
}

// الغرس: VOCAB_PLANT=1 يكتب ملفًا يكتب كلمة قسم بيدها، ويجب أن يخرج الفحص أحمر.
const PLANT = process.env.VOCAB_PLANT === "1";
const PLANT_PATH = join(SRC, "__plant-vocab.tsx");
if (PLANT) writeFileSync(PLANT_PATH, `export const plant = "${vocab[0]}";\n`);
process.on("exit", () => { if (PLANT) { try { unlinkSync(PLANT_PATH); } catch { /* رُفع */ } } });

const files = walk(SRC).sort();
const errors = [];
let scanned = 0, exemptHits = 0;
for (const f of files) {
  const rel = relative(".", f).replace(/\\/g, "/");
  if (rel === COPY) continue;
  scanned++;
  const ls = literals(readFileSync(f, "utf8"));
  if (EXEMPT.has(rel)) {
    const hits = ls.filter((l) => vocabSet.has(l.text));
    exemptHits += hits.length;
    if (!hits.length) errors.push(`${rel}: استثناء لا يقابل شيئًا — لا كلمة مفردات في هذا الملف، فاحذفه من EXEMPT`);
    continue;
  }
  const skip = SCOPED.get(rel);
  if (skip) for (const w of skip.words) {
    if (!ls.some((l) => l.text === w)) errors.push(`${rel}: استثناء لا يقابل شيئًا — «${w}» لم تعد مكتوبة هنا، فاحذفها من SCOPED`);
  }
  for (const l of ls) if (vocabSet.has(l.text) && !(skip && skip.words.includes(l.text))) errors.push(`${rel}:${l.line}: «${l.text}» مكتوبة بيدها — استوردها من ${COPY}`);
}

console.log(`• المفردات: ${vocab.length} كلمة معرَّفة في ${COPY}؛ فُحص ${scanned} ملفًا؛ استثناء معلن: ${EXEMPT.size} (${exemptHits} إصابة)، واستثناء جزئي: ${SCOPED.size}؛ مخالفات: ${errors.length}`);

// --- القاعدة الثانية: الجولة لا تسمّي مواضع ---
const TOUR = "src/components/Tour.tsx";
const TOUR_POS_PLANT = process.env.TOUR_POS_PLANT === "1";
const POSITIONS = ["في الأسفل", "في الأعلى", "أسفل الشاشة", "أعلى الشاشة"];
let tourSrc = readFileSync(TOUR, "utf8");
if (TOUR_POS_PLANT) tourSrc = tourSrc.replace("ستّ محطات", "ستّ محطات في الأسفل");
const stations = literals(tourSrc).map((l) => l.text).filter((t) => /[\u0600-\u06FF]/.test(t) && t.length > 40);
const tourErrors = [];
if (stations.length !== 6) tourErrors.push(`${TOUR}: قرأت ${stations.length} نصّ محطة، والمتوقّع 6 — القراءة نفسها معطوبة`);
for (const t of stations) for (const p of POSITIONS) {
  if (t.includes(p)) tourErrors.push(`${TOUR}: محطة تقول «${p}» — الموضع يتغيّر بالعرض، فلا يُسمّى`);
}
console.log(`• الجولة: ${stations.length} محطة؛ مواضع مسمّاة: ${tourErrors.length}`);

// --- القاعدة الثالثة: اللوحات تُغلق بـEscape ---
const OVERLAY_PLANT = process.env.OVERLAY_PLANT === "1";
const overlayFiles = walk(SRC).filter((f) => /\.tsx$/.test(f));
const overlayErrors = [];
let overlayCount = 0;
for (const f of overlayFiles) {
  const rel = relative(".", f).replace(/\\/g, "/");
  let src = readFileSync(f, "utf8");
  if (OVERLAY_PLANT && rel === "src/components/AIExpert.tsx") src = src.replace(/"Escape"/g, '"EscapeX"');
  // لوحة = تُركَّب في بوابة، أو تُعلن نفسها حوارًا، أو تحمل لوحة باسم
  const isOverlay = /createPortal\(/.test(src) || /role="dialog"/.test(src) || /data-panel=/.test(src);
  if (!isOverlay) continue;
  overlayCount++;
  if (!/"Escape"/.test(src)) overlayErrors.push(`${rel}: لوحة بلا مستمع Escape — تُغلق بزرّ وحده`);
}
console.log(`• اللوحات: ${overlayCount} ملفًا؛ بلا Escape: ${overlayErrors.length}`);
if (OVERLAY_PLANT) {
  if (!overlayErrors.length) { console.error("✗ الغرس لم يُكشف — نُزع المستمع من AIExpert والفحص مرّ أخضر"); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${overlayErrors.length} لوحة بلا Escape بعد نزع المستمع`);
  process.exit(0);
}

if (TOUR_POS_PLANT) {
  if (!tourErrors.length) { console.error("✗ الغرس لم يُكشف — أُضيف «في الأسفل» إلى نصّ محطة والفحص مرّ أخضر"); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${tourErrors.length} إصابة بعد إضافة موضع إلى نصّ محطة`);
  process.exit(0);
}
for (const [p, why] of EXEMPT) console.log(`  - مستثنى: ${p} — ${why}`);
for (const [p, v] of SCOPED) console.log(`  - مستثنى جزئيًا: ${p} — ${v.words.join("، ")} (${v.why})`);
if (PLANT) {
  if (!errors.length) { console.error(`✗ الغرس لم يُكشف — كُتبت «${vocab[0]}» بيدها في ${PLANT_PATH} والفحص مرّ أخضر`); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${errors.length} إصابة بعد كتابة «${vocab[0]}» بيدها في ${PLANT_PATH}`);
  process.exit(0);
}
if (errors.length) {
  console.error(`✗ المفردات: ${errors.length} كلمة قسم مكتوبة خارج ${COPY}`);
  for (const e of errors) console.error("  - " + e);
}
if (tourErrors.length) {
  console.error(`✗ الجولة تسمّي موضعًا على الشاشة: ${tourErrors.length}`);
  for (const e of tourErrors) console.error("  - " + e);
}
for (const e of overlayErrors) console.error("  - " + e);
if (errors.length || tourErrors.length || overlayErrors.length) process.exit(1);
