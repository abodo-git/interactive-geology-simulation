// يقرأ نصّ شاشة الاختبار المرسوم، سؤالًا بعد سؤال: السؤال والخيارات والتعليل
// بعد الإجابة. الغرض قراءة جمل التغذية الراجعة كما يراها الطالب، لا كما تُخزَّن.
// الاستعمال: node scripts/read-quiz-feedback.mjs [عدد] > /tmp/quiz-feedback.txt
// ليس بوابة: يطبع ولا يحكم. الغرض القراءة، والحكم في التصحيح.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const LIMIT = Number(process.argv[2] || 200);
const PORT_WEB = 5700 + Math.floor(Math.random() * 150);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9300 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* */ } });
for (let i = 0; i < 200; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* */ } await sleep(300); }
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-quiz-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* */ } });
let page = null;
for (let i = 0; i < 200 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ } if (!page) await sleep(250); }
if (!page) { console.error("no page"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res, rej) => { const mid = ++id; const t = setTimeout(() => rej(new Error("cdp " + method)), 15000); pending.set(mid, (msg) => { clearTimeout(t); res(msg); }); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 900, height: 1400, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `${BASE}#/quiz` });
await sleep(2000);

// اضغط أول خيار، اقرأ البطاقة كاملة بعد الإجابة، ثم انتقل للسؤال التالي.
const readCard = `(() => {
  const card = document.querySelector('main .anim-fade-up') || document.querySelector('main');
  return (card.innerText || '').trim();
})()`;
const clickOption = `(() => {
  const btns = [...document.querySelectorAll('main button')].filter(b => !/التالي|السؤال|إعادة|خلط/.test(b.innerText || ''));
  const opts = btns.filter(b => (b.innerText || '').trim().length > 0 && b.closest('.anim-fade-up'));
  if (!opts.length) return false;
  opts[0].click(); return true;
})()`;
const clickNext = `(() => {
  const b = [...document.querySelectorAll('main button')].find(x => /السؤال التالي|التالي/.test(x.innerText || ''));
  if (!b) return false; b.click(); return true;
})()`;

let out = [];
for (let i = 0; i < LIMIT; i++) {
  const before = await ev(readCard);
  if (!before) break;
  const ok = await ev(clickOption);
  if (!ok) break;
  await sleep(180);
  const after = await ev(readCard);
  out.push(`\n===== سؤال ${i + 1} =====\n${after}`);
  const nxt = await ev(clickNext);
  if (!nxt) break;
  await sleep(180);
}
console.log(out.join("\n"));
console.error(`قُرئ ${out.length} سؤالًا`);
process.exit(0);
