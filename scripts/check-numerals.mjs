// حراسة الأرقام: نظام واحد للأرقام في الواجهة العربية — أرقام غربية (0-9) في كل مكان.
// مصر تكتب 123 لا ١٢٣، فالأرقام الهندية الشرقية شاذّة في واجهة مصرية.
// تفحص هذه الحراسة المصدر والمخرجات المبنية، وتفشل على أي رقم شرقي جديد
// أو على أي تنسيق عددي عربي بلا -u-nu-latn (لأن ar-EG وحدها تولّد ٠١٢٣).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, extname, basename } from "node:path";

const EASTERN = /[\u0660-\u0669\u06F0-\u06F9]/; // هندية شرقية + فارسية
const SELF = basename(import.meta.filename || "check-numerals.mjs");
const CODE = new Set([".ts", ".tsx", ".js", ".mjs", ".jsx", ".css", ".html", ".json"]);

const files = [];
function walk(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (CODE.has(extname(name)) && name !== SELF) files.push(p);
  }
}
walk("src");
walk("scripts");
if (existsSync("index.html")) files.push("index.html");
walk("dist/assets");

const problems = [];
for (const f of files) {
  const text = readFileSync(f, "utf8");
  text.split("\n").forEach((line, i) => {
    if (EASTERN.test(line)) problems.push(`${f}:${i + 1} رقم هندي شرقي — ${line.trim().slice(0, 90)}`);
    // ar-EG وحدها تعطي ٠١٢٣؛ المطلوب ar-EG-u-nu-latn أو تنسيق غربي صريح
    const m = line.match(/(?:toLocaleString|NumberFormat)\(\s*["'](ar[^"']*)["']/);
    if (m && !m[1].includes("-u-nu-latn")) problems.push(`${f}:${i + 1} تنسيق عربي بلا أرقام غربية (${m[1]}) — ${line.trim().slice(0, 80)}`);
  });
}

if (problems.length) {
  console.error("✗ أرقام غير موحّدة:\n" + problems.map((p) => "  " + p).join("\n"));
  process.exit(1);
}
console.log(`✓ الأرقام موحّدة غربية في ${files.length} ملفاً (مصدر ومخرجات)`);
