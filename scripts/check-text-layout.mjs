// المدة: 118 ثانية على الجهاز المحلي، 75 ثانية في CI (قيست 2026-12-06). تتجاوز
// حدّ 120 ثانية للأمر الواحد في بيئة العمل المحلية، فشغّلها في الخلفية:
// node scripts/check-text-layout.mjs > /tmp/tl.log 2>&1 &  ثم اقرأ السجلّ.
// لا تُقطع: الفحص المقطوع لم يُنفَّذ.
// القاعدة: شغّله عبر node scripts/verify-local.mjs check:text-layout — لا
// بـnode مباشرةً. 118 ثانية مقابل سقف 120 للأمر الواحد تعني أن زيادة مسار
// واحد تحوّله إلى قتل صامت.
// حراسة صفحة الطبقات. تُقاس الأشياء من الإطار المرسوم ومن الـSVG نفسه، لا من
// الشيفرة التي رسمته.
//
// الشكل: كل الفحوص تُنفَّذ وتُجمع إخفاقاتها، ثم تُطبع مرة واحدة في النهاية.
// كان الملف يتوقّف عند أول إخفاق، فبقي نصفه — ومنه فحص المرور — كودًا ميتًا
// لم يُشاهده أحد. بوابة تُخفق عند أول سطر تقول «السطر الأول أخفق» ولا تقول
// شيئًا عن وجود بقية الملف.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 5300 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9900 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const stop = () => { try { closeTree(server); } catch { /* انتهى */ } };
process.on("exit", stop);
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });

const failures = [];
const checks = [];
const fail = (m) => failures.push(m);
const ok = (m) => { checks.push(m); console.log("✓ " + m); };
const fatal = (m) => { console.error("✗ " + m); process.exit(1); };

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) fatal("لا Chrome لقياس المشهد");
for (let i = 0; i < 200; i++) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ }
  await sleep(300);
}
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-stage-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* انتهى */ } });
let page = null;
for (let i = 0; i < 200 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ }
  if (!page) await sleep(250);
}
if (!page) fatal("لم يفتح Chrome منفذ التصحيح");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res,rej) => { const mid = ++id; const timer=setTimeout(()=>rej(new Error("CDP timeout: "+method)),15000); pending.set(mid, msg=>{ clearTimeout(timer); res(msg); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
const measure = () => {
    const FLOOR = 11;        // أدنى حجم لأي وسم مقروء
    const PROSE = 14.5;      // متن: فقرة طويلة تُقرأ لا تُمسح
    const hiddenAncestor = (el) => { let e = el; while (e && e !== document.body) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return true; e = e.parentElement; } return false; };
    const reasonFor = (el) => { let e = el; while (e && e !== document.body) { const r = e.getAttribute ? e.getAttribute('data-small-ok') : null; if (r) return r; e = e.parentElement; } return null; };
    const walker = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
    const bad = []; const allowed = new Set(); let n;
    while ((n = walker.nextNode())) {
      const t = n.textContent.trim(); if (!t) continue;
      const el = n.parentElement;
      if (hiddenAncestor(el)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const rs = [...rg.getClientRects()].filter((x) => x.width > 0);
      if (!rs.length) continue;
      const svg = el.closest('svg');
      if (svg) {
        const sr = svg.getBoundingClientRect();
        const inside = rs.some((r) => r.right > sr.left + 0.5 && r.left < sr.right - 0.5 && r.bottom > sr.top + 0.5 && r.top < sr.bottom - 0.5);
        if (!inside) continue;
      }
      const px = Math.max(...rs.map((x) => x.height));
      const para = el.closest('p');
      const isProse = para && (para.textContent || '').trim().length >= 60;
      const floor = isProse ? PROSE : FLOOR;
      if (px + 0.05 >= floor) continue;
      const why = reasonFor(el);
      if (why) allowed.add(why); else bad.push({ drawing: !!el.closest('[data-drawing-label]'), px: +px.toFixed(1), t: t.slice(0, 22), floor: floor });
    }

    const visible = (el) => el.getClientRects().length && !hiddenAncestor(el);
    const labels = [...document.querySelectorAll('[data-drawing-label]')].filter(visible);
    const geometry = [];
    for (const label of labels.filter(el => el.hasAttribute('data-node-label'))) {
      const key = label.dataset.nodeLabel;
      const shape = [...document.querySelectorAll('[data-node-shape]')].find(el => el.dataset.nodeShape === key && visible(el));
      if (!shape) { geometry.push("missing shape " + key); continue; }
      const a = label.getBoundingClientRect(), b = shape.getBoundingClientRect();
      if (a.left < b.left+6 || a.right > b.right-6 || a.top < b.top+6 || a.bottom > b.bottom-6) geometry.push("node containment " + key);
    }
    for (let i=0; i<labels.length; i++) for (let j=i+1; j<labels.length; j++) {
      const a=labels[i].getBoundingClientRect(), b=labels[j].getBoundingClientRect();
      if (Math.min(a.right,b.right)-Math.max(a.left,b.left)>0.5 && Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>0.5) geometry.push("label collision " + labels[i].textContent.trim() + " / " + labels[j].textContent.trim());
    }
    return { geometry, bad: bad, badCount: bad.length, allowed: [...allowed] };

};
// الشريحة: 118 ثانية مقابل سقف 120. شريحتان بحدّين مكتوبين، والاتحاد يُشترط
// أن يساوي القائمة كلها بلا تكرار — وإلا صار التقسيم إسقاطًا صامتًا لمسار.
const ROUTES_ALL = ["layers","volcano","quake","plates","waves","rock","time","quiz","glossary","history","safety"];
const SHARDS = [
  ["layers","volcano","quake","plates","waves","rock"],
  ["time","quiz","glossary","history","safety"],
];
{
  const flat = SHARDS.flat();
  if (new Set(flat).size !== flat.length || flat.length !== ROUTES_ALL.length || !ROUTES_ALL.every((r) => flat.includes(r))) {
    console.error("text-layout shards do not cover the route list exactly once");
    process.exit(1);
  }
}
const shardAt = process.argv.indexOf("--shard");
const SHARD = shardAt >= 0 ? Number(process.argv[shardAt + 1]) : 0;
if (shardAt >= 0 && !(SHARD >= 1 && SHARD <= SHARDS.length)) {
  console.error(`--shard takes 1..${SHARDS.length}`);
  process.exit(1);
}
const routes = process.env.ROUTES ? process.env.ROUTES.split(",") : (SHARD ? SHARDS[SHARD - 1] : ROUTES_ALL);
if (SHARD) console.error(`SHARD ${SHARD}/${SHARDS.length} — ${routes.join(",")}`);
const firstPaintScript = `(() => {
  const measure = ${measure.toString()};
  ${process.env.NEGATIVE === '1' ? `const style=document.createElement('style'); style.textContent='[data-node-label] { transform: translate(120px,120px) !important; font-size:5px !important } [data-node-label] * { font-size:5px !important }'; document.addEventListener('DOMContentLoaded',()=>document.head.append(style));` : ''}
  const tick = () => {
    if ([...document.querySelectorAll('[data-drawing-label]')].some(el => el.getClientRects().length)) window.__firstDiagramAudit = measure();
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
})()`;
await send("Page.addScriptToEvaluateOnNewDocument", {source:firstPaintScript});
let total = 0;
for (const [w,h] of JSON.parse(process.env.SIZES || "[[360,780],[360,600],[1120,900],[1120,700],[1440,900],[1440,700]]")) {
 await send("Emulation.setDeviceMetricsOverride", {width:w,height:h,deviceScaleFactor:1,mobile:w<500});
 for (const route of routes) {
  console.error("audit", w,h,route);
  await send("Page.navigate", {url:"about:blank"});
  await sleep(150);
  await send("Page.navigate", {url: BASE+"?layout-audit="+route+"#/"+route});
  let mounted = false;
  for (let i=0; i<100; i++) {
    mounted = await evaluate(`document.querySelector('main')?.dataset.page === ${JSON.stringify(route)} && !!document.querySelector('main .anim-page')`);
    if (mounted) break;
    await sleep(100);
  }
  if (!mounted) { console.log(JSON.stringify({w,h,route,error:"route did not mount"})); total++; continue; }
  const ready = await evaluate(`(async () => {
    const settle = async () => { await document.fonts.ready; const finite = document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity && a.playState === 'running'); await Promise.all(finite.map(a => a.finished.catch(() => {}))); return true; };
    return Promise.race([settle(),new Promise(r=>setTimeout(()=>r(false),5000))]);
  })()`);
  if (!ready) { console.log(JSON.stringify({w,h,route,error:"layout not ready"})); total++; continue; }
  if (route === 'layers') {
    const want = w < 1120 ? '434 23 424 480' : '0 0 1150 470';
    const got = await evaluate(`document.querySelector('section[aria-labelledby="xs-title"] svg')?.getAttribute('viewBox')`);
    if (got !== want) { console.log(JSON.stringify({w,h,route,error:'wrong layout before measurement',want,got})); total++; continue; }
  }
  const result = await evaluate(`(${measure.toString()})()`);
  if (route === 'rock' || route === 'waves') {
    const first = await evaluate('window.__firstDiagramAudit');
    if (!first) { result.geometry.push('first diagram frame was not recorded'); }
    else {
      result.geometry.push(...first.geometry.map(x => 'first paint: '+x));
      result.geometry.push(...first.bad.filter(x => x.drawing).map(x => 'first paint text '+x.t+'='+x.px));
    }
  }
  console.log(JSON.stringify({w,h,route,...result})); total+=result.badCount+result.geometry.length;
 }
}
console.log(JSON.stringify({total})); process.exit(total ? 1 : 0);
