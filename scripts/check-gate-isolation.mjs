// كل بوابة تُشغَّل عبر scripts/lib/gate-run.sh، وإلا فليس لها فضاء عمليات.
//
// السبب: الفضاء يُغلق تسرّب الجثث من أصله، لكنه لا يُغلق شيئًا إن كتب أحدهم
// البوابة الثامنة والثلاثين على `node scripts/check-x.mjs` مباشرة. الاتّفاق
// المكتوب في وثيقة لا يُنفَّذ؛ هذا الفحص يُنفّذه: يقرأ package.json ويقرأ
// scripts/check-*.mjs، ويطلب أن يكون كل ملفّ بوابة مذكورًا في أمر يبدأ بـ
// gate-run.sh، وألّا يُشغّل أي أمر بوابةً بلا الغلاف.
//
// الإثبات: GATE_ISOLATION_PLANT=1 يُدخل أمرًا مكتوبًا بلا غلاف ويجب أن يُقرأ
// إخفاقًا — وإلا فالفحص لا يرى ما وُجد ليراه.
import { readFileSync, readdirSync } from "node:fs";

const WRAP = "sh scripts/lib/gate-run.sh";
const plant = process.env.GATE_ISOLATION_PLANT === "1";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const scripts = { ...pkg.scripts };
if (plant) scripts["check:planted-bypass"] = "node scripts/check-rail.mjs";

const gateFiles = readdirSync("scripts").filter((f) => /^check-.*\.mjs$/.test(f)).sort();
const failures = [];
const wired = new Set();

for (const [name, cmd] of Object.entries(scripts)) {
  const gate = cmd.match(/scripts\/(check-[a-z0-9-]+\.mjs)/);
  if (!gate) continue;
  if (!cmd.startsWith(WRAP)) { failures.push(`${name}: ${cmd} — بلا غلاف، فلا فضاء عمليات`); continue; }
  wired.add(gate[1]);
}
for (const f of gateFiles) {
  if (!wired.has(f)) failures.push(`scripts/${f}: ملفّ بوابة لا يُشغّله أي أمر عبر ${WRAP}`);
}

const lines = [
  `الملفّات: ${gateFiles.length} بوابة في scripts/check-*.mjs، ${wired.size} منها موصولة عبر الغلاف`,
];
if (failures.length) {
  console.error(lines.join("\n"));
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
// أدوات تُشغَّل يدويًّا لا عبر npm: تُسمّى في السطر بدل أن تُترك صامتة،
// فالقارئ يعرف أنّ الضمان يغطّي البوابات وحدها.
const adhoc = readdirSync("scripts")
  .filter((f) => f.endsWith(".mjs") && !/^check-.*\.mjs$/.test(f))
  .filter((f) => readFileSync(`scripts/${f}`, "utf8").includes("--remote-debugging-port"))
  .sort();
if (adhoc.length) lines.push(`خارج الضمان (تُشغَّل يدويًّا): ${adhoc.join(", ")}`);
console.log(lines.join("\n"));
console.log(`✓ عزل البوابات: كل بوابة من ${gateFiles.length} تعمل داخل فضاء عمليات عبر gate-run.sh، ولا أمر يشغّل بوابة بلا غلاف${plant ? " (وبذرة التجاوز قُرئت إخفاقًا)" : ""}`);
