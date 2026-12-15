// بوّابة مخرجات المحاكيات: ما يحسبه المحاكي، لا كيف يُرسم.
//
// كل بوّاباتنا الأخرى تقيس الحجم والتباين والتغطية والسلوك. لا واحدة منها تقول
// إنّ الرقم المعروض صحيح. هذا الملف يقارن الرقم المرسوم بتوقّع مكتوب هنا،
// مستقلًّا عن الشيفرة التي أنتجته: لا يُستورد ثابت من التطبيق، ولا تُنادى دالّة
// منه — لأنّ ثابتًا خاطئًا في موضع واحد خاطئ في الموضعين، فتتفق البوّابة مع
// الخطأ.
//
// نطاقان مقيسان اليوم:
//  1) البركان: مؤشر الانفجار VEI المرسوم = round(e·7) حيث e دالّة السيليكا
//     والغاز، ونطاق الحجم المرسوم بجانبه = جدول Newhall & Self 1982.
//  2) الزلزال: التسارع PGA المرسوم = نموذج التوهين المعلَّق، ووسم الشدة يجب أن
//     يكون النطاق الذي يعطيه جدول الحدود في هذا الملف للرقم المرسوم نفسه.
//     تُقاس حدود النطاقات على جانبي كل حدّ، لا في منتصفها: خطأ بمقدار درجة في
//     جدول حدود لا يُرى في المنتصف، وهو الخطأ الوحيد الذي يهمّ.
//
// النباتات: SIM_VEI_PLANT=1 يزحزح التوقّع درجة، و SIM_PGA_SLOPE_PLANT=1 يعيد
// الميل إلى 0.55 (الانحدار المسجَّل في تعليق الشيفرة: كان يثبّت كل ما فوق Mw7
// عند السقف فيموت المنزلق). كلاهما يجب أن يُخفق ويسمّي الموضع.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { MMI_TABLE } from "./lib/mmi-table.mjs";
import { spawn, execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const PORT_WEB = 5900 + Math.floor(Math.random() * 120);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9100 + Math.floor(Math.random() * 150);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const failures = [];
const lines = [];
const fail = (m) => failures.push(m);
const pass = (m) => lines.push(`✓ ${m}`);

const VEI_MAX = 7;            // سقف المؤشر في هذا المحاكي (VEI الحقيقي 0–8)
const SLOPE = process.env.SIM_PGA_SLOPE_PLANT === "1" ? 0.55 : 0.35;
const VEI_SHIFT = process.env.SIM_VEI_PLANT === "1" ? 1 : 0;

// جدول Newhall & Self: حدود حجم المقذوفات بالمتر المكعّب لكل درجة.
// الدرجة 0 مفتوحة من الأسفل (كل ما دون 10⁴ م³): الجدول هنا كان يضع لها حدًّا
// سفليًّا 10³ لم ينشره أحد، فقبل الرسم «0 – 0.00001 كم³» — صفرٌ بدل ألف متر مكعّب.
const VEI_VOLUME = [
  [null, 1e4], [1e4, 1e6], [1e6, 1e7], [1e7, 1e8], [1e8, 1e9],
  [1e9, 1e10], [1e10, 1e11], [1e11, 1e12], [1e12, 1e13],
];
// حدود الشدة على PGA بالـg، من الجدول المنشور في scripts/lib/mmi-table.mjs — نسخة
// واحدة يقرأها هذا الحكم وحكم النموذج. كانت هنا نسخة ثالثة فيها 0.002 و«كارثي»، فصار
// الوسم المرسوم يخالف توقّعها بعد البند 22، وأخفق check:sim:2 في CI (تشغيل 49433386516).
const MMI = MMI_TABLE.map((r) => [r.max === null ? Infinity : r.max, r.word]);
// الكلمة في الجدول مجرَّدة من التشكيل (صيغة مرجعية)، والمرسوم فيه تشكيل: «مدمر» مقابل
// «مدمّر». تُنزع من المرسوم قبل المقارنة، وإلا صار التشكيل عيبًا في الصفحة.
const norm = (s) => s.replace(/[\u064B-\u0652\u0670\u0640]/g, "");
const bandAt = (pga) => MMI.find(([max]) => Number.isFinite(pga) && pga < max);

// التوقّع، مكتوبًا هنا لا مستوردًا.
const explosivity = (silica, gas) =>
  Math.min(1, Math.max(0.05, (gas / 100) * 0.62 + ((silica - 45) / 33) * 0.5 - 0.06));
const expectVei = (silica, gas) => Math.max(0, Math.round(explosivity(silica, gas) * VEI_MAX) + VEI_SHIFT);
const expectPGA = (mw, depthKm) => {
  const r = Math.sqrt(depthKm * depthKm + 25);
  const logPGA = -1.38 + SLOPE * mw - 1.25 * Math.log10(Math.max(1, r)) - 0.002 * r;
  return Math.min(2.5, Math.pow(10, logPGA));
};

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });
for (let i = 0; i < 200; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ } await sleep(300); }

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome لقياس المحاكيات"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-sim-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* انتهى */ } });
let page = null;
for (let i = 0; i < 200 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح Chrome منفذ التصحيح"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
// أخطاء الصفحة تُلتقط وقت وقوعها لا بعد فشلها. البوّابة كانت تقول «الشرائط لم
// تُركَّب خلال 12000ms» ولا تقول لماذا: حزمة لم تُحمّل، أو استثناء أوقف التركيب،
// أو سياق WebGL لم يُنشأ. عجزُ البوّابة كان يُقرأ عيبًا في الصفحة، فتقفّى الأثر
// بتشغيلٍ آخر. الآن يُسجَّل أوّل خمسة أخطاء، ويُطبع عددها في كلّ تشغيل ناجح
// أيضًا: صفحة تُركّب وهي تسجّل أخطاءً صفحة هشّة، والأخطاء إنذارها المبكّر.
const pageErrors = [];
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); return; }
  if (msg.method === "Runtime.exceptionThrown") {
    const d = msg.params?.exceptionDetails || {};
    const txt = (d.exception && (d.exception.description || d.exception.value)) || d.text || "استثناء بلا وصف";
    if (pageErrors.length < 5) pageErrors.push("استثناء: " + String(txt).split("\n")[0].slice(0, 160));
  } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
    const txt = (msg.params.args || []).map((a) => (a.value ?? a.description ?? "")).join(" ").trim();
    if (txt && pageErrors.length < 5) pageErrors.push("console: " + txt.slice(0, 160));
  }
};
const webglState = async () => await evaluate(`(() => { try { const c = document.createElement('canvas'); const g = c.getContext('webgl2') || c.getContext('webgl'); return g ? (g.getParameter(g.VERSION) || 'webgl') : 'none'; } catch (e) { return 'error: ' + e.message; } })()`);
const errorsText = () => (pageErrors.length ? pageErrors.join(" | ") : "لا شيء مسجّل");
// أزمنة التركيب تُجمع وتُطبع في سطر واحد يُقرأ عبر التشغيلات: الرقم الواحد لا
// يقول إن كان ينجرف قبل أن يفشل، والسطر يجعل التشغيل التالي يقرأ اتجاهًا.
const readyTimes = [];
const send = (method, params = {}) => new Promise((res, rej) => {
  const mid = ++id;
  const timer = setTimeout(() => rej(new Error("CDP timeout: " + method)), 25000);
  pending.set(mid, (msg) => { clearTimeout(timer); res(msg); });
  ws.send(JSON.stringify({ id: mid, method, params }));
});
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

// ضبط شريط تمرير React: القيمة تُكتب بمُعيّن DOM الأصلي ثم يُطلق الحدثان، وإلا
// بقي state المكوّن على قيمته الأولى وقيس شيء آخر.
const setRange = (label, value) => evaluate(`(() => {
  const el = [...document.querySelectorAll('input[type="range"]')].find((e) => e.getAttribute('aria-label') === ${JSON.stringify(label)});
  if (!el) return 'no-slider';
  const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
  setter.call(el, String(${JSON.stringify(value)}));
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return 'ok';
})()`);
// القيمة المرسومة بعد وسم: الوسم عقدة نصّية وحدها، والقيمة أخوه التالي.
const readAfter = (label) => evaluate(`(() => {
  const leaf = [...document.querySelectorAll('div,span')].filter((e) => (e.textContent || '').trim() === ${JSON.stringify(label)} && ![...e.children].some((c) => (c.textContent || '').trim().length > 0))[0];
  if (!leaf || !leaf.nextElementSibling) return null;
  return (leaf.nextElementSibling.textContent || '').trim();
})()`);

// الحجم المرسوم يُقرأ بوحدته: م³ تحت 10⁶ م³ وكم³ فوقها، والدرجة 0 تُكتب «أقل من X».
// البوّابة كانت تقرأ كم³ فقط، فلا ترى حدًّا صفريًّا ولا وحدةً مختلطة.
const volM3 = (text) => {
  const t = String(text || "").replace(/\u066B/g, ".").replace(/[\u066C,]/g, "");
  const km = /كم³/.test(t);
  const vals = (t.match(/\d+(?:\.\d+)?/g) || []).map(Number).map((n) => (km ? n * 1e9 : n));
  return { vals, open: /أقل من/.test(t), mixed: km && (t.match(/م³/g) || []).length > (t.match(/كم³/g) || []).length };
};
const num = (s) => {
  if (s === null || s === undefined) return NaN;
  const t = String(s).replace(/\u066B/g, ".").replace(/[\u066C,\s]/g, "");
  const m = t.match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
};
const nums = (s) => (String(s || "").replace(/\u066B/g, ".").replace(/[\u066C,]/g, "").match(/\d+(?:\.\d+)?/g) || []).map(Number);
// ── الجهوزية قبل القياس ──────────────────────────────────────────────────
// كان الانتظار ثابتًا (4200ms): إن لم تكن الشرائط قد رُكّبت، تُقرأ "no-slider"
// وتُقاس NaN، فيُفشل التشغيلَ تأخّرُ تحميل لا عيبٌ في البناء. الشرط الآن صريح
// ومسمّى: يُنتظر حتى توجد الشرائط التي سيُقاس بها، ويُفشل الغيابُ برسالته هو.
const READY_PLANT = process.env.SIM_READY_PLANT === "1";
// حدّ التوقّف: زمن تركيب يتجاوزه ليس ارتجافًا بل ظاهرة أخرى تستحقّ تحقيقًا باسمه.
// من أين الرقم: التشغيلات الخضراء تتجمّع بين 745ms و1530ms (CI 907 و745، وهذا
// الصندوق 1530)، والمهلة 12 ث. فـ5000ms أكثر من ثلاثة أضعاف أعلى قيمة خضراء
// وبعيدة عن المهلة: ما يتجاوزها توقّفٌ حقيقي لا تذبذب. ومعه نباتٌ يخفضه إلى 1ms
// فيُشغّل السطر ويُقرأ نصّه — الحدّ الذي لا يُرى يعمل ليس حدًّا.
const READY_STALL_MS = process.env.SIM_STALL_PLANT === "1" ? 1 : 5000;
// التنبيه الذي يتكرّر بلا تصعيد يصير سطرًا في سجلّ يُقرأ مرّة ثم يُتخطّى. فقاعدة
// التصعيد مكتوبة هنا، وأرخصُ ما وجدناه: لا حالة بين التشغيلات (البوّابة تبدأ من
// صفر كلّ مرّة)، بل دليلٌ يُجمع في اللحظة نفسها، وفشلٌ عند تكرار التوقّف في
// التشغيل الواحد. الأرخص من فتح بندٍ باسم أحدهم في كلّ مرّة، والأصدق من انتظار
// أن يقرأ أحدٌ سجلًّا.
//   1) التوقّف الأوّل: يُطبع، ويُجمع معه ما يحسم المرشّح — عدد عمليات كروم
//      والعمليات والخيوط والذاكرة في تلك اللحظة — ويُكتب في ملخّص الخطوة.
//   2) توقّفٌ ثانٍ في التشغيل نفسه (المحاكيان كلاهما): يُفشل التشغيل. توقّفان
//      ليسا حدثًا واحدًا، وأحدهما قد يكون تنازعًا عابرًا.
//   3) عبر التشغيلات: SIM-READY والسطر أعلاه يجعلان التاريخ مقروءًا، فالوقوع
//      الثالث يجد دليله مجموعًا لا يحتاج جمعًا جديدًا.
let stallCount = 0;
const stallEvidence = () => {
  try {
    const n = (cmd) => execFileSync("sh", ["-c", cmd], { encoding: "utf8" }).trim();
    const chromeLive = n("ps -eo stat,comm | awk '$1 !~ /Z/ && $2 ~ /chrome/' | wc -l");
    const procs = n("ps -e --no-headers | wc -l");
    const threads = n("awk '/^Threads:/{s+=$2} END{print s}' /proc/[0-9]*/status 2>/dev/null || echo 0");
    const tmax = n("cat /proc/sys/kernel/threads-max 2>/dev/null || echo 0");
    const memAvail = n("awk '/MemAvailable/{print $2}' /proc/meminfo 2>/dev/null || echo 0");
    return `كروم حيّة ${chromeLive} · عمليات ${procs} · خيوط ${threads}/${tmax} · ذاكرة متاحة ${memAvail}kB`;
  } catch (e) { return `تعذّر جمع الدليل: ${e && e.message ? e.message : String(e)}`; }
};
const stallLine = (name, ms) => {
  if (ms <= READY_STALL_MS) return;
  stallCount++;
  const ev = stallEvidence();
  const msg = `⚠ SIM-STALL ${name}=${ms}ms يتجاوز حدّ التوقّف ${READY_STALL_MS}ms — المجموعة الخضراء 745–1530ms، فليست هذه ارتجافة: تحقيقٌ باسم مالكه، والمهلة 12000ms لم تبلغ بعد · ${ev}`;
  console.log(msg);
  if (process.env.GITHUB_ACTIONS === "true") console.log(`::warning title=SIM-STALL ${name}::${msg}`);
  if (process.env.GITHUB_STEP_SUMMARY) { try { appendFileSync(process.env.GITHUB_STEP_SUMMARY, `\n- ${msg}\n`); } catch { /* لا ملخّص */ } }
};
if (READY_PLANT) {
  // الإثبات السالب: تأخير تركيب الشرائط عشر ثوانٍ — يجب أن تفشل الجهوزية باسمها
  // الإخفاء بقاعدة !important: ستايل السطر الذي تضعه React يُستبدل مع كل رسم، فإخفاء
  // السطر يُرى في اللحظة بين الرسم والضبط التالي ولا يُفشل الانتظار.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `(()=>{const add=()=>{const s=document.createElement('style');s.textContent='input[type=range]{display:none !important}';document.head&&document.head.appendChild(s)};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',add):add()})()` });
}
const waitFor = async (what, expr, ms = 12000) => {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (await evaluate(expr)) return { ok: true, ms: Date.now() - t0 };
    await sleep(150);
  }
  return { ok: false, ms: Date.now() - t0, what };
};
const slidersReady = (labels) => `(() => { const want = ${JSON.stringify(labels)}; const els = [...document.querySelectorAll('input[type="range"]')]; return want.every((l) => els.some((e) => e.getAttribute('aria-label') === l && e.getBoundingClientRect().width > 0)); })()`;


// الشريحة: التشغيل الكامل مئة ثانية، قريبًا من سقف 120. شريحتان: كل محاكٍ
// يُقاس كاملًا، لكن على دفعتين، ولكلٍّ حكمه.
const SHARDS = ["volcano", "quake"];
const shardAt = process.argv.indexOf("--shard");
const SHARD = shardAt >= 0 ? Number(process.argv[shardAt + 1]) : 0;
if (shardAt >= 0 && !(SHARD >= 1 && SHARD <= SHARDS.length)) { console.error(`--shard takes 1..${SHARDS.length}`); process.exit(1); }
const ONLY = SHARD ? SHARDS[SHARD - 1] : "";
if (SHARD) console.log(`SHARD ${SHARD}/${SHARDS.length} — ${ONLY}`);

const askLocal = `(() => {
  const panel = document.querySelector('[data-panel="advisor"]');
  if (!panel || localStorage.getItem('geo_gemini_key')) return false;
  const input = panel.querySelector('input');
  if (!input) return false;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'حلّل حالة المحاكاة الحالية');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  return true;
})()`;
const readLocalReplies = `(() => [...document.querySelectorAll('[data-panel="advisor"] p')]
  .filter((p) => p.textContent.trim() === 'المكتبة المحلية — بدون إنترنت')
  .map((p) => p.previousElementSibling?.textContent || ''))()`;
const askLocalAdvisor = async () => {
  const opened = await evaluate(`(() => {
    if (document.querySelector('[data-panel="advisor"]')) return true;
    const trigger = [...document.querySelectorAll('button[aria-label="المستشار الجيولوجي"]')].find((b) => b.getClientRects().length);
    if (!trigger) return false;
    trigger.click(); return true;
  })()`);
  if (!opened || !(await waitFor("لوحة المستشار", `!!document.querySelector('[data-panel="advisor"] input')`, 2500)).ok) {
    throw new Error("تعذّر فتح المستشار المحلي");
  }
  const previous = (await evaluate(readLocalReplies))?.length ?? 0;
  if (!await evaluate(askLocal)) throw new Error("المدخل مفقود أو المفتاح موجود");
  await sleep(180);
  await evaluate(`(() => { const input = document.querySelector('[data-panel="advisor"] input');
    input?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); })()`);
  const received = await waitFor("الرد المحلي الجديد", `(${readLocalReplies}).length > ${previous}`, 2500);
  if (!received.ok) throw new Error("لم يصل رد محلي جديد");
  return (await evaluate(readLocalReplies))?.at(-1) ?? "";
};
// غرس داخل عقدة الرد دون تغيير اللوحة أو التوقّع، ثم إعادة النصّ قبل الانتقال.
const plantLocalReply = (before, after) => evaluate(`(() => {
  const marker = [...document.querySelectorAll('[data-panel="advisor"] p')]
    .filter((p) => p.textContent.trim() === 'المكتبة المحلية — بدون إنترنت').at(-1);
  const bubble = marker?.previousElementSibling;
  const node = bubble?.firstElementChild?.firstChild;
  const before = ${JSON.stringify(before)}, after = ${JSON.stringify(after)};
  if (node?.nodeType !== 3 || !node.nodeValue.includes(before)) return null;
  const original = node.nodeValue;
  node.nodeValue = original.replace(before, after);
  const result = bubble.textContent;
  node.nodeValue = original;
  return result;
})()`);
const closeLocalAdvisor = () => evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
let outsideBlocked = false;
const preventExternalAdvisor = async () => {
  if (outsideBlocked) return;
  await send("Network.enable");
  await send("Network.setBlockedURLs", { urls: ["*://generativelanguage.googleapis.com/*"] });
  outsideBlocked = true;
};

// ── 1) البركان ────────────────────────────────────────────────────────────
if (ONLY !== "quake") {
pageErrors.length = 0;
await send("Page.navigate", { url: BASE + "#/volcano" });
const rv = await waitFor("شرائط البركان: نسبة السيليكا SiO₂ وضغط الغازات المحتبسة", slidersReady(["نسبة السيليكا SiO₂", "ضغط الغازات المحتبسة"]));
readyTimes.push(`volcano=${rv.ms}ms`);
stallLine("volcano", rv.ms);
if (!rv.ok) fail(`volcano: الشرائط لم تُركَّب خلال ${rv.ms}ms — الشرط الذي انتهت مهلته: ${rv.what} · WebGL: ${await webglState()} · أخطاء الصفحة: ${errorsText()}`);
else if (READY_PLANT) fail(`volcano: الإثبات السالب — تأخيرُ تركيب الشرائط لم يُفشل الجهوزية`);
else pass(`volcano: الشرائط جاهزة بعد ${rv.ms}ms${pageErrors.length ? ` · مع ${pageErrors.length} خطأ في الصفحة: ${errorsText()}` : ""}`);
let veiRuns = 0;
for (const silica of [45, 50, 60, 70, 78]) {
  for (const gas of [0, 25, 50, 75, 100]) {
    const a = await setRange("نسبة السيليكا SiO₂", silica);
    const b = await setRange("ضغط الغازات المحتبسة", gas);
    if (a !== "ok" || b !== "ok") { fail(`volcano: شريط مفقود (${a}/${b}) عند ${silica}/${gas}`); continue; }
    await sleep(120);
    const veiText = await readAfter("مؤشر الانفجار VEI");
    const volText = await readAfter("حجم المقذوفات وفق VEI");
    const got = num(veiText);
    const want = expectVei(silica, gas);
    veiRuns++;
    if (got !== want) {
      fail(`volcano: عند سيليكا ${silica}% وغاز ${gas}% المؤشر المرسوم ${veiText} والتوقّع ${want} (e=${explosivity(silica, gas).toFixed(3)})`);
      continue;
    }
    const [lo, hi] = VEI_VOLUME[Math.min(8, want)];
    const v = volM3(volText);
    const near = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 2e-5, 1); // بالمتر المكعّب
    if (v.mixed) fail(`volcano: VEI ${want} نطاق الحجم بوحدتين معًا «${volText}»`);
    else if (lo === null) {
      if (!v.open || v.vals.length !== 1 || !near(v.vals[0], hi)) fail(`volcano: VEI 0 مفتوحة من الأسفل (أقل من ${hi} م³) والمرسوم «${volText}»`);
    } else if (v.vals.length !== 2 || !near(v.vals[0], lo) || !near(v.vals[1], hi)) {
      fail(`volcano: VEI ${want} نطاق الحجم المرسوم «${volText}» لا يطابق الجدول (${lo}–${hi} م³)`);
    }
  }
}
if (!failures.length) pass(`البركان: ${veiRuns} موضعًا (سيليكا × غاز) — المؤشر ونطاق الحجم يطابقان التوقّع والجدول`);

if (rv.ok) {
  await preventExternalAdvisor();
  let advisorRuns = 0;
  const plant = process.env.SIM_ADVISOR_VEI_PLANT === "1";
  for (const [silica, gas] of [[78, 100], [45, 0]]) {
    if (await setRange("نسبة السيليكا SiO₂", silica) !== "ok" || await setRange("ضغط الغازات المحتبسة", gas) !== "ok") {
      fail(`volcano: المستشار المحلي، تعذّر ضبط ${silica}/${gas}`); continue;
    }
    await sleep(120);
    const visible = num(await readAfter("مؤشر الانفجار VEI"));
    let reply;
    try { reply = await askLocalAdvisor(); }
    catch (e) { fail(`volcano: المستشار المحلي: ${e.message}`); await closeLocalAdvisor(); continue; }
    if (plant && gas === 0) {
      const planted = await plantLocalReply("VEI 0،", "VEI 7،");
      if (!planted) fail("volcano: ضابط المستشار المحلي لم يجد المؤشر في الردّ");
      else reply = planted;
    }
    const line = reply.split("\n").find((s) => s.startsWith("البركان:")) || "";
    const claimed = Number(line.match(/VEI (\d+)\b/)?.[1] ?? NaN);
    if (visible !== expectVei(silica, gas) || claimed !== visible || !line.includes(`سيليكا ${silica}%، غاز ${gas}%`)) {
      fail(`volcano: المستشار المحلي عند سيليكا ${silica}% وغاز ${gas}% قال VEI ${claimed}، واللوحة ${visible}`);
    } else advisorRuns++;
    await closeLocalAdvisor();
  }
  if (advisorRuns === 2) pass("البركان: المستشار المحلي نقل المؤشر والسيليكا والغاز في ردّين متعاقبين (دون مفتاح)");
}

}

// ── 2) الزلزال: PGA مقابل النموذج ─────────────────────────────────────────
if (ONLY !== "volcano") {
await send("Page.navigate", { url: BASE + "#/quake" });
pageErrors.length = 0;
const rq = await waitFor("شرائط الزلزال: مقياس العزم (Mw) وعمق البؤرة (كم)", slidersReady(["مقياس العزم (Mw)", "عمق البؤرة (كم)"]));
readyTimes.push(`quake=${rq.ms}ms`);
stallLine("quake", rq.ms);
if (!rq.ok) fail(`quake: الشرائط لم تُركَّب خلال ${rq.ms}ms — الشرط الذي انتهت مهلته: ${rq.what} · WebGL: ${await webglState()} · أخطاء الصفحة: ${errorsText()}`);
else if (READY_PLANT) fail(`quake: الإثبات السالب — تأخيرُ تركيب الشرائط لم يُفشل الجهوزية`);
else pass(`quake: الشرائط جاهزة بعد ${rq.ms}ms${pageErrors.length ? ` · مع ${pageErrors.length} خطأ في الصفحة: ${errorsText()}` : ""}`);
const depth = 15;
for (const mw of [5.2, 7.2, 9.5]) {
  const a = await setRange("مقياس العزم (Mw)", mw);
  const b = await setRange("عمق البؤرة (كم)", depth);
  if (a !== "ok" || b !== "ok") { fail(`quake: شريط مفقود (${a}/${b}) عند ${mw}`); continue; }
  await sleep(140);
  const pgaText = await readAfter("PGA المتوقع");
  const got = num(pgaText);
  const want = expectPGA(mw, depth);
  const tol = Math.max(0.0015, want * 0.02); // النصّ يُقرَّب إلى ثلاثة أرقام عشرية
  if (!(Math.abs(got - want) <= tol)) fail(`quake: عند Mw ${mw} الـPGA المرسوم ${pgaText} والتوقّع ${want.toFixed(4)} g`);
}

// ── 3) السقف: يُقاس بذاته، لا بنسبة ───────────────────────────────────────
// أعلى درجة لا تكشف انحدارًا خاطئًا: عندها يتشبّع النموذجان عند السقف نفسه
// فيتفقان. فالسلوك الموصوف في تعليق الشيفرة يُقاس مباشرةً: عند Mw 9.5 القيمة
// المرسومة تساوي السقف بالضبط، وعند الدرجة التي تحته أقلّ منه قطعًا.
{
  const CEIL = process.env.SIM_CEILING_PLANT === "1" ? 3.0 : 2.5;
  await setRange("مقياس العزم (Mw)", 9.5);
  await sleep(140);
  const top = num(await readAfter("PGA المتوقع"));
  await setRange("مقياس العزم (Mw)", 9.4);
  await sleep(140);
  const next = num(await readAfter("PGA المتوقع"));
  if (Math.abs(top - CEIL) > 0.0006) fail(`quake: عند Mw 9.5 الـPGA المرسوم ${top.toFixed(3)} والسقف المتوقّع ${CEIL.toFixed(3)} — إمّا السقف تغيّر أو لم يعد يُطبَّق`);
  if (!(next < 2.5)) fail(`quake: عند Mw 9.4 الـPGA المرسوم ${next.toFixed(3)} ليس أقلّ من السقف 2.500 — السقف لا يُطبَّق عند حدّه`);
  if (Math.abs(top - CEIL) <= 0.0006 && next < 2.5) pass(`الزلزال: السقف 2.500 مطبَّق عند Mw 9.5، وMw 9.4 يعطي ${next.toFixed(3)} تحته`);
}

// ── 4) حدود الشدة: على جانبي كل حدّ ───────────────────────────────────────
// أضيق ما يسمح به المنزلق: الدرجتان المتجاورتان اللتان تحيطان بالحدّ. وحين
// يعرض الموضعان الرقم نفسه بعد التقريب — وهو ما يحدث عند 0.014 و0.039 — فالفحص
// لا يُتخطّى: يُقاس ما يراه القارئ فعلًا. رقمان متطابقان على الشاشة يجب أن
// يحملا وسَمين مختلفين، وإلا فلا شيء يميّز الحالتين. هذا أقوى من قراءة القيمة
// غير المقرَّبة: يُثبت أنّ الوسم هو ما يفرّق بينهما.
let bandRuns = 0, pairRuns = 0, liveRuns = 0, boundPlantInjected = false, livePlantInjected = false;
const bandNames = new Set();
const boundPlant = process.env.SIM_MMI_BOUND_PLANT === "1";
const livePlant = process.env.SIM_MMI_LIVE_PLANT === "1";
const grid = Array.from({ length: 86 }, (_, i) => (i + 10) / 10);

for (const [threshold] of MMI.slice(0, -1)) {
  // أول حدّ لا يُبلَغ بتغيير المقدار وحده عند 15 كم؛ نحرّك العمق كما يفعل القارئ.
  const pairDepth = threshold === MMI[0][0] ? 25 : depth;
  const below = grid.filter((m) => expectPGA(m, pairDepth) < threshold).pop();
  const above = grid.find((m) => expectPGA(m, pairDepth) >= threshold);
  if (below === undefined || above === undefined) { fail(`quake: لا زوج حول ${threshold} g عند عمق ${pairDepth} كم`); continue; }
  if (await setRange("عمق البؤرة (كم)", pairDepth) !== "ok") { fail(`quake: شريط العمق مفقود عند حدّ ${threshold} g`); continue; }
  const pgaTexts = [];
  for (const mw of [below, above]) {
    if (await setRange("مقياس العزم (Mw)", mw) !== "ok") { fail(`quake: شريط المقدار مفقود عند Mw ${mw}`); continue; }
    await sleep(140);
    const [max, wantLabel] = bandAt(expectPGA(mw, pairDepth));
    const wantBound = Number.isFinite(max) ? `أقل من ${max} g` : `أعلى من ${MMI.at(-2)[0]} g`;
    const pgaText = await readAfter("PGA المتوقع");
    const label = await readAfter("الشدة المتوقعة على السطح");
    // الضابط يغيّر رقم الحدّ في العقدة المرسومة فقط؛ تُعاد قبل قراءة الموضع التالي.
    const plantHere = boundPlant && !boundPlantInjected && max === 0.092;
    const livePlantHere = livePlant && !livePlantInjected && max === 0.092;
    const observed = await evaluate(`(() => {
      const el = document.querySelector('[data-mmi-bound]');
      if (!el || !el.getClientRects().length) return { bound: null, planted: false };
      const node = el.firstChild;
      const original = node?.nodeType === 3 ? node.nodeValue : '';
      const altered = ${plantHere} ? original.replace('0.092', '0.093') : original;
      if (altered !== original) node.nodeValue = altered;
      const bound = el.innerText.trim().replace(/\\s+/g, ' ');
      if (altered !== original) node.nodeValue = original;
      const region = [...document.querySelectorAll('[role="status"][aria-live="polite"]')].find((n) => n.textContent.trim().startsWith('الشدة على مقياس ميركالي:'));
      if (!region || region.closest('[aria-hidden="true"], [inert]') || !region.getClientRects().length || getComputedStyle(region).visibility !== 'visible') {
        return { bound, planted: altered !== original, live: null, livePlanted: false };
      }
      const liveNode = region.firstChild;
      const liveOriginal = liveNode?.nodeType === 3 ? liveNode.nodeValue : '';
      const liveAltered = ${livePlantHere} ? liveOriginal.replace('أقل من 0.092 g', 'أقل من 0.093 g') : liveOriginal;
      if (liveAltered !== liveOriginal) liveNode.nodeValue = liveAltered;
      const live = region.textContent.trim().replace(/\\s+/g, ' ');
      if (liveAltered !== liveOriginal) liveNode.nodeValue = liveOriginal;
      return { bound, planted: altered !== original, live, livePlanted: liveAltered !== liveOriginal };
    })()`);
    if (observed?.planted) boundPlantInjected = true;
    if (observed?.livePlanted) livePlantInjected = true;
    bandRuns++;
    pgaTexts.push({ pgaText, label });
    const word = norm(label || "").split("—")[0].trim();
    if (word !== wantLabel) fail(`quake: عند Mw ${mw} وعمق ${pairDepth} كم، الوسم «${label}» والمتوقّع «${wantLabel}»`);
    if (observed?.bound !== wantBound) fail(`quake: عند Mw ${mw} وعمق ${pairDepth} كم، حدّ الشدة المرسوم «${observed?.bound ?? "غير مقروء"}»، والمتوقّع «${wantBound}»`);
    if (word === wantLabel && observed?.bound === wantBound) bandNames.add(wantLabel);
    // نقرأ نصّ منطقة الحالة وبنيتها، لا صوت قارئ شاشة أو توقيت نطقه.
    const visiblePgaWithUnit = pgaText?.trim().replace(/\s+/g, ' ');
    const expectedLive = `الشدة على مقياس ميركالي: ${label}، ${wantBound}، والتسارع الأرضي ${visiblePgaWithUnit}`;
    if (!/^\d+(?:\.\d+)? g$/.test(visiblePgaWithUnit || '') || observed?.live !== expectedLive) {
      fail(`quake: عند Mw ${mw} وعمق ${pairDepth} كم، منطقة الحالة «${observed?.live ?? "غير مقروءة"}»، والمتوقّع «${expectedLive}»`);
    } else liveRuns++;
  }
  if (pgaTexts.length === 2 && pgaTexts[0].pgaText && pgaTexts[0].pgaText === pgaTexts[1].pgaText) {
    pairRuns++;
    if (pgaTexts[0].label === pgaTexts[1].label) fail(`quake: حول ${threshold} g، الرقمان المقرّبان والوسمان متطابقان`);
  }
}
if (!boundPlant && bandNames.size !== MMI.length) fail(`quake: حقّق الوسم والحدّ في ${bandNames.size} نطاقات من ${MMI.length}`);
if (boundPlant && !boundPlantInjected) fail("quake: ضابط حدّ الشدّة لم يجد الرقم الذي يغيّره");
if (livePlant && !livePlantInjected) fail("quake: ضابط منطقة الحالة لم يجد الرقم الذي يغيّره");
if (!failures.some((f) => f.startsWith("quake"))) pass(`الزلزال: PGA عند 5.2/7.2/9.5 يطابق النموذج؛ في ${bandRuns} موضعًا طابق الوسم وحدّه المرسوم (${bandNames.size} نطاقات)؛ ${pairRuns} زوجًا له نفس PGA المقرّب؛ منطقة الحالة ${liveRuns}/${bandRuns}`);

// مسار المستشار المحلي بلا مفتاح ولا طلب خارجي.
if (rq.ok) {
  await preventExternalAdvisor();
  let localRuns = 0;
  const advisorPlant = process.env.SIM_ADVISOR_MMI_PLANT === "1";
  for (const [mw, d] of [[9.5, 15], [1.1, 25]]) {
    if (await setRange("عمق البؤرة (كم)", d) !== "ok" || await setRange("مقياس العزم (Mw)", mw) !== "ok") {
      fail(`quake: المستشار المحلي، تعذّر ضبط Mw ${mw} وعمق ${d} كم`); continue;
    }
    const pgaText = await readAfter("PGA المتوقع");
    const label = await readAfter("الشدة المتوقعة على السطح");
    let reply;
    try { reply = await askLocalAdvisor(); }
    catch (e) { fail(`quake: المستشار المحلي: ${e.message}`); await closeLocalAdvisor(); continue; }
    const [max, wantLabel] = bandAt(expectPGA(mw, d));
    const wantBound = Number.isFinite(max) ? `أقل من ${max} g` : `أعلى من ${MMI.at(-2)[0]} g`;
    // غرس رقم خاطئ في الرد نفسه، لا في التوقّع ولا في لوحة المحاكي.
    if (advisorPlant && mw === 9.5) {
      const planted = await plantLocalReply("أعلى من 1.24 g", "أعلى من 1.25 g");
      if (!planted) fail("quake: ضابط المستشار المحلي لم يجد حدّ الشدّة في الردّ");
      else reply = planted;
    }
    const expected = `الشدة على مقياس ميركالي: ${label} (${wantBound})`;
    if (norm(label || "").split("—")[0].trim() !== wantLabel
      || !reply.includes(expected) || !reply.includes(`التسارع الأرضي ${pgaText}`)
      || !reply.includes(`قوة ${mw} Mw`) || !reply.includes(`عمق البؤرة ${d} كم`)) {
      const seen = reply.match(/(?:أقل|أعلى) من [0-9.]+ g/)?.[0] ?? "غير مقروء";
      fail(`quake: المستشار المحلي عند Mw ${mw} وعمق ${d} كم: الحدّ المقروء «${seen}»؛ المتوقّع «${expected}» مع «${pgaText}» والحالة الحالية`);
    } else localRuns++;
    await closeLocalAdvisor();
  }
  if (localRuns === 2) pass("الزلزال: المستشار المحلي نقل الحدّ وPGA والمقدار والعمق من الوضع الحالي في موضعين (دون مفتاح)");
}
}

process.on("uncaughtException", (err) => {
for (const l of lines) console.log(l);
  for (const f of failures) console.error("  ✗ " + f);
  console.error(`\n✗ انقطع الفحص بخطأ — ${err && err.message ? err.message : err}`);
  process.exit(1);
});

// التصعيد: توقّفان في تشغيل واحد ليسا حدثًا واحدًا. النبات يخفض العتبة إلى واحد
// فيُرى المسار كاملًا ويعمل، وهو يخفض ولا يرفع.
const STALL_FAIL_AT = process.env.SIM_STALL_ESCALATE_PLANT === "1" ? 1 : 2;
if (stallCount >= STALL_FAIL_AT) fail(`توقّفات في تشغيل واحد: ${stallCount}، والحدّ ${STALL_FAIL_AT} عند توقّف يتجاوز ${READY_STALL_MS}ms — لم يعد حدثًا عابرًا: الدليل مجموع في السطر أعلاه (عمليات، خيوط، ذاكرة)، والحالة ترتفع من «تنازع غير مُثبت» إلى تحقيق`);
// سطر واحد لكلّ تشغيل، بصيغة تُقرأ آليًّا عبر التشغيلات: زمن تركيب كلّ محاكٍ،
// وعدد أخطاء الصفحة، وسياق WebGL. هذا ما يجعل «12 ثانية مرّةً واحدة» اتجاهًا أو
// حادثةً معزولة، بلا انتظار تكرارها.
console.log(`SIM-READY ${readyTimes.join(" ")} · WebGL: ${await webglState()} · أخطاء الصفحة: ${pageErrors.length}${pageErrors.length ? " — " + errorsText() : ""}`);
for (const l of lines) console.log(l);
if (failures.length) {
  console.error(`\n✗ ${failures.length} إخفاقًا في مخرجات المحاكيات:`);
  for (const f of failures.slice(0, 20)) console.error("  ✗ " + f);
  process.exit(1);
}
console.log("✓ مخرجات المحاكيات: الأرقام المرسومة تطابق توقّعًا مكتوبًا خارج الشيفرة");
process.exit(0);
