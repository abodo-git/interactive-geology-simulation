// قاعدة المفردات: Mw قوة، لا شدة.
//
// التطبيق يعرّف الاثنين في معجمه: «مقياس العزم الزلزالي Mw» مقياس لقوة الزلزال
// (الطاقة المنبعثة)، و«الشدة الزلزالية (ميركالي)» مقياس وصفي من I إلى XII لآثاره
// على الناس والمباني. وكانت بطاقة الرئيسية تقول «أقصى شدة زلزال بالمحاكاة (Mw)»
// وسطر تقرير المختبر يقول «شدة 7.2 Mw»: رقم صحيح معلَّق على الكمية الأخرى، وهو
// الخطأ نفسه الذي يعلّمه الاختبار: «الشدة تتغير من مكان لآخر، بينما القوة رقم واحد».
//
// ما يقيسه: كل سطر مرسوم في src يجمع «Mw» و«شدة». وما لا يقيسه: التركيب وقت
// التشغيل، ولا صحة الرقم، ولا الترادفات إن جاءت بلا Mw (مقدار، عزم)، ولا التعليقات.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../", import.meta.url);
const PLANT = process.env.MW_WORDING_PLANT === "1";

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = new URL(name + (statSync(new URL(name + "/", dir), { throwIfNoEntry: false }) ? "/" : ""), dir);
    const p = fileURLToPath(full);
    if (statSync(p).isDirectory()) out.push(...walk(new URL(name + "/", dir)));
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

// النافذة 32 محرفًا: الخطأ المرصود يضع «شدة» قبل قيمة Mw بأقل من 32 محرفًا
// («شدة 7.2 Mw»، «أقصى شدة زلزال بالمحاكاة (Mw)»). والجملة التي تقابلهما
// («الشدة على السطح تختلف والقوة لا») تبعد أكثر من ذلك، فلا تُغرَق — وهذا
// حدّ الأداة: تقيس التجاور لا المعنى، والجملة التي تخلط بينهما على مسافة أطول تمرّ.
const WINDOW = 32;
const files = walk(new URL("src/", ROOT));
const hits = [];
let scanned = 0;
for (const file of files) {
  const rel = file.slice(fileURLToPath(ROOT).length);
  readFileSync(file, "utf8").split("\n").forEach((line, i) => {
    const t = line.trim();
    if (t === "" || t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return;
    scanned++;
    for (let at = t.indexOf("Mw"); at !== -1; at = t.indexOf("Mw", at + 1)) {
      const near = t.slice(Math.max(0, at - WINDOW), at + WINDOW);
      if (near.includes("شدة")) { hits.push(`${rel}:${i + 1}  ${t.slice(0, 110)}`); break; }
    }
  });
}
if (PLANT) hits.push("src/__plant.ts:1  const plant = `شدة 7.2 Mw`;");

if (hits.length) {
  console.error(`✗ مفردات Mw: ${hits.length} سطرًا يسمّي قيمة Mw شدة — Mw قوة (طاقة منبعثة)، والشدة ميركالي أو PGA:`);
  for (const h of hits) console.error("   " + h);
  console.error("  المعجم يعرّف الاثنين منفصلين، والاختبار يسأل الفرق؛ فالسطر الذي يخلطهما يعلّم الخطأ الذي يمنعه التطبيق.");
  process.exit(1);
}
console.log(`✓ مفردات Mw: ${scanned} سطرًا مرسومًا في ${files.length} ملفًا، ولا «شدة» داخل ${WINDOW} محرفًا من «Mw». لا يحكم على التركيب وقت التشغيل ولا على صحة الرقم ولا على الترادفات بلا Mw.`);
