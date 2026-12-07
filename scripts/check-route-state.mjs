// بوّابة حالة الرابط: الصفحة المركّبة تتبع رابطها.
//
// لماذا: كل صفحة تقرأ معاملًا من الرابط (بؤرة، حقبة، طبقة، صفيحة، تصنيف) كانت
// تقرأه مرّة واحدة عند التركيب. فمن يفتح رابطًا ثانيًا والصفحة مفتوحة يبقى على
// الحالة الأولى: مختبر الموجات يعرض بؤرة، والرابط يقول أخرى. ورقة العمل وحدها
// أُصلحت أولاً، وهذا النمط كان في خمسة مواضع.
//
// ما تقيسه: لكل صفحة، تُقرأ الحالة المرسومة بعد تبديل الرابط داخل الصفحة نفسها،
// وتُقارن بالحالة المرسومة عند فتح الرابط الثاني من جديد. التبديل داخل الصفحة
// يجب أن ينتهي إلى الشاشة نفسها التي ينتهي إليها الفتح الجديد — لا أقل.
// والإثبات: ROUTE_STATE_PLANT=1 يوقف مستمع hashchange في الصفحة، فيبقى الرسم
// على الحالة الأولى ويجب أن يُقرأ إخفاقًا.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PLANT = process.env.ROUTE_STATE_PLANT === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [], lines = [];

const MARK = {
  unit: `(document.querySelector('[data-selected-unit]')?.innerText || '').trim()`,
  layer: `(document.querySelector('[data-selected-layer]')?.innerText || '').trim()`,
  plate: `(document.querySelector('[data-selected-plate]')?.innerText || '').trim()`,
  times: `document.body.innerText.split(String.fromCharCode(10)).filter((l) => l.indexOf('P: ') === 0).join(' | ')`,
  slide: `(document.querySelector('.present-q')?.innerText || '').trim()`,
};

const CASES = [
  { name: "الموجات ?epi=", a: "#/waves?epi=red-sea", b: "#/waves?epi=cyprus", mark: "times" },
  { name: "الزمن ?era=", a: "#/time?era=hadean", b: "#/time?era=archean", mark: "unit" },
  { name: "الطبقات ?layer=", a: "#/layers?layer=crust", b: "#/layers?layer=upper-mantle", mark: "layer" },
  { name: "الصفائح ?p=", a: "#/plates?p=pacific", b: "#/plates?p=africa", mark: "plate" },
  { name: "العرض ?c=", a: "#/present?c=زلازل", b: "#/present?c=براكين", mark: "slide" },
];

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-route-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch { /* انتهى */ } process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح المتصفح"); done(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => {
  const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) console.error("✗ خطأ في الصفحة: " + (r.result.exceptionDetails.exception?.description || "").split(String.fromCharCode(10))[0]);
  return r.result?.result?.value;
};
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

const open = async (hash) => { await send("Page.navigate", { url: `${BASE}${hash}` }); await sleep(2200); };
// الصفحات التي تبني كرة WebGL تُركّب الاختيار بعد إنشاء المُصيّر: الانتظار حتى يُرسم
// بدل انتظار مدّة ثابتة، فالمدّة الثابتة تقرأ فراغًا في صفحة لم تنتهِ بعد.
const waitFor = async (expr, ms = 6000) => {
  const until = Date.now() + ms;
  for (;;) {
    const v = await ev(expr);
    if (v || Date.now() > until) return v;
    await sleep(300);
  }
};

const ONLY = process.env.ROUTE_ONLY || "";
for (const c of CASES.filter((x) => !ONLY || x.name.includes(ONLY))) {
  await open(c.a);
  const before = await waitFor(MARK[c.mark]);
  // التبديل داخل الصفحة نفسها: لا إعادة تحميل، بل hashchange كما يقع عند لصق رابط
  if (PLANT) await ev(`(() => { const stop = (e) => e.stopImmediatePropagation(); window.addEventListener('hashchange', stop, true); return 1; })()`);
  await ev(`(() => { window.location.hash = ${JSON.stringify(c.b.replace(/^#/, ""))}; return 1; })()`);
  await sleep(1200);
  const afterSwitch = await waitFor(MARK[c.mark]);
  const urlAfter = await ev(`window.location.hash`);
  await open(c.b);
  const fresh = await waitFor(MARK[c.mark]);

  if (!before) {
    const diag = await ev(`JSON.stringify({ canvas: !!document.querySelector('canvas'), h3: [...document.querySelectorAll('h3')].map((h) => h.outerHTML.slice(0, 160)) })`);
    console.error(`… تشخيص ${c.name}: ${diag}`);
    failures.push(`${c.name}: الحالة الأولى لم تُرسم من ${c.a}`);
  }
  if (!fresh) failures.push(`${c.name}: الحالة الثانية لم تُرسم من ${c.b}`);
  if (before && fresh && before === fresh) failures.push(`${c.name}: الحالتان متطابقتان — الحالة لا تفرّق بين الرابطين، فالقياس لا يقيس شيئًا`);
  if (afterSwitch !== fresh) failures.push(`${c.name}: بعد تبديل الرابط داخل الصفحة بقيت «${String(afterSwitch).slice(0, 60)}» والفتح الجديد يعطي «${String(fresh).slice(0, 60)}»`);
  const sameUrl = decodeURIComponent(String(urlAfter)) === decodeURIComponent(c.b);
  if (!sameUrl) failures.push(`${c.name}: الرابط بعد التبديل «${urlAfter}» لا «${c.b}»`);
  lines.push(`${c.name}: «${String(fresh).slice(0, 40)}» — التبديل داخل الصفحة يطابق الفتح الجديد`);
}

console.log(lines.join("\n"));
if (failures.length) { for (const f of failures) console.error("✗ " + f); done(1); }
// العدد من البيانات لا من ثابت: تشغيل صفحة واحدة لا يقول «خمس»
console.log(`✓ حالة الرابط: ${lines.length} صفحات مقيسة، وكل واحدة تتبع رابطها بعد التركيب`);
done(0);
