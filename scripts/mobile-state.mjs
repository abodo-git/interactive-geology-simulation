// إكمال تدقيق الهاتف: هل تبقى حالة المحاكاة بعد الدوران والعودة، وهل يُقصّ شيء في شريط التنقل.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const BASE = process.argv[2] || "http://127.0.0.1:4178/";
const PORT = 9335;
const LABS = ["layers", "waves", "quake", "volcano", "plates", "time"];
const W = 390, H = 844;

const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  "--user-data-dir=/tmp/cdp-state", "about:blank"], { stdio: "ignore" });

async function firstPage() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === "page");
      if (p) return p;
    } catch { /* لم يجهز */ }
    await sleep(250);
  }
  throw new Error("no debugger");
}
const page = await firstPage();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send("Page.enable"); await send("Runtime.enable");
const setViewport = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 3, mobile: true, screenWidth: w, screenHeight: h });

// بصمة الحالة: نص اللوحة + أبعاد القماش
const SNAP = `(() => {
  const c = document.querySelector("canvas");
  const panel = document.querySelector('[class*="absolute"][class*="top-3"]') || document.body;
  return JSON.stringify({
    text: panel.innerText.replace(/\\s+/g, " ").trim().slice(0, 400),
    cw: c ? c.width : null, ch: c ? c.height : null,
  });
})()`;

// شريط التنقل: هل يخرج أي عنصر عن الحافة أو يُقصّ نصه
const NAV = `(() => {
  const nav = document.querySelector("nav");
  if (!nav) return JSON.stringify(null);
  const items = [...nav.querySelectorAll("a,button")].map((el) => {
    const r = el.getBoundingClientRect();
    return { label: (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 18), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) };
  });
  return JSON.stringify({ vw: window.innerWidth, navScrollW: nav.scrollWidth, navClientW: nav.clientWidth, items });
})()`;

const out = [];
for (const lab of LABS) {
  await setViewport(W, H);
  await send("Page.navigate", { url: `${BASE}#/${lab}` });
  await sleep(3200);
  const before = JSON.parse(await evaluate(SNAP));
  const nav = JSON.parse(await evaluate(NAV));
  await setViewport(H, W); await sleep(1000);
  const land = JSON.parse(await evaluate(SNAP));
  await setViewport(W, H); await sleep(1000);
  const after = JSON.parse(await evaluate(SNAP));
  out.push({
    lab,
    stateSurvives: before.text === after.text,
    textChangedInLandscape: before.text !== land.text,
    canvasResized: before.cw !== land.cw || before.ch !== land.ch,
    canvas: `${before.cw}x${before.ch} → ${land.cw}x${land.ch}`,
    navClipped: nav ? nav.items.filter((i) => i.left < 0 || i.right > nav.vw + 1).map((i) => `${i.label}[${i.left}..${i.right}]`) : null,
    navScroll: nav ? nav.navScrollW - nav.navClientW : null,
  });
  console.log(lab, out.at(-1).stateSurvives, out.at(-1).canvas, JSON.stringify(out.at(-1).navClipped));
}
console.log(JSON.stringify(out, null, 1));
ws.close(); closeTree(proc);
