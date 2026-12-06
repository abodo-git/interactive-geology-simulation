// تقرير استعمال المصطلحات في الاختبار — قراءة، لا بوّابة.
//
// سبب وجوده: سؤالان كانا يقولان «البؤرة» ويعنيان «المركز السطحي»، وأربعة عشر
// سؤالًا آخر في القسم نفسه كانت سليمة. العيب لا يُمسك بفحص: «هل يستعمل السؤال
// المصطلح كما تعرّفه الموسوعة؟» حكمٌ لغوي، وبوّابة تدّعي إمساكه ستُخفق في
// الموضع الذي وُجدت له. فالبديل أن تُقصَّر القراءة: قائمة قصيرة لكل مصطلح
// بأسئلته، فيُقرأ المصطلح في سياقه بدل قراءة ثلاثة وثمانين سؤالًا.
//
// لا يُسجَّل في verify:render ولا يُخفق أبدًا: يطبع ويخرج بصفر.
// الاستخدام: node scripts/report-quiz-terms.mjs [مصطلح ...]
import { glossary, quiz } from "../src/data/content.ts";

// كان يقرأ content.ts بتعبير نمطي، وكان في القارئ عيبان: خيارٌ يحتوي «",»
// يقسم الخيارات في موضع خطأ، وسؤالٌ يتغيّر شكله يخرج من القائمة بلا أن يقول
// أحد. الملف يُستورد، والمصدر نفسه هو ما يُقرأ.
const strip = (s) => s
  .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");

const terms = glossary.map((g) => g.t);
const quizItems = quiz.map((q, i) => ({ n: i + 1, cat: q.cat, q: q.q, opts: q.opts, a: q.a, why: q.why }));

// أرضية الأعداد: التقرير لا يحكم على الاستعمال اللغوي — لكن أعداده هو ليست
// حكمًا، بل قياس. تقرير يطبع «0 سؤال» ويخرج بصفر يقول إن الاختبار لا يمسّ
// مصطلحًا، وهو كذب في 37 موضعًا. الأرضية تحوّل انكسار القراءة إلى إخفاق.
const FLOORS = { glossary: 76, quiz: 83, used: 37 };
const short = Object.entries(FLOORS)
  .filter(([k, n]) => ({ glossary: glossary.length, quiz: quizItems.length, used: null }[k] ?? 0) < n && k !== "used")
  .map(([k, n]) => `${k}: ${k === "glossary" ? glossary.length : quizItems.length} < ${n}`);

const wanted = process.argv.slice(2);
const list = wanted.length ? terms.filter((t) => wanted.some((w) => strip(t).includes(strip(w)))) : terms;
const rows = [];
for (const t of list) {
  // الاسم وما بين القوسين يُطابقان معًا: «البؤرة (الهيبوسنتر)» يُقرأ بالاسمين.
  const forms = [t, ...(t.match(/\(([^)]+)\)/g) || []).map((x) => x.slice(1, -1))].map(strip).filter(Boolean);
  const hits = [];
  for (const q of quizItems) {
    const where = [];
    if (forms.some((f) => strip(q.q).includes(f))) where.push("السؤال");
    if (forms.some((f) => strip(q.opts[q.a]).includes(f))) where.push("الإجابة");
    if (forms.some((f) => strip(q.why).includes(f))) where.push("التفسير");
    if (where.length) hits.push({ n: q.n, cat: q.cat, where, keyed: q.opts[q.a] });
  }
  rows.push({ t, hits });
}

rows.sort((a, b) => b.hits.length - a.hits.length || a.t.localeCompare(b.t, "ar"));
const used = rows.filter((r) => r.hits.length);
console.log(`مصطلحات الموسوعة: ${terms.length} · الأسئلة: ${quizItems.length} · مصطلحات تظهر في الاختبار: ${used.length}`);
console.log("لكل مصطلح: رقم السؤال (القسم) — أين يظهر — الإجابة الموسومة\n");
for (const r of used) {
  console.log(`${r.t} — ${r.hits.length}`);
  for (const h of r.hits) console.log(`  #${h.n} (${h.cat}) [${h.where.join("+")}] ← ${h.keyed.slice(0, 70)}`);
}
const belowUsed = used.length < FLOORS.used ? `used: ${used.length} < ${FLOORS.used}` : null;
const below = [...short, belowUsed].filter(Boolean);
if (below.length) {
  console.error(`\n✗ أعداد التقرير تحت أرضيتها — القراءة لم تعد ترى ما كانت تراه: ${below.join(" · ")}`);
  console.error("  إن كان النقص مقصودًا (حذف أسئلة أو مصطلحات)، فخفّض الأرضية في FLOORS بقرار مكتوب.");
  process.exit(1);
}
const unused = rows.filter((r) => !r.hits.length).map((r) => r.t);
if (unused.length) {
  console.log(`\nمصطلحات لا يمسّها أي سؤال (${unused.length}): ${unused.join(" · ")}`);
}
