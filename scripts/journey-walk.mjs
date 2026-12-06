// Journey walk: real clicks through the quiz and back. Thresholds are fixed before measuring:
//   tap -> changed text: <= 300 ms; result survives leaving the page and coming back.
// Output: per step the measured time and the before/after text, then a verdict per check.
import { spawn, execFileSync } from "node:child_process";
import { quiz } from "../src/data/content.ts"; // the app's own question data: the walk never keeps a copy of the answers
const RIGHT = new Map(quiz.map((q) => [q.q, q.opts[q.a]]));
if (RIGHT.size !== quiz.length) { console.error("✗ duplicate question text: the walk keys answers by it"); process.exit(1); }
const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const LIMIT_MS = 300;
const CLEAR_PLANT = process.env.WALK_CLEAR_PLANT === "1"; // proof: with the stored run cleared before Back the walk must fail
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [], lines = [];
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-walk-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { server.kill("SIGKILL"); proc.kill("SIGKILL"); } catch {} process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch {} if (!page) await sleep(250); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
const txt = `(document.querySelector('main, #root')||document.body).innerText`;
// click the element whose text/aria matches, return time (ms) until the page text differs
const tap = async (finder) => {
  const rect = await ev(`(()=>{const e=${finder};if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  if (!rect) return { ok: false };
  const before = await ev(txt);
  await ev(`window.__t0=performance.now();window.__chg=null;(function p(){ if((${txt})!==${JSON.stringify(before)}){window.__chg=performance.now();return;} requestAnimationFrame(p)})()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: rect.x, y: rect.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rect.x, y: rect.y, button: "left", clickCount: 1 });
  for (let i = 0; i < 40; i++) { await sleep(25); const c = await ev("window.__chg"); if (c) return { ok: true, ms: Math.round(c - (await ev("window.__t0"))) , before, after: await ev(txt) }; }
  return { ok: true, ms: null, before, after: await ev(txt) };
};
const sub = async () => (await ev(`(${txt}).match(/سؤال \\d+ من \\d+/)?.[0]`)) || null;
for (const [w, h, mobile] of [[360, 780, true], [1280, 800, false]]) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
  await send("Page.navigate", { url: BASE + "#/quiz" }); await sleep(2500);
  await ev("localStorage.clear();sessionStorage.clear()"); await send("Page.navigate", { url: BASE + "#/quiz" }); await send("Page.reload"); await sleep(2500);
  const tag = `${w}x${h}`;
  const s0 = await sub(); lines.push(`${tag}: start ${s0}`);
  if (!s0) { failures.push(`${tag}: quiz question header not found`); continue; }
  for (let q = 0; q < 3; q++) {
    const a = await tap(`[...document.querySelectorAll('button')].find(b=>b.parentElement.className.includes('space-y-2.5'))`);
    lines.push(`${tag}: answer ${q + 1} -> ${a.ms}ms (limit ${LIMIT_MS})`);
    if (!a.ok || a.ms === null || a.ms > LIMIT_MS) failures.push(`${tag}: answer ${q + 1} response ${a.ms}ms`);
    const n = await tap(`[...document.querySelectorAll('button')].find(b=>/السؤال التالي|عرض النتيجة/.test(b.innerText))`);
    lines.push(`${tag}: next ${q + 1} -> ${n.ms}ms`);
    if (!n.ok || n.ms === null || n.ms > LIMIT_MS) failures.push(`${tag}: next ${q + 1} response ${n.ms}ms`);
    await sleep(700);
  }
  const before = await sub();
  // leave via the question's own simulator link, then come back with browser Back
  const link = await tap(`[...document.querySelectorAll('a')].find(a=>/جرّب المحاكاة/.test(a.innerText))`);
  await sleep(1500);
  const where = await ev("location.hash");
  if (CLEAR_PLANT) await ev("sessionStorage.clear()");
  await ev("history.back()"); await sleep(2000);
  const after = await sub();
  lines.push(`${tag}: before leaving ${before} | went to ${where} | after Back ${after}`);
  if (before !== after) failures.push(`${tag}: quiz progress lost on leaving and returning (${before} -> ${after})`);
  // review state: finish a short category run, leave, come back, the result screen must still show the same score
  await ev("sessionStorage.clear()"); await send("Page.navigate", { url: BASE + "#/quiz" }); await send("Page.reload"); await sleep(2500);
  await tap(`[...document.querySelectorAll('button')].filter(b=>/طبقات\\d/.test(b.innerText.replace(/\\s/g,'')))[0]`);
  let guard = 0;
  while (!(await ev(`(${txt}).includes('النتيجة النهائية')`)) && guard++ < 20) {
    await tap(`[...document.querySelectorAll('button')].find(b=>b.parentElement.className.includes('space-y-2.5'))`);
    await tap(`[...document.querySelectorAll('button')].find(b=>/السؤال التالي|عرض النتيجة/.test(b.innerText))`);
  }
  const scoreOf = async () => (await ev(`(${txt}).match(/أجبت بشكل صحيح على \\d+ من \\d+/)?.[0]`)) || null;
  const rb = await scoreOf();
  await send("Page.navigate", { url: BASE + "#/volcano" }); await sleep(1200);
  if (CLEAR_PLANT) await ev("sessionStorage.clear()");
  await ev("history.back()"); await sleep(2000);
  const ra = await scoreOf();
  lines.push(`${tag}: review before leaving [${rb}] | after Back [${ra}]`);
  if (!rb) failures.push(`${tag}: could not reach the result screen to test review state`);
  else if (rb !== ra) failures.push(`${tag}: result screen lost on leaving and returning ([${rb}] -> [${ra}])`);
  // perfect run: every answer taken from the app's own data, then leave and come back on the 100% screen
  await ev("sessionStorage.clear()"); await send("Page.navigate", { url: BASE + "#/quiz" }); await send("Page.reload"); await sleep(2500);
  await tap(`[...document.querySelectorAll('button')].filter(b=>/طبقات\\d/.test(b.innerText.replace(/\\s/g,'')))[0]`);
  guard = 0;
  while (!(await ev(`(${txt}).includes('النتيجة النهائية')`)) && guard++ < 20) {
    const qt = await ev(`document.querySelector('h2.font-display.text-lg, h2.font-display.md\\\\:text-xl')?.innerText`);
    const right = RIGHT.get(qt);
    if (!right) { failures.push(`${tag}: perfect run: question text not found in app data (${qt})`); break; }
    await tap(`[...document.querySelectorAll('button')].find(b=>b.parentElement.className.includes('space-y-2.5') && b.getAttribute('aria-label')===${JSON.stringify(right)})`);
    await tap(`[...document.querySelectorAll('button')].find(b=>/السؤال التالي|عرض النتيجة/.test(b.innerText))`);
  }
  const pb = await scoreOf(), pctB = await ev(`(${txt}).match(/\\d+%/)?.[0]`), bestB = await ev("localStorage.getItem('geo_quiz_best')");
  await send("Page.navigate", { url: BASE + "#/glossary" }); await sleep(1200);
  if (CLEAR_PLANT) await ev("sessionStorage.clear()");
  await ev("history.back()"); await sleep(2000);
  const pa = await scoreOf(), pctA = await ev(`(${txt}).match(/\\d+%/)?.[0]`);
  lines.push(`${tag}: perfect run before [${pb} ${pctB}] best stored ${bestB} | after Back [${pa} ${pctA}]`);
  if (!/على (\d+) من \1$/.test(pb || "") || pctB !== "100%") failures.push(`${tag}: perfect run did not score 100% (${pb} ${pctB})`);
  else if (pb !== pa || pctA !== "100%") failures.push(`${tag}: perfect-score screen lost on leaving and returning ([${pb} ${pctB}] -> [${pa} ${pctA}])`);
  if (bestB !== "100") failures.push(`${tag}: best score not written after a perfect run (${bestB})`);
  // stale or foreign payload must be dropped, not restored: wrong version and garbage both start fresh
  for (const bad of [JSON.stringify({ v: 99, cat: "x", items: [], idx: 0 }), "{not json"]) {
    await ev(`sessionStorage.setItem('geo_quiz_run', ${JSON.stringify(bad)})`); await send("Page.reload"); await sleep(2000);
    const fresh = await sub();
    lines.push(`${tag}: bad payload -> ${fresh}`);
    if (fresh !== "سؤال 1 من 83") failures.push(`${tag}: unusable stored run was not dropped (${fresh})`);
  }
}
for (const l of lines) console.log("  " + l);
if (failures.length) { console.log("✗ journey: " + failures.length + " finding(s)"); failures.forEach((f) => console.log("  ✗ " + f)); done(1); }
console.log("✓ journey: no findings"); done(0);
