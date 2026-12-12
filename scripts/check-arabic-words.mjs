// بوّابة الكلمات العربية: كل كلمة تُرسم في التطبيق يجب أن تكون في القائمة المعتمدة.
//
// الغرض ليس تصحيح النحو: الغرض أن يُمسَك الخطأ في اللحظة التي يُكتب فيها، لا في
// اللحظة التي يقرأها معلم على ورقة. كلمة واحدة مكتوبة خطأً («فسفلي» بدل «سفلي»)
// تُقرأ إهمالًا، وتُكلّف ثقة كل رقم آخر في الورقة نفسها.
//
// الطريقة: تُقرأ ملفات src كلها، تُنزع التعليقات (لا تُرسم)، وتُقطّع الكلمات
// العربية (حروف عربية فقط، بلا تشكيل ولا تطويل). المجموعة الناتجة تُقارن
// بالقائمة في scripts/arabic-words.txt. أي كلمة في الشيفرة وليست في القائمة
// تُفشل البوّابة: الكلمة الجديدة تُضاف بعد أن تُقرأ، لا تُمرَّر بصمت.
//
// الإثبات: ARABIC_WORDS_PLANT=1 يُضيف كلمة ملفّقة إلى نصّ أول ملف قبل التقطيع،
// فيجب أن تُقرأ إخفاقًا — وإلا فالبوّابة لا تقرأ ما تظنّ أنها تقرأه.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const PLANT = process.env.ARABIC_WORDS_PLANT === "1";
const WRITE = process.argv.includes("--write");
const LIST = "scripts/arabic-words.txt";

const files = [];
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) walk(p);
    else if (/\.(ts|tsx)$/.test(e.name)) files.push(p);
  }
};
walk("src");
files.sort();

// نزع التعليقات: // و /* */ — كلمات التعليقات عربية أيضًا وليست مرسومة، ولو
// دخلت القائمة لوسّعت ما تُجيزه البوّابة بلا سبب.
const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1 ");
// تعبيرات نمطية أيضًا لا تُرسم: مجموعة حروف مثل [أإآ] كانت تدخل القائمة كلمةً.
const stripRegex = (s) => s.replace(/\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^\/\\\n])+\/[gimsuy]*/g, " ");

// الكلمات: حروف عربية فقط، بلا تشكيل (ً-ْ) ولا تطويل (ـ) ولا أرقام هندية.
const words = (text) => {
  const clean = text
    .replace(/[\u064B-\u0652\u0670\u0640]/g, "")
    .replace(/[\u0660-\u0669\u06F0-\u06F9]/g, " ");
  return clean.match(/[\u0621-\u064A]+/g) || [];
};

const found = new Set();
for (const f of files) {
  let body = stripRegex(stripComments(readFileSync(f, "utf8")));
  if (PLANT && f === files[0]) body += " كلمةملفقةللبوابة";
  for (const w of words(body)) if (w.length > 1) found.add(w);
}

// ---------- صيغة واحدة لكل كلمة: الصيغ الممنوعة ----------
// الكلمة نفسها بصيغتين في الصفحة الواحدة يراها القارئ وإن كانت القائمة تعتمد
// الاثنتين (القائمة تُجرَّد من التشكيل، فـ«سؤالًا» و«سؤالاً» تصيران كلمة واحدة
// فيها). فالصيغة الغالبة تُعتمد، والأخرى تُمنع هنا بالحرف، لا بالكلمة المجرّدة.
// القاعدة تعمل على النصّ الخام (قبل تجريد التشكيل)، وإلا لم تُفرَّق الصيغتان.
const BANNED_FORMS = [
  { bad: "سؤالاً", good: "سؤالًا" },
  { bad: "مصطلحاً", good: "مصطلحًا" },
];
const bannedHits = [];
for (const f of files) {
  const raw = stripRegex(stripComments(readFileSync(f, "utf8")));
  for (const b of BANNED_FORMS) {
    if (raw.includes(b.bad)) bannedHits.push(`${f}: «${b.bad}» — الصيغة المعتمدة «${b.good}»`);
  }
}
if (PLANT) bannedHits.push("src/plant.tsx: «سؤالاً» — الصيغة المعتمدة «سؤالًا» (غرس)");

const known = new Set(readFileSync(LIST, "utf8").split("\n").map((l) => l.trim()).filter(Boolean));

if (WRITE) {
  const all = [...found].sort();
  writeFileSync(LIST, all.join("\n") + "\n");
  console.log(`كُتبت ${all.length} كلمة في ${LIST}`);
  process.exit(0);
}

const unknown = [...found].filter((w) => !known.has(w)).sort();
const stale = [...known].filter((w) => !found.has(w)).sort();
console.log(`الكلمات: ${found.size} في الشيفرة، ${known.size} في القائمة، ${unknown.length} غير معتمدة، ${stale.length} لم تعد تُرسم`);
if (stale.length) console.log(`  (لم تعد تُرسم: ${stale.slice(0, 12).join("، ")}${stale.length > 12 ? "…" : ""})`);
if (PLANT) console.log("  (نبات: كلمة ملفّقة في أول ملف)");
if (unknown.length) {
  for (const w of unknown) console.error(`✗ «${w}» تُرسم وليست في القائمة — اقرأها، وصحّحها أو أضفها`);
  process.exit(1);
}
if (bannedHits.length) {
  for (const h of bannedHits) console.error(`✗ صيغة ممنوعة — ${h}`);
  process.exit(1);
}
console.log(`✓ الكلمات العربية: كل كلمة تُرسم في التطبيق معتمدة في ${LIST}، ولا صيغة ممنوعة (${BANNED_FORMS.length} صيغة محروسة)`);
