// بوابة بناء: لا عنصر يقصّ محتواه أفقيًا ولا يخرج عن الشاشة على جوال 390px.
// سُجّلت هذه البوابة بعد أن قاس تدقيق الهاتف overflowX للصفحة وحدها فأبلغ صفرًا
// بينما شريط التنقل السفلي كان أعرض من الشاشة بعنصر سابع مقطوع.
// تقيس كل عنصر: scrollWidth مقابل clientWidth عند overflow auto/scroll/hidden،
// وحدود الإطار مقابل عرض الشاشة. تفشل بأسماء العناصر لا برقم واحد.
import { spawn, execFileSync } from "node:child_process";

// منفذ عشوائي: خادم معاينة قديم عالق على المنفذ نفسه كان يخدم بناءً سابقًا
// ويُفشل البوابة على كود سليم.
const PORT_WEB = 4300 + Math.floor(Math.random() * 400);
const BASE = process.env.OVERFLOW_BASE || `http://127.0.0.1:${PORT_WEB}/`;
// يشغّل خادم المعاينة بنفسه إن لم يُمرَّر OVERFLOW_BASE، حتى يعمل داخل npm run verify.
let server = null;
if (!process.env.OVERFLOW_BASE) {
  server = spawn("npx", ["vite", "preview", "--port", String(PORT_WEB), "--strictPort"], { stdio: "ignore" });
}
const PORT = 9336;
const W = 390, H = 844;
const ROUTES = ["home", "layers", "volcano", "quake", "plates", "waves", "rock", "time", "quiz", "glossary", "history", "safety"];

const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome لقياس التجاوز"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stop = () => { try { server?.kill("SIGKILL"); } catch { /* انتهى */ } };
process.on("exit", stop);
async function waitPort() {
  for (let i = 0; i < 40; i++) {
    try { const r = await fetch(BASE); if (r.ok) return; } catch { /* لم يجهز */ }
    await sleep(300);
  }
  throw new Error(`لم يجهز ${BASE}`);
}
await waitPort();
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  "--user-data-dir=/tmp/cdp-overflow", "about:blank"], { stdio: "ignore" });

async function firstPage() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === "page");
      if (p) return p;
    } catch { /* لم يجهز */ }
    await sleep(250);
  }
  throw new Error("لم يفتح Chrome منفذ التصحيح");
}

const page = await firstPage();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
ws.onmessage = (m) => {
  const msg = JSON.parse(m.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
const send = (method, params = {}) => new Promise((res) => {
  const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params }));
});
const evaluate = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};

await send("Page.enable");
await send("Runtime.enable");
await send("Network.enable");
await send("Network.setCacheDisabled", { cacheDisabled: true });

const MEASURE = `(() => {
  const vw = window.innerWidth;
  const sel = (el) => {
    const parts = [];
    let e = el;
    while (e && e.nodeType === 1 && parts.length < 3) {
      let s = e.tagName.toLowerCase();
      const c = typeof e.className === "string" ? e.className.trim() : "";
      if (c) s += "." + c.split(/\\\\s+/).slice(0, 2).join(".");
      parts.unshift(s);
      e = e.parentElement;
    }
    return parts.join(">");
  };
  const clipped = [], offscreen = [];
  document.querySelectorAll("*").forEach((el) => {
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden") return;
    const ox = st.overflowX;
    if ((ox === "auto" || ox === "scroll" || ox === "hidden") && el.scrollWidth > el.clientWidth + 1) {
      clipped.push(sel(el) + " [قصّ " + (el.scrollWidth - el.clientWidth) + "px] " + (el.textContent || "").replace(/\\\\s+/g, " ").trim().slice(0, 30));
    }
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.left < -1 || r.right > vw + 1)) {
      offscreen.push(sel(el) + " [" + Math.round(r.left) + ".." + Math.round(r.right) + "]");
    }
  });
  return JSON.stringify({ vw, docOverflow: document.documentElement.scrollWidth - vw, clipped, offscreen });
})()`;

let failures = 0;
for (const route of ROUTES) {
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 3, mobile: true, screenWidth: W, screenHeight: H });
  await send("Page.navigate", { url: `${BASE}#/${route}` });
  await sleep(2600);
  const m = JSON.parse(await evaluate(MEASURE));
  const bad = m.docOverflow > 0 || m.clipped.length || m.offscreen.length;
  if (bad) {
    failures++;
    console.error(`✗ ${route}: مستند ${m.docOverflow}px`);
    m.clipped.slice(0, 5).forEach((c) => console.error(`   قصّ: ${c}`));
    m.offscreen.slice(0, 5).forEach((c) => console.error(`   خارج الشاشة: ${c}`));
  } else {
    console.log(`✓ ${route}: لا قصّ ولا خروج عن ${W}px`);
  }
}
ws.close();
proc.kill("SIGKILL");
stop();
if (failures) { console.error(`\n✗ ${failures} صفحة تفيض أفقيًا على ${W}px`); process.exit(1); }
console.log(`\n✓ ${ROUTES.length} صفحة سليمة على ${W}px`);
