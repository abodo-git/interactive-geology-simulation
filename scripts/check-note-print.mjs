// بوّابة طباعة ملاحظة المعلم: كل وحدة تُطبع ورقةً واحدة، والورقة هي الملاحظة وحدها.
//
// الشرط قبل القياس: في وسائط الطباعة تُخفى الصفحة تحتها والستارة والأزرار
// والروابط، وتصير اللوحة كتلة عادية بخلفية بيضاء. ثم تُقاس ورقة A4 عند 96dpi:
// ارتفاع المحتوى ≤ 1033px (A4 ناقص 12mm من كل جهة) ولا فيض عرضي.
// الإثبات: NOTE_PRINT_PLANT=1 يُطيل اللوحة فوق صفحة، ويجب أن يُقرأ إخفاقًا.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { teachingNotes } from "../src/data/teaching.ts";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PAGE_W = 794, PAGE_H = 1123, MARGIN = 45;
const USABLE = PAGE_H - MARGIN * 2;
const PLANT = process.env.NOTE_PRINT_PLANT === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [], lines = [];
// ما قِيس يُجمع كي يُقرأ في سطر النجاح: عدد الأوراق وصفحاتها وأصغر خطّ. العدد
// لا يُكتب بيد، بل من القياس، وإلا صار سطر النجاح ادّعاءً يتقادم.
let measured = 0, totalPages = 0, worstFs = Infinity;
// أرضية حجم الخط في الورقة: 11px.
const MIN_PRINT_FS = 11;
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-noteprint-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch {} process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch {} if (!page) await sleep(250); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;

const minPrintFont = async () => {
  const fs = await ev(`(() => {
    const a = document.querySelector('.note-panel');
    if (!a) return [];
    return [...a.querySelectorAll('*')]
      .filter((el) => el.children.length === 0 && (el.textContent || '').trim())
      .map((el) => parseFloat(getComputedStyle(el).fontSize))
      .filter((n) => Number.isFinite(n));
  })()`);
  return Array.isArray(fs) && fs.length ? Math.min(...fs) : NaN;
};
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: PAGE_W, height: PAGE_H, deviceScaleFactor: 1, mobile: false });
await send("Emulation.setEmulatedMedia", { media: "print" });

for (const note of teachingNotes) {
  await send("Page.navigate", { url: `${BASE}#/note/${note.page}` }); await sleep(2200);
  await send("Emulation.setEmulatedMedia", { media: "print" }); await sleep(350);
  if (PLANT) await ev(`(()=>{const st=document.createElement('style');st.textContent='.note-panel li:first-child{padding-top:1100px !important}';document.head.appendChild(st);return 1})()`);
  const r = await ev(`(() => {
    const a = document.querySelector('.note-panel');
    if (!a) return { mounted: false };
    const cs = getComputedStyle(a);
    const box = a.getBoundingClientRect();
    const main = document.querySelector('main');
    const bd = document.querySelector('.note-backdrop');
    const shown = [...a.querySelectorAll('a,button')].filter((x) => getComputedStyle(x).display !== 'none').length;
    return {
      mounted: true, pos: cs.position, bg: cs.backgroundColor, h: Math.ceil(a.scrollHeight), w: Math.ceil(box.width),
      overX: a.scrollWidth - a.clientWidth,
      mainHidden: main ? getComputedStyle(main).display === 'none' : false,
      backdropHidden: bd ? getComputedStyle(bd).display === 'none' : false,
      liveControls: shown, rows: a.querySelectorAll('li').length,
    };
  })()`);
  if (!r.mounted) { failures.push(`${note.page}: الملاحظة لم تُركَّب من #/note/${note.page}`); continue; }
  const pages = Math.ceil(r.h / USABLE);
  if (r.pos !== "static") failures.push(`${note.page}: اللوحة ما زالت ${r.pos} في الطباعة`);
  if (!/^rgb\(255, 255, 255\)$/.test(r.bg)) failures.push(`${note.page}: خلفية اللوحة ${r.bg} لا بيضاء`);
  if (!r.mainHidden) failures.push(`${note.page}: الصفحة تحت الملاحظة تُطبع معها`);
  if (!r.backdropHidden) failures.push(`${note.page}: الستارة تُطبع`);
  if (r.liveControls > 0) failures.push(`${note.page}: ${r.liveControls} زرًّا أو رابطًا يُطبع في الورقة`);
  if (r.overX > 0) failures.push(`${note.page}: فيض عرضي ${r.overX}px`);
  if (r.h > USABLE) failures.push(`${note.page}: ارتفاع ${r.h}px فوق صفحة A4 (الحدّ ${USABLE}px)`);
  const mf = await minPrintFont();
  if (!(mf >= MIN_PRINT_FS)) failures.push(`${note.page}: أصغر خطّ ${Number.isFinite(mf) ? mf + "px" : "لم يُقرأ"} والأرضية ${MIN_PRINT_FS}px`);
  lines.push(`${note.page}: ${r.rows} أخطاء · ${r.h}px من ${USABLE} · ${pages} صفحة · عرض ${r.w}px · فيض ${r.overX}px`);
  measured++; totalPages += pages;
  if (Number.isFinite(mf)) worstFs = Math.min(worstFs, mf);
}

console.log(lines.join("\n"));
if (failures.length) { for (const f of failures) console.error("✗ " + f); done(1); }
console.log(`✓ طباعة الملاحظة: ${measured} ورقة في ${totalPages} صفحة A4، أصغر خطّ ${Number.isFinite(worstFs) ? worstFs + "px" : "لم يُقرأ"} (الأرضية ${MIN_PRINT_FS}px)، والورقة هي الملاحظة وحدها`);
done(0);
