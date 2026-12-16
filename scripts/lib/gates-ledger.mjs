// سجلّ البوّابات: أربع حالات، لا اثنتان، وقائمة متوقّعة مكتوبة لا مشتقّة.
//
// لماذا: في 2026-12-10 سقط تشغيل البوّابات في خطوة تثبيت poppler-utils قبل أن
// تُشغَّل بوّابة واحدة. المهمّة قرأت «أخفق»، والشجرة لم تُقس أصلًا: 47 فحصًا بلا
// نتيجة، ولا سطر يقول ذلك. والحالة نفسها تتكرّر بأشكال أخرى: أمرٌ يُقتل بسقف
// الوقت، أو خطوة تجهيز تفشل، أو اعتماد ناقص. وكلّها تُقرأ إخفاقًا في الشجرة، أو
// لا تُقرأ شيئًا — وكلتاهما ليست «لم يُقس».
//
// فالسجلّ يشغّل القائمة كلّها بنفسه ويسجّل لكلّ فحص واحدة من أربع:
//   ✓ نجح            (0)
//   ✗ أخفق           (1) — الشيء المقيس عطب
//   ⤬ تعذّر القياس   (2) — البوّابة لم تستطع أن تنظر (اعتماد ناقص، سقف وقت)
//   · لم يُشغَّل      — لا نتيجة لهذا الفحص في هذه الشجرة
// ويُفشل المهمّة إن كان فيها إخفاق أو تعذّر قياس أو لم يُشغَّل. فالفرق بين
// «الشيء عطب» و«لم أنظر» و«لم أصل إليه» يبقى مقروءًا في سطر واحد.
//
// والقائمة المتوقّعة في `scripts/gates-expected.txt`، سطرًا لكل فحص. لم تُشتقّ من
// package.json عن عمد: لو اشتُقّت لحذف حذفُ فحصٍ سطرًا من المجموع بلا اسم، و46
// فحصًا كلها خضراء تبدو نجاحًا تامًّا. الآن يُقارَن الاتجاهان: فحصٌ في الملف وليس
// في package.json يُسمّى مفقودًا، وفحصٌ في package.json وليس في الملف يُسمّى غير
// مسجَّل، وكلاهما يُفشل قبل أن يُشغَّل شيء. والعدد يُقرأ من الملف، فلا يُكتب في
// مكان آخر.
//
// النباتات: GATES_SKIP_PLANT=<اسم,اسم> يتخطّى فحوصًا فتُقرأ «لم يُشغَّل» ويخرج 1؛
// و GATES_UNMEASURED_PLANT=<اسم> يجعل فحصًا يخرج 2 فتُقرأ «تعذّر القياس» ويخرج 1.
import { readFileSync, statSync, writeFileSync, appendFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { isAbsolute, resolve } from "node:path";
import { gateNames } from "./gate-names.mjs";
import { gateEvidence } from "./gate-evidence.mjs";
import { reviewLedgerRows } from "./verify-ledger-rows.mjs";

const root = new URL("../../", import.meta.url);
const rootDir = new URL(".", root).pathname;
const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));

const args = process.argv.slice(2);
const opt = (name, dflt = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };

// ما يعرفه package.json: سلسلة verify:code ثم verify:render، مفكوكة إلى أوراق.
const expand = (key) => {
  const out = [], seen = new Set();
  const walk = (k) => {
    const cmd = pkg.scripts?.[k];
    if (!cmd) throw new Error(`لا سكربت باسم ${k}`);
    if (!cmd.includes("npm run ")) { if (!out.includes(k)) out.push(k); return; }
    for (const part of cmd.split("&&").map((x) => x.trim()).filter(Boolean)) {
      const m = part.match(/^npm run (?:-s )?([\w:.-]+)$/);
      if (!m) throw new Error(`جزء غير معروف في ${k}: «${part}» — السجلّ لا يخمّن ما يشغّله`);
      const n = m[1];
      if (seen.has(n)) continue;
      seen.add(n);
      walk(n);
      if (!out.includes(n)) out.push(n);
    }
  };
  walk(key);
  return out;
};

const { names: allNames, unnamed: unnamedSteps } = gateNames(pkg.scripts);
if (unnamedSteps.length) {
  console.error(`✗ خطوة بلا اسم في package.json: ${unnamedSteps.join(" · ")} — السجلّ لا يخمّن ما يشغّله`);
  process.exit(1);
}
expand("verify:code"); expand("verify:render");   // يُبطل على جزء غير معروف
const discovered = allNames;
// والخطوة المتداخلة اسم أيضًا: `check:copy` تشغّلها `check:dist` ولا تُنادى
// بـ`npm run`، فمشتقّ يعرف `npm run` وحده يعطي 54 مقابل 55 في القائمة ويوقف
// التشغيل كله. الأسماء تُشتقّ من مكان واحد مشترك مع check:inventory.

const expectedPath = opt("--expected", "scripts/gates-expected.txt");
const absExpected = isAbsolute(expectedPath) ? expectedPath : resolve(rootDir, expectedPath);
let expected;
try {
  expected = readFileSync(absExpected, "utf8").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
} catch {
  console.error(`✗ لا قائمة متوقّعة في ${absExpected}: السجلّ لا يخمّن ما يجب أن يوجد، ولا يعدّ ما وجده نجاحًا.`);
  process.exit(1);
}
if (!expected.length) { console.error(`✗ القائمة المتوقّعة فارغة (${absExpected}).`); process.exit(1); }

const inFileNotPkg = expected.filter((n) => !discovered.includes(n));
const inPkgNotFile = discovered.filter((n) => !expected.includes(n));

// مجموعة جزئية للتشغيل المحلي فقط: لا تُقارن بالملف، وتقول ذلك.
const only = opt("--only");
const group = opt("--group");
const subset = only ? only.split(",").map((s) => s.trim()).filter(Boolean) : null;
const partial = !!(subset || group);
let list = subset || expected;
if (group) {
  const g = { code: expand("verify:code"), render: expand("verify:render") }[group];
  if (!g) { console.error(`مجموعة غير معروفة: ${group}`); process.exit(2); }
  list = g;
}

if (args.includes("--list")) {
  if (inFileNotPkg.length || inPkgNotFile.length) {
    if (inFileNotPkg.length) console.error("  في القائمة وليس في package.json: " + inFileNotPkg.join("، "));
    if (inPkgNotFile.length) console.error("  في package.json وليس في القائمة: " + inPkgNotFile.join("، "));
    process.exit(1);
  }
  for (const n of list) console.log(n);
  process.exit(0);
}

// وضع التحقّق: يُقرأ تقرير السجلّ ويُسأل سؤالًا واحدًا — هل كل فحص في القائمة له
// نتيجة؟ لأن السجلّ نفسه قد يُقتل (ذاكرة، سقف وقت، إلغاء)، وحينها لا سطر أخير:
// والغياب يجب أن يُقرأ «لم يُشغَّل»، لا أن يمرّ صامتًا.
if (args.includes("--verify")) {
  const path = opt("--verify");
  let rec = null;
  try { rec = JSON.parse(readFileSync(path, "utf8")); } catch { rec = null; }
  if (!rec || !Array.isArray(rec.results)) {
    console.error(`✗ لم يُشغَّل: لا تقرير للسجلّ في ${path}. السجلّ لم يُكمل، و${expected.length} فحصًا بلا نتيجة. هذا ليس نجاحًا.`);
    process.exit(1);
  }
  const { rows: have, invalid } = reviewLedgerRows(expected, rec.results);
  const missing = expected.filter((n) => !have.has(n) || have.get(n).state === "not-run");
  const unmeasured = expected.filter((n) => have.get(n)?.state === "unmeasured");
  const failed = expected.filter((n) => have.get(n)?.state === "fail");
  console.log(`GATES-VERIFY: ${expected.length} متوقّعًا · ${expected.length - missing.length} له نتيجة · ${missing.length} بلا نتيجة`);
  if (missing.length) console.log("  بلا نتيجة صالحة: " + missing.join("، "));
  for (const error of invalid) console.log("  نتيجة غير صالحة: " + error);
  if (unmeasured.length) console.log("  تعذّر قياسه: " + unmeasured.join("، "));
  if (failed.length) console.log("  أخفق: " + failed.join("، "));
  if (inFileNotPkg.length || inPkgNotFile.length) {
    if (inFileNotPkg.length) console.log("  في القائمة وليس في package.json: " + inFileNotPkg.join("، "));
    if (inPkgNotFile.length) console.log("  في package.json وليس في القائمة: " + inPkgNotFile.join("، "));
  }
  process.exit(missing.length || invalid.length || unmeasured.length || failed.length || inFileNotPkg.length || inPkgNotFile.length ? 1 : 0);
}

const reportPath = process.env.GATES_LEDGER_OUT || "gates-ledger.json";
const flush = () => { try { writeFileSync(reportPath, JSON.stringify({ expected, list, results }, null, 1)); } catch { /* لا شيء */ } };

if (!partial && (inFileNotPkg.length || inPkgNotFile.length)) {
  console.error(`✗ القائمة والتشغيل لا يتطابقان — ${expected.length} في القائمة، ${discovered.length} في package.json. لم يُشغَّل شيء.`);
  if (inFileNotPkg.length) console.error("  في القائمة وليس في package.json (حُذف من التشغيل؟): " + inFileNotPkg.join("، "));
  if (inPkgNotFile.length) console.error("  في package.json وليس في القائمة (غير مسجَّل؟): " + inPkgNotFile.join("، "));
  process.exit(1);
}

const skipPlant = new Set((process.env.GATES_SKIP_PLANT || "").split(",").map((s) => s.trim()).filter(Boolean));
const unmeasuredPlant = new Set((process.env.GATES_UNMEASURED_PLANT || "").split(",").map((s) => s.trim()).filter(Boolean));

if (partial) console.log(`… مجموعة جزئية (${list.length} من ${expected.length}): لا تُقارن بالقائمة المتوقّعة ولا تُقرأ نجاحًا للشجرة.`);
const results = [];
for (const name of list) {
  if (skipPlant.has(name)) { results.push({ name, state: "not-run", code: null }); flush(); console.log(`· ${name}: لم يُشغَّل (نبات)`); continue; }
  if (unmeasuredPlant.has(name)) { results.push({ name, state: "unmeasured", code: 2 }); flush(); console.log(`⤬ ${name}: تعذّر القياس (نبات)`); continue; }
  const r = spawnSync("npm", ["run", "-s", name], { stdio: "inherit", cwd: rootDir });
  const evidence = gateEvidence(r);
  if (evidence.reason) console.log(`${evidence.state === "not-run" ? "·" : "⤬"} ${name}: ${evidence.state === "not-run" ? "لم يُشغَّل" : "تعذّر القياس"} (${evidence.reason})`);
  results.push({ name, ...evidence });
  flush();
}

const count = (s) => results.filter((r) => r.state === s).length;
const passed = count("pass"), failed = count("fail"), unmeasured = count("unmeasured"), notRun = count("not-run");
const line = `GATES: ${expected.length} متوقّعًا · ${results.length} له نتيجة · ${passed} نجح · ${failed} أخفق · ${unmeasured} تعذّر قياسه · ${notRun} لم يُشغَّل`;
console.log(line);
// السقوط إلى غير الفضاء يُعدّ ويُطبع مرة واحدة مع النتيجة، بدل سطر ✗ يتكرّر
// خمسًا وعشرين مرة في تشغيل ناجح فيصير خلفية. العدّاد يكتبه gate-run.sh.
try {
  const n = statSync("/tmp/geolab-isolation-fallback").size;
  if (n > 0) console.log(`عزل: ${n} بوابة من ${expected.length} عملت بلا فضاء — ما تتركه من أيتام يبقى جثّة`);
} catch { /* كل البوّابات دخلت الفضاء */ }
if (failed) console.log("  أخفق: " + results.filter((r) => r.state === "fail").map((r) => r.name).join("، "));
if (unmeasured) console.log("  تعذّر قياسه: " + results.filter((r) => r.state === "unmeasured").map((r) => r.name).join("، "));
if (notRun) console.log("  لم يُشغَّل: " + results.filter((r) => r.state === "not-run").map((r) => r.name).join("، "));
if (process.env.GITHUB_STEP_SUMMARY) {
  try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${line}\n` + (notRun ? `\nلم يُشغَّل: ${results.filter((r) => r.state === "not-run").map((r) => r.name).join("، ")}\n` : "")); } catch { /* لا شيء */ }
}
process.exit(failed || unmeasured || notRun ? 1 : 0);
