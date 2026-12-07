// بوّابة "العرض على الشاشة": كل سؤال من الثمانين والثلاثة، مع إجابته وشرحه كاملًا،
// يجب أن يتّسع في شاشة العرض بلا تمرير. لا عيّنة: السؤال الذي يفيض هو الذي سيُفتح
// أمام فصل. تُطبع أسوأ حالة (أكبر فيض) باسمها ورقمها.
//
// الشروط قبل القياس: فيض ≤ 1 بكسل (تقريب بكسل واحد مسموح)، والصفحة نفسها لا تمرّر،
// ونصّ الشرح المعروض هو شرح السؤال نفسه لا نصّ آخر، والخيارات الأربعة كلها ظاهرة.
// المسار #/present، والخطّاف window.__presentSet(i, revealed) يضبط السؤال.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { quiz } from "../src/data/content.ts";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const VIEWS = [[1280, 720], [1920, 1080]];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [], lines = [];
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-present-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch {} process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch {} if (!page) await sleep(250); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");

for (const [w, h] of VIEWS) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: BASE + "#/present" }); await sleep(2500);
  if (process.env.PRESENT_PLANT === "1") {
    // الإثبات: شرح بحجم ثلاثة أضعاف يجب أن يُقرأ فيضًا. إن قرأ صفرًا فالقياس أعمى.
    await ev(`(()=>{const st=document.createElement('style');st.textContent='.present-why p{font-size:60px !important;line-height:1.5 !important}';document.head.appendChild(st);return 1})()`);
  }
  const mounted = await ev(`!!document.querySelector('.present-body') && typeof window.__presentSet === 'function'`);
  if (!mounted) { failures.push(`${w}x${h}: العرض لم يُركَّب من المسار #/present — لا شيء يُقاس`); continue; }
  const total = await ev(`window.__presentCats && document.querySelectorAll('.present').length`);
  const count = await ev(`(()=>{const el=document.querySelector('.present');return el?1:0})()`);
  if (!count) { failures.push(`${w}x${h}: لا عنصر عرض`); continue; }
  // الحالة الأولى: مغلق الكشف لا يُظهر الشرح
  await ev(`window.__presentSet(0, false)`); await sleep(120);
  const hiddenWhy = await ev(`document.querySelectorAll('.present-why').length`);
  if (hiddenWhy !== 0) failures.push(`${w}x${h}: الشرح ظاهر قبل الكشف (${hiddenWhy})`);
  let worst = null, seen = 0;
  for (let i = 0; i < quiz.length; i++) {
    await ev(`window.__presentSet(${i}, true)`); await sleep(60);
    const r = await ev(`(()=>{
      const body=document.querySelector('.present-body');
      const t=body?body.innerText:'';
      // الفيض من المستطيلات لا من scrollHeight: جسم مرن في الوسط يقصّ الفائض من
      // أعلى نقطة بدايته فلا يظهر في scrollHeight، فيقرأ القياس صفرًا وهو يفيض.
      const kids=[...body.children];
      const br=body.getBoundingClientRect();
      const ov=kids.length? Math.max(0, Math.round(Math.max(...kids.map(k=>k.getBoundingClientRect().bottom)) - br.bottom), Math.round(br.top - Math.min(...kids.map(k=>k.getBoundingClientRect().top)))) : null;
      return { ov,
               doc: document.documentElement.scrollHeight - window.innerHeight,
               hasQ: t.includes(${JSON.stringify("__Q__")}),
               why: (document.querySelector('.present-why')?.innerText||''),
               opts: [...document.querySelectorAll('.present-body .grid > div')].length,
               letters: [...document.querySelectorAll('.present-body .grid > div')].map(d=>d.innerText.slice(0,1)).join('') };
    })()`.replace('"__Q__"', JSON.stringify(quiz[i].q)));
    if (!r || r.ov === null) { failures.push(`${w}x${h}: السؤال ${i + 1}: لا جسم عرض`); continue; }
    seen++;
    const norm = (s) => (s || "").replace(/[\u200b-\u200f\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();
    const whyOk = norm(r.why).includes(norm(quiz[i].why).slice(0, 40));
    const optsOk = r.opts === 4 && r.letters === "أبجد";
    if (!r.hasQ) failures.push(`${w}x${h}: السؤال ${i + 1}: نصّ السؤال غير معروض`);
    if (!whyOk) failures.push(`${w}x${h}: السؤال ${i + 1}: الشرح المعروض ليس شرح السؤال`);
    if (!optsOk) failures.push(`${w}x${h}: السؤال ${i + 1}: الخيارات الأربعة غير ظاهرة (${r.opts}, ${r.letters})`);
    if (r.ov > 1) failures.push(`${w}x${h}: السؤال ${i + 1} يفيض ${r.ov}px (${quiz[i].cat})`);
    if (r.doc > 1) failures.push(`${w}x${h}: الصفحة تمرّر عند السؤال ${i + 1} (${r.doc}px)`);
    if (!worst || r.ov > worst.ov) worst = { ov: r.ov, i, cat: quiz[i].cat };
  }
  lines.push(`${w}x${h}: ${seen} سؤالًا مقيسًا · أسوأ فيض ${worst ? worst.ov : "—"}px عند السؤال ${worst ? worst.i + 1 : "—"} (${worst ? worst.cat : "—"})`);

  // لوحة المفاتيح: مسافة تكشف، والسهم الأيمن ينتقل — وينتقل أيضًا بلا كشف
  await ev(`window.__presentSet(0, false)`); await sleep(120);
  const q0 = await ev(`document.querySelector('.present-q').innerText`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
  await sleep(200);
  const revealedBySpace = await ev(`document.querySelectorAll('.present-why').length`);
  if (revealedBySpace !== 1) failures.push(`${w}x${h}: مسافة لم تكشف الإجابة (${revealedBySpace})`);
  const counter0 = await ev(`document.querySelector('.present .no-print')?.innerText.replace(/\\s+/g,' ')`);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await sleep(250);
  const q1 = await ev(`document.querySelector('.present-q').innerText`);
  const whyAfterAdvance = await ev(`document.querySelectorAll('.present-why').length`);
  if (q1 === q0) failures.push(`${w}x${h}: السهم الأيمن لم ينتقل بعد الكشف`);
  if (whyAfterAdvance !== 0) failures.push(`${w}x${h}: الانتقال لم يُخفِ الكشف`);
  lines.push(`${w}x${h}: مسافة كشفت · السهم الأيمن انتقل إلى سؤال آخر: ${q1 !== q0} · العدّاد «${counter0}»`);
  // الانتقال بلا كشف: من سؤال جديد، السهم الأيمن ينتقل والكشف ما زال مغلقًا
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
  await sleep(250);
  const q2 = await ev(`document.querySelector('.present-q').innerText`);
  const why2 = await ev(`document.querySelectorAll('.present-why').length`);
  if (q2 === q1) failures.push(`${w}x${h}: السهم الأيمن لم ينتقل بلا كشف`);
  if (why2 !== 0) failures.push(`${w}x${h}: الانتقال بلا كشف أظهر الشرح`);
  lines.push(`${w}x${h}: انتقال ثانٍ بلا كشف: ${q2 !== q1} · الشرح مغلق: ${why2 === 0}`);
}

for (const l of lines) console.log("  " + l);
if (failures.length) { console.log(`✗ العرض على الشاشة: ${failures.length} ملاحظة`); failures.slice(0, 20).forEach((f) => console.log("  ✗ " + f)); done(1); }
console.log("✓ العرض على الشاشة: كل الأسئلة تتّسع مع شرحها، والكشف والانتقال مفتاحان");
done(0);
