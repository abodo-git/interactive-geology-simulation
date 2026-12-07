// دورة حياة المتصفح في بوّابات القياس: تنظيف عند الدخول، وقتل عند الخروج،
// ورفض القياس على جهاز يغرق.
//
// لماذا: البوّابة التي يقتلها سقف الزمن تترك متصفّحها حيًّا. اليتامى يصرخون
// عند كل قياس بعدها، فيسقط الفحص برسالة تشبه إخفاق الكود وليست منه — وقعت
// مرّتين في ليلة، وفي الثالثة بلغ الجهاز 11,105 عملية ميتة (zombie) حتى صار
// Chrome نفسه لا يستطيع إنشاء خيط: «pthread_create: Resource temporarily
// unavailable»، فيفشل التباين بلا أن يكون في التباين عيب.
//
// ثلاث قواعد، من الأرخص إلى الأغلى:
//  1. نزع المتروك عند الدخول، من السكربت نفسه لا من الغلاف: تنظيف يحدث فقط
//     إذا ناديت الأشياء بطريقة معيّنة ليس تنظيفًا بل عادة.
//  2. قتل ما شغّلناه عند كل طريق خروج، بما فيه SIGTERM من سقف الزمن: العملية
//     تحمل في سطر أوامرها /tmp/cdp-…-<pid> الخاص بهذا التشغيل، فنقتل به.
//  3. عدّ المتروك قبل القياس والرفض فوق حدّ صغير، مع طباعة العدد: قياس على
//     جهاز يغرق إخفاق كاذب، والرفض قول صحيح.
//
// الجثث (zombie) لا تُقتل: أبواها مات أو صار PID 1 لا يجمعها، وهي تُحسب على
// حدّ العمليات فتمنع الخيوط. تُعدّ وتُطبع، ويُرفض القياس إن بلغت حدًّا يمنع
// المتصفح من الإقلاع، لأن الرفض أصدق من إخفاق يلبس ثوب عيب في الصفحة.
import { readdirSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

const CHROME_BIN = () => ["google-chrome", "google-chrome-stable", "chromium"].find((b) => {
  try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; }
});
const MARK = "user-data-dir=/tmp/cdp-";
const MINE = `-${process.pid}`;
const STRAY_LIMIT = 3;
const ZOMBIE_LIMIT = 500;

const scan = () => {
  const live = [];
  let zombies = 0;
  for (const pid of readdirSync("/proc")) {
    if (!/^\d+$/.test(pid) || Number(pid) === process.pid) continue;
    let cmd = "";
    try { cmd = readFileSync(`/proc/${pid}/cmdline`, "utf8"); } catch { continue; }
    let state = "";
    try { state = readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1][0]; } catch { /* مات */ }
    if (state === "Z") {
      // الجثث تحمل الاسم في comm لا في سطر الأوامر الفارغ
      let comm = "";
      try { comm = readFileSync(`/proc/${pid}/comm`, "utf8").trim(); } catch { /* مات */ }
      if (comm.startsWith("chrome")) zombies += 1;
      continue;
    }
    if (!cmd.includes(MARK)) continue;
    live.push({ pid: Number(pid), cmd });
  }
  return { live, zombies };
};

const sleepSync = (ms) => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch { /* لا وقت */ } };

// SIGKILL على العملية الأمّ هو مصدر الجثث: أبناء Chrome يُعادون إلى PID 1 الذي لا
// يجمعهم هنا (runch-agent)، فيموتون ولا يسأل عنهم أحد. SIGTERM يمشي من الأعلى إلى
// الأسفل: Chrome يغلق أبناءه ويجمعهم ثم يخرج، فلا يبقى يتيم. الصبر قصير، ثم
// SIGKILL لمن بقي، فالتنظيف لا يتعلّق أبدًا.
const terminate = (pids) => {
  if (!pids.length) return 0;
  let killed = 0;
  for (const pid of pids) { try { process.kill(pid, "SIGTERM"); killed += 1; } catch { /* مات قبلنا */ } }
  const deadline = Date.now() + 2500;
  while (Date.now() < deadline) {
    const alive = pids.filter((pid) => { try { process.kill(pid, 0); return true; } catch { return false; } });
    if (!alive.length) break;
    sleepSync(100);
  }
  for (const pid of pids) { try { process.kill(pid, "SIGKILL"); } catch { /* خرج بسلام */ } }
  return killed;
};

// قتل الشجرة من الأوراق إلى الجذر. SIGKILL على الجذر وحده هو ما يُنتج الجثث:
// أبناء Chrome يُعادون إلى PID 1 الذي لا يجمعهم، فيموتون ولا يسأل عنهم أحد.
// يُقتل الأبناء أولًا فيبقى الأب حيًّا ليجمعهم، ثم يُغلق الأب ويُنتظر خروجه.
export const closeTree = (child) => {
  if (!child || !child.pid) return 0;
  const root = child.pid;
  const tree = () => {
    const kids = new Map();
    for (const d of readdirSync("/proc")) {
      if (!/^\d+$/.test(d)) continue;
      try {
        const stat = readFileSync(`/proc/${d}/stat`, "utf8");
        const ppid = Number(stat.split(") ")[1].split(" ")[1]);
        if (!kids.has(ppid)) kids.set(ppid, []);
        kids.get(ppid).push(Number(d));
      } catch { /* خرج */ }
    }
    const out = [];
    const walk = (pid, depth) => { for (const c of kids.get(pid) || []) { out.push({ pid: c, depth }); walk(c, depth + 1); } };
    walk(root, 1);
    return out.sort((a, b) => b.depth - a.depth);
  };
  let n = 0;
  // طبقةً طبقة: تُقتل الأوراق وحدها ويُترك أبوها حيًّا ليجمعها، ثم الطبقة التي فوقها.
  // قتل الطبقات كلها معًا يعيد الأيتام إلى PID 1 الذي لا يجمعهم، وهو أصل الجثث.
  const levels = [...new Set(tree().map((x) => x.depth))].sort((a, b) => b - a);
  for (const depth of levels) {
    const layer = tree().filter((x) => x.depth === depth).map((x) => x.pid);
    for (const pid of layer) { try { process.kill(pid, "SIGTERM"); n += 1; } catch { /* مات */ } }
    sleepSync(250);
    for (const pid of layer) { try { process.kill(pid, "SIGKILL"); } catch { /* خرج */ } }
    sleepSync(200);
  }
  try { process.kill(root, "SIGTERM"); n += 1; } catch { /* مات */ }
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    try { process.kill(root, 0); } catch { break; }
    sleepSync(100);
  }
  try { process.kill(root, "SIGKILL"); } catch { /* خرج بسلام */ }
  return n;
};

export const killStrays = () => terminate(scan().live.map((l) => l.pid));

// ما شغّلناه نحن: علامته أنه يحمل pid هذا التشغيل
const killMine = () => terminate(scan().live.filter((l) => l.cmd.includes(MINE)).map((l) => l.pid));

const preflight = () => {
  const reaped = killStrays();
  const { live, zombies } = scan();
  const parts = [];
  if (reaped > 0) parts.push(`نُزع ${reaped} متصفّحًا متروكًا`);
  if (live.length > 0) parts.push(`بقي ${live.length} حيًّا`);
  if (zombies > 0) parts.push(`${zombies} جثّة`);
  if (parts.length > 0) console.log(`… دورة المتصفح قبل القياس: ${parts.join("، ")}`);
  if (live.length > STRAY_LIMIT) {
    console.error(`✗ لم يُقس: ${live.length} متصفّحًا حيًّا متروكًا فوق الحدّ ${STRAY_LIMIT} — نظّف الجهاز ثم أعد القياس`);
    process.exit(1);
  }
  if (zombies > ZOMBIE_LIMIT) {
    // العدد مؤشّر لا حكم. ما يمنع Chrome فعلًا هو نفاد العمليات/الخيوط، فيُقاس
    // الحدّ نفسه: عدد العمليات الحالي مقابل سقف العمليات، وعدد الخيوط مقابل سقفها،
    // ويُشترط لهامش إقلاع. على صندوق PID 1 فيه لا يجمع أبناءه (runch-agent)
    // تتراكم الجثث بلا سقف: 509 جثّة من 65536 خيطًا، أي 0.8% — والمتصفح يعمل
    // ويُنتج أرقامًا سليمة. رفض القياس بالعدد كان سيوقف كل بوابة على هذا الجهاز
    // أبدًا. الحدّ يبقى إنذارًا مطبوعًا، والهامش هو الحكم.
    const threads = readdirSync("/proc").filter((d) => /^\d+$/.test(d)).reduce((n, d) => {
      try { const m = readFileSync(`/proc/${d}/status`, "utf8").match(/^Threads:\s+(\d+)/m); return n + (m ? Number(m[1]) : 0); } catch { return n; }
    }, 0);
    const threadCap = Number((readFileSync("/proc/sys/kernel/threads-max", "utf8") || "0").trim()) || 0;
    let procCap = 0;
    try { procCap = Number(execFileSync("bash", ["-c", "ulimit -u"], { encoding: "utf8" }).trim()) || 0; } catch { procCap = 0; }
    const procs = readdirSync("/proc").filter((d) => /^\d+$/.test(d)).length;
    const HEADROOM = 2000;
    console.log(`… ${zombies} جثّة متصفّح فوق الإنذار ${ZOMBIE_LIMIT} · خيوط ${threads}/${threadCap || "?"} · عمليات ${procs}/${procCap || "?"}`);
    const tight = (threadCap && threads + HEADROOM > threadCap) || (procCap && procs + HEADROOM > procCap);
    if (tight) {
      console.error(`✗ لم يُقس: الهامش أقلّ من ${HEADROOM} خيطًا/عملية — ${threads}/${threadCap} خيطًا، ${procs}/${procCap} عملية.`);
      console.error("  الجثّة لا تُقتل: أبواها مات أو PID 1 لا يجمعها، وهي تمنع Chrome من إنشاء خيوط.");
      console.error("  القياس هنا إخفاق كاذب يلبس ثوب عيب في الصفحة؛ يحتاج الجهاز إعادة تشغيل، أو أبًا يجمع أبناءه.");
      process.exit(1);
    }
  }
};

preflight();

let done = false;
const bye = (code) => {
  if (done) return;
  done = true;
  const killed = killMine();
  if (killed > 0 && code !== 0) console.log(`… أُغلق ${killed} متصفّحًا شغّله هذا الفحص`);
};
process.on("exit", () => bye(process.exitCode ?? 0));
for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) {
  process.on(sig, () => {
    console.error(`✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`);
    bye(1);
    process.exit(1);
  });
}
process.on("uncaughtException", (e) => { bye(1); console.error(e); process.exit(1); });
