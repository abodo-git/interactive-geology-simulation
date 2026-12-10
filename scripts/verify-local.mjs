// مشغّل الفحوص محليًا: يطبع زمن كل فحص بجانب حكمه، ويفشل بصوت عالٍ حين يُقتل
// فحص عند الحدّ الزمني. الفحص المقطوع كان يظهر كسطر ناقص أو كنجاح صامت؛ هنا
// يُقرأ «KILLED at cap» ويُحسب إخفاقًا.
//
// القائمة تُشتقّ من package.json نفسه (verify ← verify:code + verify:render)،
// فلا تبقى قائمة يدوية تتقادم حين يُضاف فحص. كل فحص يطبع سطرًا واحدًا، فسطر
// ناقص يعني أن المشغّل نفسه سقط لا أن الفحص نُسي.
//
// القاعدة: شغّل الفحوص من هنا، لا بـnode مباشرةً. أطول فحص (check:text-layout)
// يقارب 120 ثانية، وهو سقف الأمر الواحد في بيئة العمل؛ تشغيله مباشرةً يُقتل
// بلا تقرير. هذا المشغّل يعطي 300 ثانية لكل فحص ويسمّي القتل.
//
// الاستخدام: node scripts/verify-local.mjs [اسم-سكربت ...]
//            node scripts/verify-local.mjs --kill-selftest   (اختبار المشغّل نفسه)
// الحدّ الافتراضي 300 ثانية لكل فحص؛ يُغيّر بـCHECK_CAP_SECONDS.
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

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
  const shard = j.cmd.match(/--shard (\d)/);
  const base = f ? f[1] : j.owner;
  return shard ? `${base} [${shard[1]}]` : base;
};

// سقفٌ لكل فحص لا سقف واحد: بوّابات الطباعة تطبع سبعة معامل على كروم حقيقي،
// وقِيس مسار quake في تشغيلين 93 ث و280 ث (الثاني بمحاولتين)، فسقفها أكبر من
// سقف فحص يقرأ DOM في ثوانٍ. السقف الموحّد 300 ث كان يقتل الطباعة على آلة بطيئة
// ويسمّيها KILLED — إخفاق كاذب، وهو نفس العطب الذي وُجد المشغّل لمنعه.
const CAPS = { default: CAP, print: 1200 };
const capFor = (l) => (/print/.test(l) ? CAPS.print : CAPS.default);

const run = (j, cap = capFor(label(j))) => new Promise((res) => {
  const started = Date.now();
  // detached: مجموعة عمليات خاصة بالفحص. قتل الشل وحده كان يترك الفحص يجري
  // ويكمل، فيُطبع KILLED عن فحص نجح — إخفاق كاذب بنفس سوء النجاح الكاذب.
  // node_modules/.bin أولًا في PATH: الفحص الذي ينجح عبر npm فقط يفشل هنا برسالة
  // مضلّلة (tsc نظامي يرفض baseUrl، أو vite غير موجود)، فيُقرأ عيب المشغّل عيبًا في الكود.
  const BIN = fileURLToPath(new URL("../node_modules/.bin", import.meta.url));
  const env = { ...process.env, PATH: `${BIN}:${process.env.PATH ?? ""}` };
  const child = spawn("sh", ["-c", j.cmd], { stdio: ["ignore", "pipe", "pipe"], detached: true, env });
  let out = "";
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { out += d; });
  let killed = false;
  const timer = setTimeout(() => {
    killed = true;
    try { process.kill(-child.pid, "SIGKILL"); } catch { try { child.kill("SIGKILL"); } catch { /* انتهى */ } }
  }, cap * 1000);
  child.on("close", (code, signal) => {
    clearTimeout(timer);
    res({ ...j, pid: child.pid, secs: (Date.now() - started) / 1000, code, signal, killed, out });
  });
});

// اختبار المشغّل نفسه: فحص طويل يُقتل عند الحدّ، ثم تُسأل النواة هل ماتت
// المجموعة كلها — لا يُقبل أن السطر طُبع. النسخة الأولى طبعت KILLED لفحص
// نجح، ونسخة تقتل الشل وتترك الطفل حيًّا تُطبع الشيء نفسه.
// «المجموعة ماتت» تعني ألّا يبقى فيها عملية تعمل — لا أن kill(pid,0) يفشل.
// قتل المجموعة بـSIGKILL يقتل sh قبل أن يستطيع تبنّي طفله، فيبقى node زومبي
// (stat يبدأ بـZ) في المجموعة ويجيب kill(pid,0) بالنجاح. الزومبي ميت: لا يعمل
// ولا يحمل حالة؛ الذي يهمّ ألّا يبقى شيء يعمل. تُطبع الحالتان كي يُرى الفرق.
const groupState = async (pid) => {
  const { execFileSync } = await import("node:child_process");
  let rows = [];
  try {
    rows = execFileSync("ps", ["-o", "pid=,stat=", "-g", String(pid)], { encoding: "utf8" })
      .split("\n").map((l) => l.trim()).filter(Boolean);
  } catch { rows = []; }
  const live = rows.filter((r) => !/^\d+\s+Z/.test(r));
  return { rows, live, zombies: rows.length - live.length };
};
const groupDead = async (pid, ms = 6000) => {
  const until = Date.now() + ms;
  let last = { rows: [], live: [], zombies: 0 };
  while (Date.now() < until) {
    last = await groupState(pid);
    if (last.live.length === 0) return { dead: true, ...last };
    await new Promise((s) => setTimeout(s, 100));
  }
  return { dead: false, ...last };
};

if (process.argv.includes("--kill-selftest")) {
  const long = await run({ owner: "selftest", cmd: "node -e \"setTimeout(() => {}, 60000)\"" }, 2);
  const after = await groupDead(long.pid);
  const okKill = long.killed && after.dead;
  console.log(`${okKill ? "✓" : "✗"} القتل عند الحدّ: killed=${long.killed} · لا عملية تعمل في المجموعة=${after.dead} (زومبي ${after.zombies}) · ${long.secs.toFixed(1)}s`);
  const short = await run({ owner: "selftest", cmd: "node -e \"process.exit(0)\"" }, 30);
  const okPass = !short.killed && short.code === 0;
  console.log(`${okPass ? "✓" : "✗"} الفحص القصير: killed=${short.killed} · exit=${short.code}`);
  const failing = await run({ owner: "selftest", cmd: "node -e \"process.exit(3)\"" }, 30);
  const okFail = !failing.killed && failing.code === 3;
  console.log(`${okFail ? "✓" : "✗"} الفحص الفاشل: killed=${failing.killed} · exit=${failing.code}`);
  const all = okKill && okPass && okFail;
  console.log(all ? "✓ المشغّل: يقتل ويسمّي، ويمرّر النجاح والإخفاق كما هما" : "✗ المشغّل نفسه معطوب");
  process.exit(all ? 0 : 1);
}

const roots = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const jobs = (roots.length ? roots : ["verify"]).flatMap((r) => expand(r));
if (!jobs.length) {
  console.error("✗ لا فحوص في القائمة — المشغّل لم يجد ما يشغّله");
  process.exit(1);
}

console.log(`حدّ الفحص ${CAPS.default}s (بوّابات الطباعة ${CAPS.print}s) · ${jobs.length} فحصًا · ${jobs.map(label).join(" ← ")}`);
const results = [];
for (const j of jobs) {
  // نزع المتصفحات المتروكة قبل كل فحص: فحص قُتل عند السقف يترك متصفّحه حيًّا،
  // والمتصفحات المتروكة تُبطئ ما بعدها حتى يُقرأ الحمل إخفاقًا في التطبيق.
  // السطر يُطبع فقط حين يُنزع شيء، ومعه العدد.
  try {
    const { execFileSync } = await import("node:child_process");
    execFileSync("node", ["scripts/reap-chrome.mjs"], { stdio: "inherit" });
  } catch { /* النزع ليس شرطًا للفحص */ }
  const r = await run(j);
  results.push(r);
  if (r.killed) console.log(`✗ ${label(j)} KILLED at cap ${capFor(label(j))}s — الفحص لم يكمل، ولا يُعدّ ناجحًا`);
  else if (r.code !== 0) console.log(`✗ ${label(j)} ${r.secs.toFixed(1)}s exit ${r.code}${r.signal ? ` (${r.signal})` : ""}`);
  else {
    // سطر الفحص نفسه هو سطر النجاح: ما قاسه يُقرأ هنا، لا في تشغيل ثانٍ لقراءته.
    const own = r.out.trim().split("\n").filter((l) => l.trim().startsWith("✓")).pop();
    console.log(`✓ ${label(j)} ${r.secs.toFixed(1)}s${own ? ` · ${own.trim().replace(/^✓\s*/, "")}` : ""}`);
  }
}

const bad = results.filter((r) => r.killed || r.code !== 0);
const total = results.reduce((s, r) => s + r.secs, 0);
console.log(`\n${results.length} فحصًا في ${total.toFixed(1)}s · ${results.length - bad.length} نجح · ${bad.length} أخفق`);
if (bad.length) {
  for (const r of bad) {
    console.error(`\n── ${label(r)} ${r.killed ? `KILLED at cap ${capFor(label(r))}s` : `exit ${r.code}`} ──`);
    const tail = r.out.trim().split("\n").slice(-14).join("\n");
    console.error(tail || "(لا مخرجات قبل الإخفاق)");
  }
  process.exit(1);
}
