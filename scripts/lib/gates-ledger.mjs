// سجلّ البوّابات: أربع حالات، لا اثنتان.
//
// لماذا: في 2026-12-10 سقط تشغيل البوّابات في خطوة تثبيت poppler-utils قبل أن
// تُشغَّل بوّابة واحدة. المهمّة قرأت «أخفق»، والشجرة لم تُقس أصلًا: تسع وعشرون
// بوّابة رسم لم تُشغَّل، ولا سطر يقول ذلك. والحالة نفسها تتكرّر بأشكال أخرى:
// أمرٌ يُقتل بسقف الوقت، أو خطوة تجهيز تفشل، أو اعتماد ناقص. وكلّها تُقرأ إخفاقًا
// في الشجرة، أو لا تُقرأ شيئًا — وكلتاهما ليست «لم يُقس».
//
// فالسجلّ يشغّل القائمة كلّها بنفسه ويسجّل لكلّ فحص واحدة من أربع:
//   ✓ نجح            (0)
//   ✗ أخفق           (1) — الشيء المقيس عطب
//   ⤬ تعذّر القياس   (2) — البوّابة لم تستطع أن تنظر (اعتماد ناقص، سقف وقت)
//   · لم يُشغَّل      — لا نتيجة لهذا الفحص في هذه الشجرة
// ويُفشل المهمّة إن كان فيها إخفاق أو تعذّر قياس أو لم يُشغَّل. فالفرق بين
// «الشيء عطب» و«لم أنظر» و«لم أصل إليه» يبقى مقروءًا في سطر واحد.
//
// النباتات: GATES_SKIP_PLANT=<اسم,اسم> يتخطّى فحوصًا فيجب أن تُقرأ «لم يُشغَّل»
// ويخرج 1؛ و GATES_UNMEASURED_PLANT=<اسم> يجعل فحصًا يخرج 2 فيجب أن يُقرأ
// «تعذّر القياس» ويخرج 1.
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const root = new URL("../../", import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("package.json", root), "utf8"));

const expand = (key) => {
  const out = [], seen = new Set();
  const walk = (k) => {
    const cmd = pkg.scripts?.[k];
    if (!cmd) throw new Error(`لا سكربت باسم ${k}`);
    // ورقة: جسمها ليس سلسلة نداءات npm — فهي الفحص نفسه.
    if (!cmd.includes("npm run ")) { if (!out.includes(k)) out.push(k); return; }
    for (const part of cmd.split("&&").map((x) => x.trim()).filter(Boolean)) {
      const m = part.match(/^npm run (?:-s )?([\w:.-]+)$/);
      if (!m) { throw new Error(`جزء غير معروف في ${k}: «${part}» — السجلّ لا يخمّن ما يشغّله`); }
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

const args = process.argv.slice(2);
const opt = (name, dflt = null) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };
const groups = { code: expand("verify:code"), render: expand("verify:render") };
const group = opt("--group", "all");
const only = opt("--only");
let list = group === "all" ? [...groups.code, ...groups.render] : groups[group];
if (!list) { console.error(`مجموعة غير معروفة: ${group}`); process.exit(2); }
if (only) list = only.split(",").map((s) => s.trim()).filter(Boolean);
if (args.includes("--list")) { for (const n of list) console.log(n); process.exit(0); }

// وضع التحقّق: يُقرأ تقرير السجلّ ويُسأل سؤالًا واحدًا — هل كل فحص متوقّع له نتيجة؟
// لأن السجلّ نفسه قد يُقتل (ذاكرة، سقف وقت، إلغاء)، وحينها لا سطر أخير ولا حكم:
// والغياب يجب أن يُقرأ «لم يُشغَّل»، لا أن يمرّ صامتًا.
if (args.includes("--verify")) {
  const path = opt("--verify");
  let rec = null;
  try { rec = JSON.parse(readFileSync(path, "utf8")); } catch { rec = null; }
  if (!rec || !Array.isArray(rec.results)) {
    console.error(`✗ لم يُشغَّل: لا تقرير للسجلّ في ${path}. السجلّ لم يُكمل، و${list.length} فحصًا بلا نتيجة. هذا ليس نجاحًا.`);
    process.exit(1);
  }
  const have = new Map(rec.results.map((r) => [r.name, r]));
  const missing = list.filter((n) => !have.has(n) || have.get(n).state === "not-run");
  const unmeasured = list.filter((n) => have.get(n)?.state === "unmeasured");
  const failed = list.filter((n) => have.get(n)?.state === "fail");
  console.log(`GATES-VERIFY: ${list.length} متوقّعًا · ${list.length - missing.length} له نتيجة · ${missing.length} بلا نتيجة`);
  if (missing.length) console.log("  لم يُشغَّل: " + missing.join("، "));
  if (unmeasured.length) console.log("  تعذّر قياسه: " + unmeasured.join("، "));
  if (failed.length) console.log("  أخفق: " + failed.join("، "));
  process.exit(missing.length || unmeasured.length || failed.length ? 1 : 0);
}

const reportPath = process.env.GATES_LEDGER_OUT || "gates-ledger.json";
const flush = () => { try { writeFileSync(reportPath, JSON.stringify({ list, results }, null, 1)); } catch { /* لا شيء */ } };

const skipPlant = new Set((process.env.GATES_SKIP_PLANT || "").split(",").map((s) => s.trim()).filter(Boolean));
const unmeasuredPlant = new Set((process.env.GATES_UNMEASURED_PLANT || "").split(",").map((s) => s.trim()).filter(Boolean));

const results = [];
for (const name of list) {
  if (skipPlant.has(name)) { results.push({ name, state: "not-run", code: null }); flush(); console.log(`· ${name}: لم يُشغَّل (نبات)`); continue; }
  if (unmeasuredPlant.has(name)) { results.push({ name, state: "unmeasured", code: 2 }); flush(); console.log(`⤬ ${name}: تعذّر القياس (نبات)`); continue; }
  const r = spawnSync("npm", ["run", "-s", name], { stdio: "inherit", cwd: new URL(".", root).pathname });
  const code = r.status === null ? 124 : r.status;
  const state = code === 0 ? "pass" : code === 2 ? "unmeasured" : "fail";
  results.push({ name, state, code });
  flush();
}

const count = (s) => results.filter((r) => r.state === s).length;
const passed = count("pass"), failed = count("fail"), unmeasured = count("unmeasured"), notRun = count("not-run");
const line = `GATES: ${results.length} فحصًا · ${passed} نجح · ${failed} أخفق · ${unmeasured} تعذّر قياسه · ${notRun} لم يُشغَّل`;
console.log(line);
if (failed) console.log("  أخفق: " + results.filter((r) => r.state === "fail").map((r) => r.name).join("، "));
if (unmeasured) console.log("  تعذّر قياسه: " + results.filter((r) => r.state === "unmeasured").map((r) => r.name).join("، "));
if (notRun) console.log("  لم يُشغَّل: " + results.filter((r) => r.state === "not-run").map((r) => r.name).join("، "));
if (process.env.GITHUB_STEP_SUMMARY) {
  try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n${line}\n` + (notRun ? `\nلم يُشغَّل: ${results.filter((r) => r.state === "not-run").map((r) => r.name).join("، ")}\n` : "")); } catch { /* لا شيء */ }
}
process.exit(failed || unmeasured || notRun ? 1 : 0);
