// استخراج الادّعاءات الرقمية من المحتوى إلى قائمة واحدة تُراجَع مرة واحدة.
//
// لماذا: قراءة الجمل تمسك الكلمة الخطأ والجملة المكسورة، ولا تمسك رقمًا صحيح
// اللغة خاطئ القيمة — «1,200 سنة» لمخطوطات البحر الميت تُقرأ قراءة سليمة.
// فكل عدد وتاريخ ومقياس واسم مكان وإسناد في المحتوى يُجمع هنا، ويُراجَع كل
// واحد مقابل مصدر يُسجَّل بجانبه، حتى يستطيع من يأتي بعدنا إعادة التحقّق دون
// إعادة العمل.
//
// الاستعمال: node scripts/extract-claims.mjs > docs/claims.md
// المراجعات تُحفظ في docs/claims-reviews.json (مفتاحها الادّعاء + الموضع)، لا في
// الجدول نفسه: الجدول مولَّد، فما يُكتب فيه يدويًا يضيع عند التوليد التالي.
import fs from "node:fs";
import { quiz, glossary, disasters, earthLayers, plates, boundaries, quakeSafety, volcanoSafety } from "../src/data/content.ts";

// ما يُعدّ ادّعاءً قابلًا للتحقّق: رقم بوحدة، أو سنة، أو مقياس، أو نسبة، أو إحداثي
// الوحدة تُشترط متبوعة بحدّ كلمة: «122 من الضحايا» و«27 مارس» ليستا ادّعاءين
// بوحدة «م»، و«7 مرات» ليست «7 م».
const NUM = /(\d[\d.,]*)\s*(كيلومتر|كم²|كم³|كم\/س|كم\/ث|كم|مليار|مليون|ألف|أضعاف|ضعف|ملم|سم|متر|درجة مئوية|درجات|درجة|ثوانٍ|ثانية|سنوات|سنة|%|°|م)?(?![ء-ي])/g;
const MAG = /\b(Mw|VEI|PGA|M)\s*([\d.]+)/g;
// أعداد الضحايا والخسائر تُكتب بفواصل الآلاف وبلا وحدة، وكانت تسقط من القائمة:
// «242,469» و«220,000». ورقم بهذا الحجم على ورقة مطبوعة ادّعاء كامل.
const BIG = /(\d{1,3}(?:,\d{3})+|\d{4,})/g;

const REVIEWS_PATH = process.env.CLAIMS_REVIEWS || "docs/claims-reviews.json";
const reviews = fs.existsSync(REVIEWS_PATH) ? JSON.parse(fs.readFileSync(REVIEWS_PATH, "utf8")) : {};
const rows = [];
const add = (where, text, claim) => rows.push({ where, text: text.slice(0, 150).replace(/\s+/g, " "), claim });

const scan = (where, text) => {
  if (!text) return;
  for (const m of text.matchAll(MAG)) add(where, text, `${m[1]} ${m[2]}`);
  // الرقم الذي جاءت بعده وحدة يُسجَّل مرة واحدة بوحدته، لا مرّتين عاريًا وبوحدته
  const withUnit = new Set();
  for (const m of text.matchAll(NUM)) if (m[2]) withUnit.add(m.index);
  for (const m of text.matchAll(BIG)) if (!withUnit.has(m.index)) add(where, text, m[1]);
  for (const m of text.matchAll(NUM)) {
    // رقم عارٍ من وحدة لا يُعدّ ادّعاءً (أرقام أسئلة، أعداد خيارات)
    if (!m[2] && !/^(1[0-9]{3}|[2-9][0-9]{2})$/.test(m[1])) continue;
    add(where, text, m[0].trim());
  }
};

for (const d of disasters) {
  scan(`كارثة: ${d.name}`, `${d.scale} ${d.power} ${d.victims}`);
  scan(`كارثة: ${d.name}`, d.story);
  scan(`كارثة: ${d.name}`, d.lesson);
}
for (const g of glossary) { scan(`مصطلح: ${g.t}`, g.d); scan(`مصطلح: ${g.t}`, g.ex); }
for (const q of quiz) { scan(`سؤال: ${q.q.slice(0, 40)}`, q.opts.join(" | ")); scan(`سؤال: ${q.q.slice(0, 40)}`, q.why); }
for (const l of earthLayers) scan(`طبقة: ${l.name}`, `${l.thickness} ${l.fact}`);
for (const p of plates) scan(`صفيحة: ${p.name}`, `${p.speed} ${p.note}`);
for (const b of boundaries) scan(`حد: ${b.name ?? b.id}`, b.note ?? "");
for (const s of [...quakeSafety, ...volcanoSafety]) scan(`سلامة: ${s.title}`, (s.items || []).join(" | "));

// ===== نصوص المكوّنات =====
// البوّابة كانت تقرأ src/data/content.ts وحده، فادّعاء في نصّ مكوّن (RockCycle
// مثلًا: «حرارته بين 700 و1300°م») كان خارجها: رقم صحيح في مرجعه وكاذب في مكانه،
// ولا شيء يشتكي. والقائمة تُبنى بالمسح لا بالذاكرة: كل ملف في src/components
// يحمل نصًّا عربيًّا يقرأه زائر يدخل، وما لا يحمل يُطبع مستثنى بسببه.
const COMPONENT_DIR = "src/components";
const ARABIC = /[\u0600-\u06FF]/;
const componentFiles = fs.readdirSync(COMPONENT_DIR).filter((f) => f.endsWith(".tsx")).sort();
const scanned = [], skipped = [];
for (const f of componentFiles) {
  const src = fs.readFileSync(`${COMPONENT_DIR}/${f}`, "utf8");
  // النصوص المقتبسة والمحرَّرة (backtick) التي تحمل عربيةً وطولها 12 فأكثر:
  // ما دون ذلك تسمية زرّ أو عنوان قصير لا يحمل ادّعاءً رقميًّا.
  const literals = [...src.matchAll(/"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)]
    .map((m) => (m[1] ?? m[2] ?? "").replace(/\\n/g, " "))
    .filter((t) => t.length >= 12 && ARABIC.test(t) && !/^[\s\d.,%°-]+$/.test(t));
  if (!literals.length) { skipped.push(f); continue; }
  scanned.push(f);
  for (const t of literals) scan(`مكوّن: ${f}`, t);
}
console.error(`• نصوص المكوّنات: ${scanned.length} ملفًا مقروءًا، ${skipped.length} بلا نصّ عربي مقروء (${skipped.join("، ")})`);

// تجميع: كل ادّعاء مرة واحدة، ومعه أول موضع ظهر فيه وعدد مرّاته
const byClaim = new Map();
for (const r of rows) {
  const key = r.claim;
  if (!byClaim.has(key)) byClaim.set(key, { ...r, count: 1, places: [r.where] });
  else {
    const e = byClaim.get(key);
    e.count += 1;
    if (!e.places.includes(r.where)) e.places.push(r.where);
  }
}
const list = [...byClaim.values()].sort((a, b) => a.claim.localeCompare(b.claim, "ar"));

const rk = (r) => `${r.claim} ‖ ${r.where}`;
const reviewed = list.filter((r) => reviews[rk(r)]);
const wrong = reviewed.filter((r) => reviews[rk(r)].status === "خطأ");
const opts = reviewed.filter((r) => ["مشتّت", "خيار"].includes(reviews[rk(r)].status));

// ── المراجعة بالمعنى لا بالقيمة ─────────────────────────────────────────────
// «100 ألف ضعف حرارة هيروشيما» و«100 ألف رحلة» رقمان متطابقان وكميّتان مختلفتان.
// المراجعة مفتاحها «الادّعاء ‖ الموضع»، فالموضع الذي له مفتاحه روجع بمعناه؛ والموضع
// الذي لا مفتاح له يرث مراجعة أول موضع. ويُطبع الاثنان مفصولين حتى لا يقرأ القارئ
// ✓ على معنى لم يُراجَع. وإذا كان الادّعاء مخطئًا في موضع، فأي موضع آخر بلا مراجعة
// بمعناه يُخفق التوليد: الخطأ في معنى لا يجوز أن يمرّ على معنى آخر بالوراثة.
const ownReview = (claim, place) => reviews[`${claim} ‖ ${place}`];
const placeStatus = (claim, place, first) => {
  const own = ownReview(claim, place);
  if (own) return { status: own.status, own: true };
  const base = reviews[`${claim} ‖ ${first}`];
  return base ? { status: base.status, own: false } : { status: null, own: false };
};
let reviewedByMeaning = 0, inheritedPositions = 0;
const unresolvedWrong = [];
for (const r of list) {
  for (const place of r.places) {
    const st = placeStatus(r.claim, place, r.where);
    if (st.own) reviewedByMeaning += 1;
    else if (st.status) inheritedPositions += 1;
    if (!st.own && st.status === "خطأ") unresolvedWrong.push(`${r.claim} ‖ ${place}`);
  }
}

const cell = (v) => String(v ?? "").replace(/\|/g, "،").replace(/\s+/g, " ").trim();

console.log(`# الادّعاءات الرقمية في المحتوى\n`);
console.log(`مُستخرجة آليًا من src/data/content.ts ومن نصوص المكوّنات في src/components (كل ملف يحمل نصًّا عربيًّا يقرأه زائر؛ المستثنى يُطبع بسببه). العدد: ${list.length} ادّعاءً مختلفًا من ${rows.length} موضعًا.\n`);
console.log(`رُوجع منها ${reviewed.length}، منها ${wrong.length} خطأ و${opts.length} خيار داخل سؤال. والباقي ${list.length - reviewed.length} بلا مراجعة.\n`);
// القيمة نفسها في مواضع مختلفة ليست الكمية نفسها: «100 ألف» في «100 ألف ضعف حرارة
// هيروشيما» ليست «100 ألف رحلة». المراجعة مفتاحها «الادّعاء ‖ الموضع»، لكن الجدول
// يجمع بالقيمة، فمراجعة واحدة تُظهر ✓ على كل مواضعها. يُطبع العدد صراحةً لأن
// رقمًا يبدو مُراجَعًا وهو يحمل معنى آخر هو العائلة نفسها داخل أداة المراجعة.
const multi = reviewed.filter((r) => r.places.length > 1);
const inherited = multi.reduce((n, r) => n + (r.places.length - 1), 0);
console.log(`و${multi.length} ادّعاءً منها يظهر في أكثر من موضع (${inherited} موضعًا آخر). روجع بمعناه ${reviewedByMeaning} موضعًا (له مفتاحه في ملف المراجعات)، و${inheritedPositions} موضعًا يرث مراجعة موضع آخر حيث الأرقام تصف الشيء نفسه.\n`);
if (unresolvedWrong.length) {
  console.error(`✗ ${unresolvedWrong.length} موضعًا يرث «خطأ» من موضع آخر ولا مراجعة له بمعناه: ${unresolvedWrong.slice(0, 5).join(" · ")}`);
  process.exitCode = 1;
}
console.log(`## عائلة الخطأ التي يجب أن تُصاد أولًا: قيمة صحيحة عن كمية خاطئة\n`);
console.log(`أربع مرّات في مراجعة واحدة، وكلّها تُقرأ قراءة سليمة ولا يكشفها إلا سؤال «عن أي شيء هذا الرقم؟»:`);
console.log(`1) كتلة بدل حجم — «الوشاح السفلي 49% من كتلة الكوكب»، والمنشور 56% من حجمه.`);
console.log(`2) عرض بدل طول — «كالديرا توبا بعرض 100 كم»، و100 كم هو الطول والعرض 30.`);
console.log(`3) سنة الثوران بدل سنة الانهيار — «قبة مونتسيرات 1995 قتلت 19»، والانهيار القاتل 1997.`);
console.log(`4) عمق مدينة واحدة بدل مدينتين — «بومبي وهيركولانيوم تحت 25 مترًا»، وبومبي تحت 4–6 أمتار.`);
console.log(`وفيها فرع قريب: كلمة المقارنة تكذب على رقم صحيح — «أعمق من 11 كم» وNOAA تقيس 10,994 مترًا.\n`);
console.log(`الحالة: ☐ لم يُراجَع · ✓ صحيح · ✗ خطأ (يُصلح في المصدر) · ○ خيار مشتّت في سؤال (خاطئ بالقصد) · ◇ سنة أو قيمة حقيقية داخل قائمة خيارات.`);
console.log(`المراجعات في docs/claims-reviews.json مفتاحها «الادّعاء ‖ الموضع»، ويُعاد توليد هذا الجدول بعدها.`);
console.log(`عمود «السياق» مقتطف من أول موضع ظهر فيه الادّعاء، ليُقرأ الرقم في جملته لا وحده.`);
console.log(`والادّعاء المتكرّر يُراجَع مرة واحدة، والموضع المذكور أوله و«مرّات» تقول كم مرّة.\n`);
console.log(`| # | الادّعاء | السياق | الموضع | مواضع أخرى | مرّات | المصدر | الحالة |`);
console.log(`|---|---|---|---|---|---|---|---|`);
if (process.argv.includes("--unreviewed")) {
  const left = list.filter((r) => !reviews[rk(r)]);
  console.log(`غير مُراجَع: ${left.length} من ${list.length}`);
  for (const r of left) console.log(`- ${r.claim} ‖ ${r.where} ‖ مواضع أخرى: ${r.places.filter((w) => w !== r.where).join("، ") || "—"}`);
  process.exit(0);
}
list.forEach((r, i) => {
  const rev = reviews[rk(r)] ?? {};
  const status = rev.status === "صحيح" ? "✓" : rev.status === "خطأ" ? "✗" : rev.status === "مشتّت" ? "○" : rev.status === "خيار" ? "◇" : "☐";
  // ↳ موضع يرث مراجعة الموضع الأول لأن الأرقام تصف الشيء نفسه؛ ✓ موضع روجع بمعناه
  // بمفتاحه. الجدول يقول أيّهما، فلا يقرأ القارئ ✓ على معنى لم يُراجَع.
  const others = r.places.filter((w) => w !== r.where);
  const mark = (w) => `${ownReview(r.claim, w) ? "✓" : "↳"} ${w}`;
  const other = others.length === 0 ? "—" : others.slice(0, 3).map(mark).join("، ") + (others.length > 3 ? "…" : "");
  console.log(`| ${i + 1} | ${cell(r.claim)} | ${cell(r.text)} | ${cell(r.where)} | ${cell(other)} | ${r.count} | ${cell(rev.source)} | ${status} |`);
});
