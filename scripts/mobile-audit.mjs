// تدقيق الهاتف للمعامل الستة على مقاس 390×844: تجاوز أفقي، أصغر هدف لمس،
// سحب القماش مقابل تمرير الصفحة، الدوران والعودة، ولقطة لكل معمل.
// كل الأرقام مقيسة من الصفحة نفسها عبر CDP، لا مقدّرة بالنظر.
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const BASE = process.argv[2] || "http://127.0.0.1:4178/";
const OUT = process.argv[3] || "/downloads";
const PORT = 9334;
const LABS = ["layers", "waves", "quake", "volcano", "plates", "time"];
const W = 390, H = 844;

const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  "--user-data-dir=/tmp/cdp-mobile", "about:blank"], { stdio: "ignore" });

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

const setViewport = (w, h) => send("Emulation.setDeviceMetricsOverride", {
  width: w, height: h, deviceScaleFactor: 3, mobile: true, screenWidth: w, screenHeight: h,
});

// يُقاس داخل الصفحة: التجاوز الأفقي، أصغر هدف لمس، وعناصر تتجاوز العرض
const MEASURE = `(() => {
  const vw = window.innerWidth;
  const docW = document.documentElement.scrollWidth;
  const over = [];
  document.querySelectorAll("*").forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > vw + 1 && r.right > vw + 1) {
      over.push({ tag: el.tagName.toLowerCase(), cls: (el.className || "").toString().slice(0, 40), w: Math.round(r.width) });
    }
  });
  const sel = "button, a, input, select, textarea, [role=button], [role=slider], .btn";
  const targets = [];
  document.querySelectorAll(sel).forEach((el) => {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    if (r.width === 0 || r.height === 0 || st.visibility === "hidden" || st.display === "none") return;
    targets.push({
      tag: el.tagName.toLowerCase(),
      label: (el.getAttribute("aria-label") || el.textContent || el.type || "").trim().slice(0, 28),
      w: Math.round(r.width), h: Math.round(r.height),
      min: Math.round(Math.min(r.width, r.height)),
    });
  });
  targets.sort((a, b) => a.min - b.min);
  return JSON.stringify({
    vw, docW, overflowX: docW - vw,
    overCount: over.length, over: over.slice(0, 4),
    targetCount: targets.length,
    smallest: targets.slice(0, 3),
    under44: targets.filter((t) => t.min < 44).length,
  });
})()`;

const results = [];
for (const lab of LABS) {
  await setViewport(W, H);
  await send("Page.navigate", { url: `${BASE}#/${lab}` });
  await sleep(3200);

  const m = JSON.parse(await evaluate(MEASURE));

  // لقطة رأسية
  const shot = await send("Page.captureScreenshot", { format: "png" });
  if (shot.result?.data) writeFileSync(`${OUT}/m-${lab}.png`, Buffer.from(shot.result.data, "base64"));

  // سحب على القماش: يجب ألا يتحرك الصفحة تحته
  const canvasBox = JSON.parse(await evaluate(`(() => { const c = document.querySelector("canvas"); if (!c) return JSON.stringify(null); const r = c.getBoundingClientRect(); return JSON.stringify({x: Math.round(r.x + r.width/2), y: Math.round(r.y + r.height/2)}); })()`));
  let dragScroll = null;
  if (canvasBox) {
    const before = await evaluate("window.scrollY");
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: canvasBox.x, y: canvasBox.y }] });
    for (let i = 1; i <= 6; i++) {
      await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: canvasBox.x, y: canvasBox.y - i * 18 }] });
      await sleep(40);
    }
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(400);
    const after = await evaluate("window.scrollY");
    dragScroll = after - before;
  }

  // الدوران والعودة: هل يتغيّر شيء أو يفيض؟
  await setViewport(H, W);
  await sleep(900);
  const land = JSON.parse(await evaluate(MEASURE));
  const shotLand = await send("Page.captureScreenshot", { format: "png" });
  if (shotLand.result?.data) writeFileSync(`${OUT}/m-${lab}-land.png`, Buffer.from(shotLand.result.data, "base64"));
  await setViewport(W, H);
  await sleep(900);
  const back = JSON.parse(await evaluate(MEASURE));

  writeFileSync(`${OUT}/mob-line-${lab}.json`, JSON.stringify({ lab, overflowX: m.overflowX, overCount: m.overCount, over: m.over, smallest: m.smallest[0] || null, under44: m.under44, targetCount: m.targetCount, dragScroll, landOverflowX: land.overflowX, backOverflowX: back.overflowX }));
  console.log(lab, m.overflowX, m.under44, dragScroll, land.overflowX, back.overflowX);
  results.push({
    lab,
    overflowX: m.overflowX, overCount: m.overCount, over: m.over,
    smallest: m.smallest[0] || null, under44: m.under44, targetCount: m.targetCount,
    dragScroll,
    landOverflowX: land.overflowX,
    backOverflowX: back.overflowX,
    backSmallest: back.smallest[0]?.min ?? null,
  });
}

console.log(JSON.stringify(results, null, 1));
ws.close();
proc.kill("SIGKILL");
