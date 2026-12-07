// بوّابة ورقة المراجعة: كل تصنيف من الموسوعة يُطبع كاملًا على A4.
//
// الشرط قبل القياس: لكل تصنيف، كل مصطلح فيه يظهر مرة واحدة بمصطلحه وتعريفه ومثاله،
// وكل بطاقة تتّسع في صفحة A4 واحدة (لا مصطلح ينشقّ بين صفحتين)، والورقة لا تفيض
// عرضًا. تُقاس في وسائط الطباعة نفسها (setEmulatedMedia=print) عند 794x1123، وهو
// A4 عند 96dpi.
// الإثبات: HANDOUT_PLANT=1 يُطيل البطاقة الأولى فوق صفحة كاملة، ويجب أن يُقرأ إخفاقًا.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { glossary } from "../src/data/content.ts";
import { ALL } from "../src/data/copy.ts";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const MIN_PRINT_FS = 11;
const PAGE_W = 794, PAGE_H = 1123, MARGIN = 45; // 12mm عند 96dpi
const USABLE = PAGE_H - MARGIN * 2;
const PLANT = process.env.HANDOUT_PLANT === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [], lines = [];
const norm = (s) => (s || "").replace(/[\u200b-\u200f\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-handout-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch {} process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch {} if (!page) await sleep(250); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: PAGE_W, height: PAGE_H, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: BASE + "#/handout" }); await sleep(2500);
await send("Emulation.setEmulatedMedia", { media: "print" }); await sleep(400);

const mounted = await ev(`!!document.querySelector('.handout') && typeof window.__handoutSet === 'function'`);
if (!mounted) { console.log("✗ ورقة المراجعة لم تُركَّب من #/handout"); done(1); }
if (PLANT) await ev(`(()=>{const st=document.createElement('style');st.textContent='.handout-item:first-child{padding-top:1100px !important}';document.head.appendChild(st);return 1})()`);
// إثبات أرضية الخط: نصّ تحت الأرضية يجب أن يُقرأ إخفاقًا
if (process.env.HANDOUT_PLANT === "size") await ev(`(()=>{const st=document.createElement('style');st.textContent='.handout-item p{font-size:8px !important}';document.head.appendChild(st);return 1})()`);

const cats = await ev(`window.__handoutCats()`);
for (const cat of cats) {
  await ev(`window.__handoutSet(${JSON.stringify(cat)})`); await sleep(350);
  const want = cat === ALL ? glossary : glossary.filter((g) => g.cat === cat);
  const r = await ev(`(()=>{
    const items=[...document.querySelectorAll('.handout-item')];
    const usable=${USABLE};
    return { n: items.length,
      text: items.map(el=>el.innerText),
      tall: items.map(el=>Math.round(el.getBoundingClientRect().height)),
      avoid: items.every(el=>getComputedStyle(el).breakInside==='avoid'),
      overX: document.documentElement.scrollWidth - window.innerWidth,
      sheetH: Math.round((document.querySelector('.handout .mx-auto')||document.body).scrollHeight),
      boxH: Math.round(document.querySelector('.handout').getBoundingClientRect().height),
      pos: getComputedStyle(document.querySelector('.handout')).position,
      // أرضية حجم الخط: ورقة تُقرأ على ورق، ونصّ تحت 11px فيها عيب لا تفصيل
      minFs: (()=>{const root=document.querySelector('.handout');
        const els=[...root.querySelectorAll('*')].filter((el)=>el.children.length===0&&(el.textContent||'').trim()&&!el.closest('.no-print'));
        const fs=els.map((el)=>parseFloat(getComputedStyle(el).fontSize)).filter((n)=>Number.isFinite(n));
        return fs.length?Math.min(...fs):NaN;})(),
      pageH: usable };
  })()`);
  const joined = norm(r.text.join(" \u0001 "));
  let missing = 0;
  for (const g of want) {
    if (!joined.includes(norm(g.t)) || !joined.includes(norm(g.d).slice(0, 40)) || !joined.includes(norm(g.ex).slice(0, 30))) missing++;
  }
  const tooTall = r.tall.filter((h) => h > r.pageH).length;
  const pages = Math.ceil(r.sheetH / r.pageH);
  lines.push(`${cat}: ${r.n}/${want.length} مصطلحًا · ${pages} صفحة · أطول بطاقة ${Math.max(...r.tall)}px (الحدّ ${r.pageH}) · فيض عرضي ${r.overX}px · أصغر خطّ ${Number.isFinite(r.minFs) ? r.minFs + "px" : "—"} · الغلاف ${r.pos} بارتفاع ${r.boxH} مقابل المحتوى ${r.sheetH}`);
  if (r.pos !== "static") failures.push(`${cat}: غلاف الورقة ${r.pos} في وسائل الطباعة — الصفحات بعد الأولى لا تُطبع`);
  if (r.boxH + 2 < r.sheetH) failures.push(`${cat}: الغلاف ${r.boxH}px والمحتوى ${r.sheetH}px — المحتوى يُقصّ`);
  if (r.n !== want.length) failures.push(`${cat}: رسم ${r.n} مصطلحًا والمتوقّع ${want.length}`);
  if (missing) failures.push(`${cat}: ${missing} مصطلحًا ناقص النصّ (مصطلح/تعريف/مثال)`);
  if (!r.avoid) failures.push(`${cat}: بطاقة بلا break-inside:avoid — مصطلح قد ينشقّ بين صفحتين`);
  if (tooTall) failures.push(`${cat}: ${tooTall} بطاقة أطول من صفحة A4 (${Math.max(...r.tall)}px)`);
  if (!(r.minFs >= MIN_PRINT_FS)) failures.push(`${cat}: أصغر خطّ ${Number.isFinite(r.minFs) ? r.minFs + "px" : "لم يُقرأ"} والأرضية ${MIN_PRINT_FS}px`);
  if (r.overX > 1) failures.push(`${cat}: الورقة تفيض عرضًا ${r.overX}px`);
}
for (const l of lines) console.log("  " + l);
if (failures.length) { console.log(`✗ ورقة المراجعة: ${failures.length} ملاحظة`); failures.slice(0, 12).forEach((f) => console.log("  ✗ " + f)); done(1); }
console.log(`✓ ورقة المراجعة: ${cats.length} تصنيفًا، كل مصطلح مرة واحدة، ولا بطاقة تتجاوز صفحة A4`);
done(0);
