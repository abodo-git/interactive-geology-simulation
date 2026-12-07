// يطبع النصّ المرسوم لورقة كما يُطبع: innerText من اللوحة في وسائط الطباعة،
// جملةً بعد جملة. الغرض قراءة الورقة كما يقرأها المعلم، لا قراءة قائمة كلمات.
//
// الاستعمال: node scripts/dump-sheet-text.mjs '#/plan/history' [--screen]
//
// ولماذا: كلمتان صحيحتان في موضع خطأ («خالق» بدل «فالق»، «الأمن» بدل «الآمن»)
// لا تمسكهما قائمة كلمات ولا لقطة صغيرة. الجملة تُقرأ، فتُمسك.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const hash = process.argv[2];
if (!hash || !hash.startsWith("#/")) { console.error("usage: node scripts/dump-sheet-text.mjs '#/plan/history' [--screen]"); process.exit(2); }
const SCREEN = process.argv.includes("--screen");
const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-dump-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch { /* انتهى */ } process.exit(c); };
let page = null;
for (let i = 0; i < 200 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح المتصفح"); done(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 794, height: 1123, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `${BASE}${hash}` });
await sleep(1600);
await send("Emulation.setEmulatedMedia", { media: SCREEN ? "screen" : "print" });
await sleep(500);
// اللوحة ليست دائمًا .note-panel: ورقة العمل لوحتها .worksheet، والعرض .present.
// تُقرأ أول لوحة موجودة من القائمة، ويُطبع اسمها حتى يُعرف ما قُرئ.
const PANELS = [".note-panel", ".worksheet", ".present", ".handout", "main"];
const picked = await ev(`(() => { const list = ${JSON.stringify(PANELS)}; for (const sel of list) { const el = document.querySelector(sel); if (el) return sel; } return ''; })()`);
if (!picked) { console.error(`✗ لا لوحة في ${hash}`); done(1); }
const text = await ev(`(() => { const a = document.querySelector(${JSON.stringify(PANELS)}.find((s) => document.querySelector(s))); return a ? a.innerText : ''; })()`);
const fs = await ev(`(() => { const a = document.querySelector(${JSON.stringify(PANELS)}.find((s) => document.querySelector(s))); if (!a) return []; return [...a.querySelectorAll('*')].filter((el) => el.children.length === 0 && (el.textContent || '').trim()).map((el) => parseFloat(getComputedStyle(el).fontSize)).filter((n) => Number.isFinite(n)); })()`);
if (!text) { console.error(`✗ اللوحة ${picked} فارغة في ${hash}`); done(1); }
console.log(`— ${picked} · أصغر خطّ ${Number.isFinite(Math.min(...fs)) ? Math.min(...fs) + "px" : "—"} —`);
console.log(text.replace(/\n{2,}/g, "\n").trim());
if (Array.isArray(fs) && fs.length) console.log(`\n[أصغر خطّ ${Math.min(...fs)}px · أطول سطر ${Math.max(...text.split("\n").map((l) => l.length))} حرفًا]`);
done(0);
