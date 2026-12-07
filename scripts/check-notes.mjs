// بوّابة ملاحظة المعلم: كل خطأ منسوب إلى سؤال حقيقي، ولا وحدة تُرسم فارغة.
//
// الفكرة: الشرح في بيانات الاختبار هو المصدر الوحيد للخطأ في هذا التطبيق، فإن
// لم يكن نصّ السؤال موجودًا حرفيًا فالنسبة كاذبة. والوحدة التي لا خطأ لها لا
// تُحشى: تُترك بلا ملاحظة، وهذه البوّابة تطبع أي وحدة ناقصة كي يظهر النقص.
import { quiz } from "../src/data/content.ts";
import { CAT } from "../src/data/copy.ts";
import { teachingNotes } from "../src/data/teaching.ts";

const SIM_PAGES = ["layers", "volcano", "quake", "plates", "waves", "rock", "time", "history", "safety"];
// اسم التصنيف كما يُخزَّن في السؤال عربيًّا (CAT.layers = "طبقات")، والصفحة مفتاحه
const CAT_OF_PAGE = Object.fromEntries(SIM_PAGES.map((p) => [p, CAT[p]]));

function validate(notes, label) {
  const errors = [];
  const seen = new Set();
  for (const n of notes) {
    if (!SIM_PAGES.includes(n.page)) { errors.push(`${label}: صفحة غير معروفة «${n.page}»`); continue; }
    if (seen.has(n.page)) errors.push(`${label}: ملاحظتان للوحدة «${n.page}»`);
    seen.add(n.page);
    if (!Array.isArray(n.misconceptions) || n.misconceptions.length === 0) {
      errors.push(`${label}: ${n.page} — قائمة أخطاء فارغة (الوحدة الرقيقة تُترك بلا ملاحظة، لا تُحشى)`);
      continue;
    }
    for (const w of n.misconceptions) {
      const item = quiz.find((x) => x.q === w.q);
      if (!item) errors.push(`${label}: ${n.page} — نصّ سؤال غير موجود في بيانات الاختبار: «${String(w.q).slice(0, 48)}»`);
      else if (item.cat !== CAT_OF_PAGE[n.page]) errors.push(`${label}: ${n.page} — السؤال من تصنيف «${item.cat}» لا من تصنيف الوحدة`);
      if (!w.says || !String(w.says).trim()) errors.push(`${label}: ${n.page} — خطأ بلا صياغة طالب`);
    }
    for (const f of ["move", "check"]) {
      if (!n[f] || !String(n[f]).trim()) errors.push(`${label}: ${n.page} — الحقل ${f} فارغ`);
    }
    // الحركة تسمّي مقبضًا: تُرفض الحركة العامة التي لا تذكر أي مقبض معروف
    const HANDLES = ["شريط", "تبويب", "غرفة التحكم", "المهمة", "أنواع الحدود", "مختبر الموجات", "المقياس الزمني", "SiO₂", "مقياس ريختر", "عمق البؤرة", "مرشّح", "خريطة", "المفتاح", "دليل السلامة"];
    if (!HANDLES.some((h) => String(n.move).includes(h))) errors.push(`${label}: ${n.page} — الحركة لا تسمّي أي مقبض في الوحدة`);
  }
  return errors;
}

const errors = validate(teachingNotes, "ملاحظات");
const missing = SIM_PAGES.filter((p) => !teachingNotes.some((n) => n.page === p));
const totalWrong = teachingNotes.reduce((s, n) => s + (n.misconceptions?.length || 0), 0);

// النموذج السلبي: نفس المدقّق على نسخة فيها نسبة كاذبة — إن مرّت، فالمدقّق فارغ
const planted = [...teachingNotes, { page: "layers", misconceptions: [{ q: "سؤال مُستعار لا وجود له في الاختبار", says: "خطأ" }], move: "شريط", check: "?" }];
const plantedErrors = validate(planted, "نموذج");
if (plantedErrors.length === 0) errors.push("النموذج السلبي مرّ: المدقّق لا يرفض نسبة كاذبة");

console.log(`ملاحظات: ${teachingNotes.length} وحدة من ${SIM_PAGES.length} · ${totalWrong} خطأ منسوبًا إلى سؤال`);
for (const n of teachingNotes) console.log(`  ${n.page}: ${n.misconceptions.length} أخطاء`);
if (missing.length) console.log(`  بلا ملاحظة (تُترك رقيقة): ${missing.join(", ")}`);
if (errors.length) { for (const e of errors) console.error("✗ " + e); process.exit(1); }
console.log("✓ ملاحظة المعلم: كل خطأ منسوب إلى سؤال موجود في تصنيف وحدته، ولا قائمة فارغة، والحركة تسمّي مقبضًا");
