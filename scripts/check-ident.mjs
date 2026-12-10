// بوّابة المعرّفات اللاتينية: هل يظهر المعرّف كاملًا في سطر واحد؟
//
// العيب الذي وُلدت منه: في صفحة الصفائح كان السطر ينتهي بـ«NNR-» ويبدأ التالي
// بـ«MORVEL56 (2011)» — المعرّف انكسر عند شرطته داخل فقرة عربية. ولم تره أي
// بوّابة قائمة: ليس فيضًا (لا يخرج عن 0..360)، ولا تقاطعًا (لا يلمس شيئًا)، ولا
// خروجًا عن الحاوية. هو قطعٌ داخل كلمة عبر سطرين، ولا يُقاس بالعين بل بالمدى:
// Range على حروف المعرّف نفسه، ثم عدد المستطيلات التي يعطيها المتصفح. مستطيل
// واحد = سطر واحد. أكثر = انكسر.
//
// النطاق: كل معرّف لاتيني بشرطة يظهر في الصفحة المرسومة، لا قائمة مكتوبة بيد.
// المعرّف الجديد يُفحص يوم يُكتب، لا يوم يُشتكى منه. والشرطة هي موضع الكسر
// الشائع (U+002D فرصة كسر في كل محرّكات الأسطر)، لكن العدّ يمسك أي كسر آخر
// (break-all، overflow-wrap) لأنه يعدّ المستطيلات لا الشرطات.
//
// النبات (يُشغَّل في كل تشغيل، لا عند الطلب): يفرض `word-break: break-all` على
// فقرة الترويسة في صفحة الصفائح، فيجب أن يصير للمعرّف مستطيلان. إن بقي واحدًا
// فالنبات لم يُحدث أثره والفحص يُخفق — لأن نباتًا لا يحرّك شيئًا ليس نباتًا.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 6100 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9700 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });

const ROUTES = ["home", "layers", "volcano", "quake", "plates", "waves", "rock", "time", "quiz", "glossary", "history", "safety"];
// المعرّف الذي وُلدت منه البوّابة. وجوده بمدى واحد شرطٌ صريح: لو اختفى من
// الصفحة لصار الفحص يمرّ على صفحة فارغة ويقول «لا كسر».
const ANCHOR = { route: "plates", token: "NNR-MORVEL56" };
// المعرّفات التي قد تُقطع عند طرف السطر تُقاس عند 360 (أضيق شاشة) وعند 1120
// (عمود المحتوى على الحاسب) لأن عرض السطر يختلف والكسر يتبع عرضه.
const SIZES = [{ w: 360, h: 780, mobile: true, label: "360x780" }, { w: 1120, h: 900, mobile: false, label: "1120x900" }];

const failures = [];
const lines = [];
const fail = (m) => failures.push(m);

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-ident-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* انتهى */ } });

let page = null;
for (let i = 0; i < 240 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ }
  if (!page) await sleep(250);
}
if (!page) { console.error("✗ لم يفتح المتصفح"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); } };
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");

// يقيس كل معرّف بشرطة في الصفحة: النصّ، وعدد المستطيلات، وأعلى كل مستطيل.
const MEASURE = `(() => {
  const TOKEN = /[A-Za-z][A-Za-z0-9]*(?:[-\\u2010\\u2011\\u2013][A-Za-z0-9]+)+/g;
  const hidden = (el) => { let e = el; while (e && e !== document.body) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return true; e = e.parentElement; } return false; };
  const root = document.querySelector('main');
  if (!root) return JSON.stringify({ missing: true });
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const out = []; let n;
  while ((n = walker.nextNode())) {
    const t = n.textContent; if (!t) continue;
    const el = n.parentElement;
    if (!el || hidden(el) || el.closest('svg')) continue;
    for (const m of t.matchAll(TOKEN)) {
      const rg = document.createRange();
      rg.setStart(n, m.index); rg.setEnd(n, m.index + m[0].length);
      const rs = [...rg.getClientRects()].filter((r) => r.width > 0.5);
      const tops = [...new Set(rs.map((r) => Math.round(r.top)))];
      out.push({ t: m[0], rects: rs.length, lines: tops.length, tops, w: Math.round(rs.reduce((a, r) => Math.max(a, r.width), 0)) });
    }
  }
  return JSON.stringify({ tokens: out });
})()`;

// النبات: عنصر يُحقن في الصفحة يحمل معرّفًا في صندوق ضيّق مع word-break:break-all،
// فيجب أن يعود من القياس مستطيلين لا واحدًا. نباتٌ يزرع موضوعه بنفسه (كما يفعل
// نبات قاعدة الـ8px بزرّ على body) لا يعتمد على عيب قائم في الشجرة: لو اعتمد
// عليه لصار أخضر يوم يُصلح العيب، وهذا عكس ما يجب أن يكون.
const PLANT_TOKEN = "PLANT-IDENT";
const PLANT_INJECT = `(() => {
  const d = document.createElement('div');
  d.id = 'ident-plant';
  d.style.cssText = 'position:absolute;left:0;top:0;width:44px;font-size:14px;word-break:break-all;color:#fff;z-index:0';
  d.textContent = '${PLANT_TOKEN}';
  document.querySelector('main').append(d);
  return 1;
})()`;

const mount = async (route) => {
  for (let i = 0; i < 100; i++) {
    if (await ev(`document.querySelector('main')?.dataset.page === ${JSON.stringify(route)} && !!document.querySelector('main .anim-page')`)) return true;
    await sleep(120);
  }
  return false;
};
const settle = async () => ev(`(async () => {
  const s = async () => { await document.fonts.ready; const f = document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity && a.playState === 'running'); await Promise.all(f.map(a => a.finished.catch(() => {}))); return true; };
  return Promise.race([s(), new Promise(r => setTimeout(() => r(false), 5000))]);
})()`);
const go = async (route) => {
  await send("Page.navigate", { url: "about:blank" }); await sleep(120);
  await send("Page.navigate", { url: BASE + "?ident=" + route + "#/" + route });
  if (!(await mount(route))) return null;
  await settle();
  const raw = await ev(MEASURE);
  if (!raw) return null;
  const parsed = JSON.parse(raw);
  return parsed.missing ? null : parsed.tokens;
};

// 1) النبات أولًا: أداة القياس تُثبت أنها ترى الكسر، قبل أن تُقاس الصفحة.
await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
const plantClean = await go(ANCHOR.route);
if (!plantClean) { console.error("✗ صفحة الصفائح لم تُركَّب — لم يُقس النبات"); process.exit(1); }
await ev(PLANT_INJECT);
await sleep(150);
const plantForced = JSON.parse(await ev(MEASURE) || "{}").tokens || null;
await ev(`document.getElementById('ident-plant')?.remove()`);
if (!plantForced) { console.error("✗ القياس بعد حقن النبات لم يُرجع شيئًا"); process.exit(1); }
const planted = plantForced.find((x) => x.t === PLANT_TOKEN);
if (!planted) { console.error(`✗ «${PLANT_TOKEN}» المحقون لم يُقرأ — الفحص لا يرى ما حُقن أمامه`); process.exit(1); }
console.log(`PLANT ident: «${PLANT_TOKEN}» في صندوق 44px — ${planted.lines} سطرًا (مستطيلات ${planted.rects})`);
if (planted.lines < 2) {
  console.error(`✗ النبات لم يُحدث أثره: «${PLANT_TOKEN}» بقي على سطر واحد داخل صندوق 44px مع break-all — البوّابة لا ترى الكسر`);
  process.exit(1);
}

// 2) المسح النظيف: 12 مسارًا × مقاسين.
let totalTokens = 0;
const perRoute = [];
for (const size of SIZES) {
  await send("Emulation.setDeviceMetricsOverride", { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: size.mobile });
  let sizeTokens = 0;
  for (const route of ROUTES) {
    const tokens = await go(route);
    if (!tokens) { fail(`${size.label} ${route}: الصفحة لم تُركَّب — لم تُقس`); continue; }
    sizeTokens += tokens.length;
    totalTokens += tokens.length;
    const broken = tokens.filter((x) => x.lines > 1);
    if (route === ANCHOR.route && !tokens.some((x) => x.t === ANCHOR.token)) {
      fail(`${size.label} ${route}: «${ANCHOR.token}» غير موجود — فحص على صفحة بلا معرّفها لا يقيس شيئًا`);
    }
    for (const b of broken) fail(`${size.label} ${route}: «${b.t}» انكسر على ${b.lines} أسطر (مستطيلات ${b.rects}، أعالي ${b.tops.join("/")}) — معرّف واحد يُقرأ في سطر واحد`);
    perRoute.push(`${route}:${tokens.length}`);
  }
  lines.push(`✓ ${size.label}: ${sizeTokens} معرّفًا على ${ROUTES.length} مسارًا، لا كسر (${perRoute.splice(0).join(" · ")})`);
}
if (!totalTokens) fail("لم يُقرأ أي معرّف لاتيني في الصفحة — فحص بلا مادة لا يُعدّ ناجحًا");

if (failures.length) {
  console.error(`✗ المعرّفات: ${failures.length} إخفاق`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(lines.join("\n"));
console.log(`✓ المعرّفات اللاتينية: ${totalTokens} قراءة على ${ROUTES.length} مسارًا × ${SIZES.length} مقاسين، كل معرّف بشرطة في سطر واحد، ونباته أثبت أنه يرى الكسر`);
process.exit(0);
