// تحقق من مخرجات البناء: كل ملف يُشار إليه موجود فعلاً، ولا بقايا لمصادر غير مبنية
import { readFileSync, existsSync, statSync, readdirSync } from "node:fs";
import { join, dirname, resolve } from "node:path";

const dist = resolve("dist");
const indexPath = join(dist, "index.html");
if (!existsSync(indexPath)) {
  console.error("✗ لا يوجد dist/index.html");
  process.exit(1);
}
const html = readFileSync(indexPath, "utf8");
const problems = [];

if (html.includes("/src/main.tsx")) problems.push("index.html يشير إلى /src/main.tsx (مصدر غير مبني)");

const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)]
  .map((m) => m[1])
  .filter((u) => u.startsWith("./") && !u.startsWith("./#"));

for (const ref of refs) {
  const file = join(dist, ref.replace(/^\.\//, "").split("?")[0]);
  if (!existsSync(file)) problems.push(`مرجع مفقود في المخرجات: ${ref}`);
}

const jsFiles = readdirSync(join(dist, "assets")).filter((f) => f.endsWith(".js"));
if (jsFiles.length === 0) problems.push("لا ملفات JS في dist/assets");

const indexSize = statSync(indexPath).size;
if (indexSize > 300_000) problems.push(`index.html كبير جداً (${indexSize} بايت) — يجب أن تكون الحزمة مقسّمة`);

if (problems.length) {
  console.error(`✗ فحص المخرجات: ${problems.length} مشكلة`);
  for (const p of problems) console.error("  - " + p);
  process.exit(1);
}
console.log(`✓ المخرجات سليمة: index.html ${(indexSize / 1024).toFixed(1)} ك.ب، ${jsFiles.length} ملف JS، ${refs.length} مرجعاً`);
