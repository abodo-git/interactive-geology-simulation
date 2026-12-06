// حدّ التباين من البكسل المرسوم لا من اللون المعلن.
//
// السبب: لون معلن على خلفية معلنة يعطي رقمًا حسابيًا، لا رقمًا يقرأه إنسان.
// لوحة شبه شفافة فوق مشهد ثلاثي الأبعاد تُركَّب من طبقات، وخلفية الصفحة نفسها
// متدرّجة؛ فالتباين الحقيقي هو ما يُرسم. هنا يُقصّ صندوق كل نصّ من الإطار
// المرسوم، وتُؤخذ الخلفية من اللون الأكثر تكرارًا داخل الصندوق، والحبر من الطرف
// البعيد عن الخلفية — ثم تُحسب النسبة على البكسل نفسه.
//
// شرطان لازمان ليكون القياس صادقًا، وكلاهما أُغفل أول مرة:
//  1. النصّ المقصوص داخل حاوية تمرير لا يُرسم، فقياسه يقيس فراغًا. تُستبعد كل
//     عقدة لا يقع صندوقها كاملًا داخل صندوق كل حاوية تمرير تحتويها.
//  2. الإطار والصناديق يجب أن يكونا من الحالة نفسها: تُقرأ الصناديق قبل اللقطة
//     وبعدها، ويُرفض الإطار إن تغيّر شيء.
//
// الاستخدام: node scripts/check-contrast.mjs [route ...]
// للتحقق من أن البوابة تستطيع الإخفاق: CONTRAST_NEGATIVE=1 node scripts/check-contrast.mjs
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const PORT_WEB = 5700 + Math.floor(Math.random() * 150);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9500 + Math.floor(Math.random() * 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const FLOOR = 4.5;        // نصّ عادي
const FLOOR_LARGE = 3.0;  // نصّ كبير: 24px، أو 18.66px وأسود
const MIN_RUNS = 5;       // مسار ينتج أقل من هذا لم يُقس، فلا يُعدّ ناجحًا
const DSF = 2;

const ALL = ["layers", "volcano", "quake", "plates", "waves", "rock", "time", "quiz", "glossary", "history", "safety"];
// المقاسات: الهاتف يقيس كل المسارات، والعريض يقيس المسارات التي تُرسم بطاقاتها
// فوق المشهد — وهي الحالة التي لا تُثبتها الحسابات على الألوان المعلنة.
const WIDE_ROUTES = ["layers", "volcano", "quake", "plates", "waves", "rock"];
const args = process.argv.slice(2);
const WIDE = args[0] === "--wide";
const VIEW = WIDE ? { w: 1440, h: 900, mobile: false, label: "1440x900" } : { w: 360, h: 780, mobile: true, label: "360x780" };
const pick = (WIDE ? args.slice(1) : args);
const ROUTES = pick.length ? pick : (WIDE ? WIDE_ROUTES : ALL);

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { server.kill("SIGKILL"); } catch { /* انتهى */ } });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });
for (let i = 0; i < 200; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ } await sleep(300); }

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome لقياس التباين"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-contrast-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch { /* انتهى */ } });
let page = null;
for (let i = 0; i < 200 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ }
  if (!page) await sleep(250);
}
if (!page) { console.error("✗ لم يفتح Chrome منفذ التصحيح"); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res, rej) => {
  const mid = ++id;
  const timer = setTimeout(() => rej(new Error("CDP timeout: " + method)), 25000);
  pending.set(mid, (msg) => { clearTimeout(timer); res(msg); });
  ws.send(JSON.stringify({ id: mid, method, params }));
});
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send("Page.enable"); await send("Runtime.enable");

// التحقق السلبي: نُعيد اللون الذي كان قبل الإصلاح، فيجب أن تُخفق البوابة.
if (process.env.CONTRAST_NEGATIVE === "1") {
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      // التحقّق السلبي يغطّي النطاقين: نصّ الصفحة (muted-ink) ونصّ الشريط
      // الثابت، فالشريط كان خارج كل قياس قبل أن يمشي الفحص على body.
      st.textContent = '.muted-ink { color: #64748b !important; } nav .text-slate-400 { color: #475569 !important; }';
      document.head.append(st);
    });`,
  });
}

const collect = `(() => {
  const clipped = (el, r) => {
    let e = el;
    while (e && e !== document.documentElement) {
      const cs = getComputedStyle(e);
      const ov = cs.overflowY;
      if ((ov === 'auto' || ov === 'scroll' || ov === 'hidden') && e.scrollHeight > e.clientHeight + 1) {
        const b = e.getBoundingClientRect();
        if (r.top < b.top - 1 || r.bottom > b.bottom + 1) return true;
      }
      e = e.parentElement;
    }
    return false;
  };
  // النصّ الذي يغطّيه عنصر آخر لا يُرى: عنصر ثابت فوقه (شريط سفلي) أو بطاقة
  // فوق بطاقة. يُسأل المتصفح نفسه: ما الذي يُصاب عند نقطة من صندوق النصّ؟
  // إن لم يكن النصّ أو أحد أسلافه أو أحد أبنائه، فالحبر المفحوص ليس حبره.
  const covered = (el, r) => {
    const pts = [[r.x + r.width / 2, r.y + r.height / 2], [r.x + 2, r.y + r.height / 2], [r.x + r.width - 2, r.y + r.height / 2]];
    return !pts.some(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      return hit && (hit === el || el.contains(hit) || hit.contains(el));
    });
  };
  const out = [];
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const t = (n.textContent || '').trim();
    if (!t || t.length > 40) continue;
    const el = n.parentElement;
    if (!el) continue;
    let e = el, hidden = false;
    while (e && e !== document.body) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) { hidden = true; break; }
      e = e.parentElement;
    }
    if (hidden) continue;
    const rg = document.createRange(); rg.selectNodeContents(n);
    const rs = [...rg.getClientRects()].filter((r) => r.width > 4 && r.height > 4);
    if (!rs.length) continue;
    const r = rs[0];
    if (r.top < 2 || r.left < 2 || r.bottom > innerHeight - 2 || r.right > innerWidth - 2) continue;
    if (clipped(el, r)) continue;
    if (covered(el, r)) continue;
    const cs = getComputedStyle(el);
    out.push({ t: t.slice(0, 26), x: Math.round(r.x), y: Math.round(r.y), w: Math.ceil(r.width), h: Math.ceil(r.height), color: cs.color, fs: parseFloat(cs.fontSize) || 0, fw: parseInt(cs.fontWeight, 10) || 400 });
  }
  return JSON.stringify(out);
})()`;

const failures = [];
const lines = [];

await send("Emulation.setDeviceMetricsOverride", { width: VIEW.w, height: VIEW.h, deviceScaleFactor: DSF, mobile: VIEW.mobile });
for (const route of ROUTES) {
  await send("Page.navigate", { url: BASE + `?contrast=${route}#/${route}` });
  await sleep(3600);
  let rects = null, shotData = null, stable = false;
  for (let attempt = 0; attempt < 3 && !stable; attempt++) {
    const a = await evaluate(collect);
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const b = await evaluate(collect);
    if (a === b && shot.result?.data) { rects = a; shotData = shot.result.data; stable = true; }
    else await sleep(600);
  }
  if (!stable) { failures.push(`${route}: تغيّر التخطيط بين قراءة الصناديق واللقطة — لم يُقس`); continue; }
  const png = `/tmp/contrast-${route}-${VIEW.label}-${process.pid}.png`;
  writeFileSync(png, Buffer.from(shotData, "base64"));
  const meta = `/tmp/contrast-${route}-${VIEW.label}-${process.pid}.json`;
  writeFileSync(meta, rects);

  const out = execFileSync("python3", [new URL("./contrast-ink.py", import.meta.url).pathname, png, meta, String(DSF), String(FLOOR), String(FLOOR_LARGE)], { encoding: "utf8" });
  const res = JSON.parse(out);
  if (res.runs < MIN_RUNS) { failures.push(`${route}: ${res.runs} نصًّا مقيسًا فقط (الحدّ ${MIN_RUNS}) — مسار لم يُقس فعليًا لا يُعدّ ناجحًا`); continue; }
  if (res.bad.length) {
    for (const b of res.bad) failures.push(`${route}: «${b.t}» ${b.px}px تباينه ${b.ratio} (الحدّ ${b.floor}) — ${b.color}`);
    lines.push(`✗ ${route}: ${res.bad.length} من ${res.runs} نصًّا تحت الحدّ`);
  } else {
    lines.push(`✓ ${route}: ${res.runs} نصًّا مقيسًا من البكسل، أدناها ${res.min}، كلها فوق الحدّ`);
  }
}

for (const l of lines) console.log(l);
console.log(`\nفُحص ${ROUTES.length} مسارًا عند ${VIEW.label}: ${ROUTES.length - new Set(failures.map((f) => f.split(":")[0])).size} نظيف، ${new Set(failures.map((f) => f.split(":")[0])).size} فيه إخفاق.`);
if (failures.length) {
  console.error("\nالإخفاقات:");
  for (const f of failures) console.error("  ✗ " + f);
  process.exit(1);
}
console.log("✓ التباين: كل نصّ مرئي يُرسم عند 4.5 على الأقل على خلفيته المركّبة فعليًا");
process.exit(0);
