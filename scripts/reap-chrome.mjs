// نزع المتصفحات المتروكة قبل القياس: البوّابة التي يقتلها السقف الزمني تترك
// متصفّحها حيًّا، والمتصفحات المتروكة تبطئ كل قياس بعدها حتى يصير الإخفاق
// «البوّابة سقطت» وهو في الحقيقة «الجهاز مشغول». مرّتين في ليلة واحدة كان
// السبب هو الحمل، لا التطبيق؛ فالنزع صار خطوة قبل كل فحص لا تنظيفًا يدويًا.
//
// يطبع سطرًا فقط إن نزع شيئًا، ويطبع العدد الذي نزعه. لا يفشل أبدًا: تعذّر
// قراءة /proc أو قتل عملية ليس سببًا لإسقاط فحص.
import { readdirSync, readFileSync } from "node:fs";

const MARK = "user-data-dir=/tmp/cdp-";
const me = process.pid;
let killed = 0;
const names = [];
try {
  for (const pid of readdirSync("/proc")) {
    if (!/^\d+$/.test(pid) || Number(pid) === me) continue;
    let cmd = "";
    try { cmd = readFileSync(`/proc/${pid}/cmdline`, "utf8"); } catch { continue; }
    if (!cmd.includes(MARK)) continue;
    // لا نقتل عملية الوالد: المشغّل نفسه لا يحمل هذا الوسم، لكن الحذر أرخص
    const ppid = Number((() => { try { return readFileSync(`/proc/${pid}/stat`, "utf8").split(") ")[1].split(" ")[1]; } catch { return 0; } })());
    if (ppid === me) continue;
    try { process.kill(Number(pid), "SIGKILL"); killed += 1; names.push(pid); } catch { /* مات قبلنا */ }
  }
} catch { /* لا /proc */ }
if (killed > 0) console.log(`… نُزع ${killed} متصفّحًا متروكًا قبل القياس (${names.slice(0, 6).join(", ")}${killed > 6 ? "…" : ""})`);
