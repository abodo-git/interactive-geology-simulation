// مُشغّل البوابة بزمن لكل مرحلة. `npm run verify` يربط المراحل بـ&& ولا يطبع
// زمنًا، فتقول «اخفق» أو «نجح» ولا تقول أين ذهب الوقت. هذا الملف يشغّل نفس
// المراحل بالترتيب نفسه، ويطبع زمن كل مرحلة، ويجمع الزمن الكلي، ويتوقّف عند أول
// إخفاق كما يفعل &&. لا يغيّر أي فحص: هو نفس أوامر package.json.
//
//   node scripts/verify-timed.mjs              كل المراحل
//   node scripts/verify-timed.mjs check:dist   مرحلة واحدة (للتحقّق من المشغّل)
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const only = process.argv.slice(2);
const expand = (name) => {
  const s = pkg.scripts[name];
  if (!s) throw new Error(`لا مرحلة بالاسم ${name}`);
  const parts = s.split(/\s*&&\s*/);
  return parts.every((p) => p.startsWith("npm run ")) ? parts.flatMap((p) => expand(p.slice(8).trim())) : [name];
};
const stages = only.length ? only.flatMap(expand) : [...expand("verify:code"), ...expand("verify:render")];

const rows = [];
const t0 = Date.now();
for (const stage of stages) {
  const start = Date.now();
  const r = spawnSync("npm", ["run", stage], { stdio: "inherit", cwd: new URL("..", import.meta.url) });
  const secs = (Date.now() - start) / 1000;
  rows.push({ stage, secs, code: r.status ?? 1 });
  if (r.status !== 0) break;
}
const total = (Date.now() - t0) / 1000;
console.log("\n── الزمن لكل مرحلة ──");
for (const r of rows) console.log(`${r.code === 0 ? "✓" : "✗"} ${r.stage.padEnd(22)} ${r.secs.toFixed(1)} ث`);
console.log(`المجموع ${total.toFixed(1)} ث عبر ${rows.length} مرحلة`);
const failed = rows.find((r) => r.code !== 0);
if (failed) { console.error(`\n✗ توقّف عند ${failed.stage}`); process.exit(1); }
if (rows.length !== stages.length) { console.error("\n✗ لم تُشغَّل كل المراحل"); process.exit(1); }
