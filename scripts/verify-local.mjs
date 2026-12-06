// مشغّل الفحوص محليًا: يطبع زمن كل فحص بجانب حكمه، ويفشل بصوت عالٍ حين يُقتل
// فحص عند الحدّ الزمني. الفحص المقطوع كان يظهر كسطر ناقص أو كنجاح صامت؛ هنا
// يُقرأ «KILLED at cap» ويُحسب إخفاقًا.
//
// القائمة تُشتقّ من package.json نفسه (verify ← verify:code + verify:render)،
// فلا تبقى قائمة يدوية تتقادم حين يُضاف فحص. كل فحص يطبع سطرًا واحدًا، فسطر
// ناقص يعني أن المشغّل نفسه سقط لا أن الفحص نُسي.
//
// الاستخدام: node scripts/verify-local.mjs [اسم-سكربت ...]
// الحدّ الافتراضي 300 ثانية لكل فحص؛ يُغيّر بـCHECK_CAP_SECONDS.
// أطول فحص مقيس محليًا: check:text-layout 118 ثانية (2026-12-06).
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const CAP = Number(process.env.CHECK_CAP_SECONDS || 300);
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const scripts = pkg.scripts;

const expand = (name, seen = []) => {
  const body = scripts[name];
  if (body === undefined) throw new Error(`لا سكربت بهذا الاسم: ${name}`);
  if (seen.includes(name)) throw new Error(`دورة في السكربتات: ${[...seen, name].join(" ← ")}`);
  const out = [];
  for (const part of body.split(/\s+&&\s+/).map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^npm run ([a-z0-9:_-]+)$/);
    if (m) out.push(...expand(m[1], [...seen, name]));
    else out.push({ owner: name, cmd: part });
  }
  return out;
};

const label = (j) => {
  const f = j.cmd.match(/scripts\/([\w.-]+)\.mjs/);
  return f ? f[1] : j.owner;
};

const roots = process.argv.slice(2);
const jobs = (roots.length ? roots : ["verify"]).flatMap((r) => expand(r));
if (!jobs.length) {
  console.error("✗ لا فحوص في القائمة — المشغّل لم يجد ما يشغّله");
  process.exit(1);
}

const run = (j) => new Promise((res) => {
  const started = Date.now();
  // detached: مجموعة عمليات خاصة بالفحص، فقتل الشل وحده كان يترك الفحص يجري
  // ويكمل، فيُطبع KILLED عن فحص نجح فعلًا — إخفاق كاذب بنفس سوء النجاح الكاذب.
  const child = spawn("sh", ["-c", j.cmd], { stdio: ["ignore", "pipe", "pipe"], detached: true });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  let killed = false;
  const timer = setTimeout(() => {
    killed = true;
    try { process.kill(-child.pid, "SIGKILL"); } catch { try { child.kill("SIGKILL"); } catch { /* انتهى */ } }
  }, CAP * 1000);
  child.on("close", (code, signal) => {
    clearTimeout(timer);
    res({ ...j, secs: (Date.now() - started) / 1000, code, signal, killed, out });
  });
});

console.log(`حدّ الفحص ${CAP}s لكل فحص · ${jobs.length} فحصًا · ${jobs.map(label).join(" ← ")}`);
const results = [];
for (const j of jobs) {
  const r = await run(j);
  results.push(r);
  if (r.killed) console.log(`✗ ${label(j)} KILLED at cap ${CAP}s — الفحص لم يكمل، ولا يُعدّ ناجحًا`);
  else if (r.code !== 0) console.log(`✗ ${label(j)} ${r.secs.toFixed(1)}s exit ${r.code}${r.signal ? ` (${r.signal})` : ""}`);
  else console.log(`✓ ${label(j)} ${r.secs.toFixed(1)}s`);
}

const bad = results.filter((r) => r.killed || r.code !== 0);
const total = results.reduce((s, r) => s + r.secs, 0);
console.log(`\n${results.length} فحصًا في ${total.toFixed(1)}s · ${results.length - bad.length} نجح · ${bad.length} أخفق`);
if (bad.length) {
  for (const r of bad) {
    console.error(`\n── ${label(r)} ${r.killed ? `KILLED at cap ${CAP}s` : `exit ${r.code}`} ──`);
    const tail = r.out.trim().split("\n").slice(-14).join("\n");
    console.error(tail || "(لا مخرجات قبل الإخفاق)");
  }
  process.exit(1);
}
