// جدول الادّعاءات مولَّد، والملف المولَّد لا يُعيد توليد نفسه.
//
// وقعنا في هذا مرّة: docs/claims.md بقي على جملة بيناتوبو القديمة («قذف 10 كم³ من
// الرماد») بعد أن صارت البطاقة تقول «من الصخور والرماد» في ثلاث إعادات كتابة
// متتالية. الجدول كان يقرأ كتغطية وهو يصف نصًّا لا يُشحن — أسوأ من غيابه، لأن أحدًا
// لا يشكّ في جدول مكتمل. هذا هو النمط نفسه الذي أعطب غرس check:numerals: أثرٌ
// مشتقّ لا يعيد أحد اشتقاقه.
//
// ما تقيسه هذه البوّابة: هل docs/claims.md هو نفسه ما يُخرجه المولّد الآن من
// src/data/content.ts وdocs/claims-reviews.json. وما لا تقيسه: صحة الادّعاءات
// نفسها — تلك مراجعة بشرية في claims-reviews.json، والبوّابة لا تقرأ مصدرًا ولا
// تحكم على رقم.
//
// الاستعمال: node scripts/check-claims.mjs [--plant]، و--plant يزرع فرقًا في نسخة
// الذاكرة فيجب أن تُخفق (ضابط سالب لا يمسّ الملف على القرص).
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";


const PATH = "docs/claims.md";
const generated = execFileSync(process.execPath, ["scripts/extract-claims.mjs"], { encoding: "utf8" });
const committed = readFileSync(PATH, "utf8");
// مراجعات لادّعاءات لم تبقَ في الجدول: ليست خطأً (تاريخ المراجعة يبقى)، لكن عددها
// يُطبع لأن تراكمه الصامت هو العَرَض نفسه — أثر مشتقّ لا يعيد أحد اشتقاقه.
const reviews = JSON.parse(readFileSync("docs/claims-reviews.json", "utf8"));
// موضعان في الجدول: «الموضع» و«مواضع أخرى». حساب الأيتام بعمود واحد كان يعدّ
// مراجعاتٍ حيّة أيتامًا، والعكس: يُقرأ العمودان.
const positions = new Set();
for (const l of committed.split("\n")) {
  if (!l.startsWith("| ") || l.startsWith("| #")) continue;
  const cols = l.split("|");
  positions.add(cols[4]?.trim());
  // العمود يحمل علامة الوراثة: «↳» يرث و«✓» روجع بمعناه. تُنزع قبل المقارنة.
  for (const raw of (cols[5] || "").split("،")) {
    const p = raw.trim().replace(/^(?:↳|✓)\s*/u, "");
    if (p && p !== "—" && !p.endsWith("…")) positions.add(p);
  }
}
const orphans = Object.keys(reviews).filter((k) => !positions.has(k.split(" ‖ ").slice(-1)[0]));
const plant = process.argv.includes("--plant");
const expected = plant ? generated.replace("## ", "## مغيّر بالغرس ") : generated;

const claims = (committed.match(/^\| \d+ \|/gm) || []).length;
const ok = (committed.match(/\| ✓ \|$/gm) || []).length;
const other = (committed.match(/\| (?:○|◇) \|$/gm) || []).length;
const unreviewed = (committed.match(/\| ☐ \|$/gm) || []).length;

if (expected !== committed) {
  const a = expected.split("\n"), b = committed.split("\n");
  let first = 0;
  while (first < a.length && a[first] === b[first]) first++;
  console.error(`✗ ${PATH} لا يطابق ما يولّده scripts/extract-claims.mjs`);
  console.error(`  أوّل سطر مختلف: ${first + 1}`);
  console.error(`  المولَّد:  ${(a[first] || "(لا سطر)").slice(0, 120)}`);
  console.error(`  المحفوظ: ${(b[first] || "(لا سطر)").slice(0, 120)}`);
  console.error(`  أعِد التوليد: node scripts/extract-claims.mjs > ${PATH}`);
  process.exit(1);
}
// ضابط سالب للمعنى: موضعان بالرقم نفسه ومعنيان مختلفان، أحدهما مُراجَع «خطأ» والآخر
// بلا مراجعة بمعناه. المولّد يجب أن يُخفق، لأن الخطأ في معنى لا يمرّ على معنى آخر
// بالوراثة. يُزرع في ملف مؤقت لا يمسّ المستودع.
if (process.argv.includes("--plant-meaning")) {
  const { writeFileSync, mkdtempSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const reviews = JSON.parse(readFileSync("docs/claims-reviews.json", "utf8"));
  // اختر ادّعاءً له أكثر من موضع من الجدول المولَّد نفسه، ثم اجعل موضعه الأول «خطأ»
  // واحذف مراجعة موضع آخر، فيرث الخطأ ولا مراجعة له بمعناه: هذا ما يجب أن يُخفق.
  const row = generated.split("\n").find((l) => l.startsWith("| ") && !l.startsWith("| #") && l.split("|")[5]?.trim() && l.split("|")[5].trim() !== "—");
  if (!row) { console.error("✗ الغرس لم يجد ادّعاءً متعدّد المواضع"); process.exit(1); }
  const cols = row.split("|").map((x) => x.trim());
  const claim = cols[2], firstPos = cols[4], otherPos = cols[5].split("،")[0].trim().replace(/^(?:↳|✓)\s*/u, "");
  const k1 = `${claim} ‖ ${firstPos}`, k2 = `${claim} ‖ ${otherPos}`;
  reviews[k1] = { ...(reviews[k1] || { source: "غرس" }), status: "خطأ" };
  delete reviews[k2];
  const tmp = join(mkdtempSync(join(tmpdir(), "claims-plant-")), "reviews.json");
  writeFileSync(tmp, JSON.stringify(reviews));
  let red = false, msg = "";
  try {
    execFileSync(process.execPath, ["scripts/extract-claims.mjs"], { encoding: "utf8", env: { ...process.env, CLAIMS_REVIEWS: tmp } });
  } catch (e) {
    red = true; msg = String(e.stderr || "").split("\n")[0];
  }
  if (!red) { console.error("✗ الغرس لم يُكشف: خطأ في موضع مرّ على موضع آخر بالوراثة"); process.exit(1); }
  console.log(`✓ الغرس كُشف: ${msg}`);
  process.exit(0);
}

if (plant) {
  console.error("✗ الغرس لم يُكشف: الملف المزروع طابق المولَّد");
  process.exit(1);
}
console.log(
  `✓ جدول الادّعاءات مطابق للمولَّد: ${claims} ادّعاءً، ${ok} صحيح، ${other} خيار داخل سؤال أو غير ادّعاء، ${unreviewed} بلا مراجعة. ` +
    `ومراجعات لادّعاءات لم تبقَ في الجدول: ${orphans.length}. ` +
    `هذا إثبات تطابق لا إثبات صحة: البوّابة لا تقرأ مصدرًا ولا تحكم على رقم.`
);
