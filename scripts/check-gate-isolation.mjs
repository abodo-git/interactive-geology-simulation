// كل بوابة تُشغَّل عبر scripts/lib/gate-run.sh، وإلا فليس لها فضاء عمليات.
//
// ما يُثبته هذا الفحص: الوصل. أن كل من يُشغّل Chrome يمرّ بالغلاف أو يُغلق على
// نفسه. ما لا يُثبته: أنّ الغلاف دخل الفضاء فعلًا — قد تكون النواة رفضت unshare
// (وهو ما يحدث على CI). ذلك يُطبع في كل تشغيل من gate-run.sh، وهو المكان الوحيد
// الذي يجوز فيه ادّعاء دخول الفضاء. سطر نجاح هنا يقول «دخل» كان سيُثبت ما لم يقسه.
//
// السبب: الفضاء يُغلق تسرّب الجثث من أصله، لكنه لا يُغلق شيئًا إن كتب أحدهم
// البوابة الثامنة والثلاثين على `node scripts/check-x.mjs` مباشرة. الاتّفاق
// المكتوب في وثيقة لا يُنفَّذ؛ هذا الفحص يُنفّذه: يقرأ package.json ويقرأ
// scripts/check-*.mjs، ويطلب أن يكون كل ملفّ بوابة مذكورًا في أمر يبدأ بـ
// gate-run.sh، وألّا يُشغّل أي أمر بوابةً بلا الغلاف.
//
// الإثبات: GATE_ISOLATION_PLANT=1 يُدخل أمرًا مكتوبًا بلا غلاف ويجب أن يُقرأ
// إخفاقًا — وإلا فالفحص لا يرى ما وُجد ليراه.
import "./lib/self-wrap.mjs";
import { readFileSync, readdirSync } from "node:fs";

const WRAP = "sh scripts/lib/gate-run.sh";
const plant = process.env.GATE_ISOLATION_PLANT === "1";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const scripts = { ...pkg.scripts };
if (plant) scripts["check:planted-bypass"] = "node scripts/check-rail.mjs";

const gateFiles = readdirSync("scripts").filter((f) => /^check-.*\.mjs$/.test(f)).sort();
// كل من يُشغّل Chrome، لا البوابات وحدها: الأداة اليدوية تتسرّب مثل البوابة.
const spawners = readdirSync("scripts")
  .filter((f) => f.endsWith(".mjs"))
  .filter((f) => readFileSync(`scripts/${f}`, "utf8").includes("--remote-debugging-port"))
  .sort();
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
// ما لا يمرّ عبر npm (أدوات تُشغَّل يدويًّا) يجب أن يغلق على نفسه بـself-wrap
const selfWrapped = new Set(spawners.filter((f) => readFileSync(`scripts/${f}`, "utf8").includes("./lib/self-wrap.mjs")));
for (const f of spawners) {
  if (wired.has(f) || selfWrapped.has(f)) continue;
  failures.push(`scripts/${f}: يُشغّل Chrome بلا غلاف وبلا self-wrap، فما يتركه يبقى جثّة`);
}

const lines = [
  `الملفّات: ${spawners.length} سكربتًا يُشغّل Chrome و${gateFiles.length} بوابة؛ ${wired.size} موصولة عبر الغلاف و${selfWrapped.size} تُغلق على نفسها`,
];
if (failures.length) {
  console.error(lines.join("\n"));
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(lines.join("\n"));
console.log(`✓ وصل البوابات: كل سكربت من ${spawners.length} يُشغّل Chrome موصول بالغلاف أو يُغلق على نفسه (${wired.size} عبر gate-run.sh، ${selfWrapped.size} بـself-wrap) — هذا إثبات وصلٍ لا إثبات دخول؛ دخول الفضاء أو السقوط إليه يُطبع في كل تشغيل من gate-run.sh نفسه${plant ? " (وبذرة التجاوز قُرئت إخفاقًا)" : ""}`);
