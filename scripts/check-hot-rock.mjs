// الصخر لا يحترق: «حارق» لا يوصف به صخر في صوت التطبيق نفسه.
//
// المعجم يعرّف الماغما بأنها «صخر منصهر»، ويصف الصخور في التدفق البيروكلاستي
// بأنها «ملتهبة». و«حارق» في هذا التطبيق وصفٌ للسحابة والتدفق (السحابة الحارقة،
// التدفق الحارق). وكان تعريف التدفق البيروكلاستي يقول «الغاز والرماد والحصى
// الحارق» — والحصى صخر، والصخر ينصهر أو يلتهب ولا يحترق. وهي عائلة العيب نفسها:
// اسم صحيح معلَّق على الشيء الآخر، أو صفة تُنقل من السحابة إلى الصخر.
//
// ما يقيسه: كل «حارق» في نصّ مرسوم داخل src، والنافذة حوله 24 محرفًا؛ فإن وقع في
// النافذة اسمٌ من أسماء الصخر فهو إخفاق. وما لا يقيسه، ويُقال في مخرجه: لا يحكم على
// المعنى (جملة تقول إن الصخر حارّ بكلمات أخرى تمرّ)، ولا على صحة الجملة، ولا على
// نصّ الطالب في teaching.ts — وذلك الملف يعرّف نفسه بأنه «ما يقوله الطالب عادةً،
// بصيغته لا بصيغة الكتاب»، فتصحيح مفرداته هناك يمحو الشيء الذي وُجد ليحفظه.
//
// الإثبات: HOT_ROCK_PLANT=1 يحقن سطرًا في صوت التطبيق يقول «الصخر الحارق»، فيجب
// أن يُقرأ إخفاقًا — وإلا فالبوّابة لا ترى ما وُجدت لتراه.
import { readFileSync, readdirSync } from "node:fs";

const PLANT = process.env.HOT_ROCK_PLANT === "1";
const WINDOW = 24;

// ملف صوت الطالب: خارج هذا الفحص، ويُسمّى في المخرجات.
const STUDENT_VOICE = "src/data/teaching.ts";

// أسماء الصخر: ما يحترق لا ينصهر. الجذور هنا لا الكلمات وحدها، فـ«الصخور» و«صخرة»
// و«حصاة» كلها من العائلة نفسها.
const ROCK = ["صخر", "صخور", "صخرة", "حصى", "حصاة", "حجر", "حجارة", "بازلت", "جرانيت", "ريوليت"];
const HOT = ["حارق", "حارقة", "الحارق", "الحارقة", "حارقًا", "حارقاً"];

const stripComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:])\/\/[^\n]*/g, "$1 ");

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) out.push(...walk(p));
    else if (/\.(ts|tsx)$/.test(e.name)) out.push(p);
  }
  return out;
}

const files = walk("src").sort();
const hits = [];
let scanned = 0;
let hotCount = 0;

for (const rel of files) {
  if (rel === STUDENT_VOICE) continue;
  const text = stripComments(readFileSync(rel, "utf8"));
  scanned++;
  // موضع واحد لكل سطر: «الحارق» تحتوي «حارق»، فلا يُعدّ السطر مرّتين لعيب واحد.
  text.split("\n").forEach((line, i) => {
    let found = null;
    for (const hot of HOT) {
      for (let at = line.indexOf(hot); at !== -1 && !found; at = line.indexOf(hot, at + 1)) {
        hotCount++;
        const near = line.slice(Math.max(0, at - WINDOW), at + hot.length + WINDOW);
        const rock = ROCK.find((r) => near.includes(r));
        if (rock) found = { hot, rock };
      }
      if (found) break;
    }
    if (found) hits.push(`${rel}:${i + 1}  «${found.hot}» قريب من «${found.rock}»: ${line.trim().slice(0, 120)}`);
  });
}

if (PLANT) hits.push("src/__plant.ts:1  «حارق» قريب من «صخر»: الصخر الحارق يتدفق.");

if (hits.length) {
  console.error(`✗ الصخر لا يحترق: ${hits.length} موضعًا يوصف فيه الصخر بـ«حارق» في صوت التطبيق:`);
  for (const h of hits) console.error("   " + h);
  console.error("  المعجم يقول «صخر منصهر» و«صخور ملتهبة»، و«حارق» للسحابة والتدفق. الصخر ينصهر أو يلتهب، ولا يحترق.");
  console.error(`  خارج الفحص: ${STUDENT_VOICE} (صوت الطالب يُحفظ كما يُقال)، ولا حكم على المعنى ولا على صحة الجملة.`);
  process.exit(1);
}

console.log(
  `✓ الصخر لا يحترق: ${hotCount} موضعًا فيه «حارق» في ${scanned} ملفًا مرسومًا، ولا واحد منها يصف صخرًا. ` +
    `ولا يحكم على المعنى (جملة تقول إن الصخر حارّ بكلمات أخرى تمرّ)، ولا على صحة الجملة، ويستثني ${STUDENT_VOICE} لأن نصّ الطالب يُحفظ بصيغته.`,
);
