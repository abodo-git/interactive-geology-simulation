// أرضية حجم الخط في كل سطح مطبوع — في مكان واحد، وبقائمة واحدة.
//
// لماذا هنا: الأرضية كانت تعيش داخل كل بوّابة على حدة (الملاحظة، الأخطاء، الخطة،
// الملخص، ورقة العمل)، فسقط تحتها ما لم يتذكّره أحد: ورقة العمل 9.5px، ثم تذييل
// ورقة المراجعة 10.5px. الأرضية الموزّعة تحمي الأسطح التي تذكّرتها.
//
// القائمة أدناه هي كل سطح يُطبع في التطبيق. إضافة سطح مطبوع تعني إضافته هنا؛
// والسطح الذي لم يُضف يغيب عن القائمة على مرأى، لا يبقى بلا قياس في الخفاء.
//
// الطريقة: يُفتح كل سطح في وسائط الطباعة، ويُقاس أصغر خطّ مرسوم فيه (عناصر
// بلا أبناء ولها نصّ، عدا .no-print). الأرضية 11px.
//
// الإثبات: PRINT_FLOOR_PLANT=size يصغّر خطّ أول سطح، ويجب أن يُقرأ إخفاقًا.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { teachingNotes } from "../src/data/teaching.ts";
import { CAT } from "../src/data/copy.ts";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PAGE_W = 794, PAGE_H = 1123;
const MIN_PRINT_FS = 11;
const PLANT = process.env.PRINT_FLOOR_PLANT === "size";
const SHARD = Number(process.env.PRINT_FLOOR_SHARD || process.argv[process.argv.indexOf("--shard") + 1] || 1);
const OF = 3;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];

// كل سطح مطبوع: الاسم، الرابط، ومحدّد اللوحة التي تُطبع
const SURFACES = [];
for (const n of teachingNotes) {
  SURFACES.push({ name: `ملاحظة ${n.page}`, hash: `#/note/${n.page}`, sel: ".note-panel" });
  SURFACES.push({ name: `خطة ${n.page}`, hash: `#/plan/${n.page}`, sel: ".note-panel" });
}
SURFACES.push({ name: "فهرس الأخطاء", hash: "#/misconceptions", sel: ".note-panel" });
SURFACES.push({ name: "ملخص المحاولات", hash: "#/summary", sel: ".note-panel" });
SURFACES.push({ name: "ورقة المراجعة", hash: "#/handout", sel: ".handout" });
const MODULE_CAT = {
  layers: CAT.layers, quake: CAT.quake, volcano: CAT.volcano, plates: CAT.plates,
  rock: CAT.rock, waves: CAT.waves, time: CAT.time, history: CAT.history, safety: CAT.safety,
};
for (const p of Object.keys(MODULE_CAT)) {
  SURFACES.push({ name: `ورقة ${p}`, hash: `#/worksheet/${p}`, sel: ".worksheet" });
  SURFACES.push({ name: `مفتاح ${p}`, hash: `#/worksheet/${p}/key`, sel: ".worksheet" });
}
SURFACES.push({ name: "ورقة مختلطة", hash: "#/worksheet/mix/key?m=layers,quake&n=4", sel: ".worksheet" });

const mine = SURFACES.filter((_, i) => i % OF === SHARD - 1);

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-floor-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch { /* انتهى */ } process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح المتصفح"); done(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: PAGE_W, height: PAGE_H, deviceScaleFactor: 1, mobile: false });

let measured = 0, worst = { name: "", fs: Infinity };
for (const s of mine) {
  await send("Page.navigate", { url: `${BASE}${s.hash}` }); await sleep(2100);
  await send("Emulation.setEmulatedMedia", { media: "print" }); await sleep(350);
  if (PLANT && measured === 0) await ev(`(()=>{const st=document.createElement('style');st.textContent='${s.sel} p, ${s.sel} span, ${s.sel} li{font-size:8px !important}';document.head.appendChild(st);return 1})()`);
  const r = await ev(`(() => {
    const root = document.querySelector(${JSON.stringify(s.sel)});
    if (!root) return { mounted: false };
    const fs = [...root.querySelectorAll('*')]
      .filter((el) => el.children.length === 0 && (el.textContent || '').trim() && !el.closest('.no-print'))
      .map((el) => parseFloat(getComputedStyle(el).fontSize))
      .filter((n) => Number.isFinite(n));
    return { mounted: true, min: fs.length ? Math.min(...fs) : NaN, n: fs.length };
  })()`);
  if (!r || !r.mounted) { failures.push(`${s.name}: اللوحة ${s.sel} لم تُركَّب من ${s.hash}`); continue; }
  measured += 1;
  if (!Number.isFinite(r.min)) failures.push(`${s.name}: لم يُقرأ أي حجم خطّ (${r.n} عنصرًا بنصّ)`);
  else {
    if (r.min < worst.fs) worst = { name: s.name, fs: r.min };
    if (!(r.min >= MIN_PRINT_FS)) failures.push(`${s.name}: أصغر خطّ ${r.min}px والأرضية ${MIN_PRINT_FS}px`);
  }
}

if (failures.length) { for (const f of failures) console.error("✗ " + f); done(1); }
// السطر يُحسب من هذا التشغيل: عدد الأسطح المقيسة وأصغرها
console.log(`✓ أرضية الطباعة [${SHARD}/${OF}]: ${measured} سطحًا مقيسًا، أصغر خطّ ${worst.fs}px عند «${worst.name}»، والأرضية ${MIN_PRINT_FS}px`);
done(0);
