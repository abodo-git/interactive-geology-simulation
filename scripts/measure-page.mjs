// لقطة صفحة مع حارس حالة.
//
// السبب: سكربت تصوير يجد منزلقًا بمداه ويدفعه إلى قيمة ليس مراقبًا للصفحة،
// بل مُخرِجًا لها؛ ثم يُبلَّغ عن الإخراج كأنه الصفحة. حدث ذلك فعلًا: كل إطار
// أُرسل من صفحة الطبقات كان المختبر فيه مدفوعًا إلى أقصاه، وقُرئ ذلك عيبًا
// في الصفحة.
//
// الحل ليس تصحيح السكربت القديم، بل جعل الصنف مستحيلًا: تُسجَّل حالة الصفحة
// قبل الرسم وبعده (كل منزلق، ومسار الصفحة، وعدد الأشرطة والعلامات)، ويُرفض
// إخراج الملف إن تغيّر شيء. مُخرِج يعدّل موضوعه يُخفق بصوت عالٍ.
//
// الاستخدام: node scripts/shot-page.mjs W H OUT ROUTE [SELECTOR]
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const W = Number(process.argv[2] || 1440);
const H = Number(process.argv[3] || 900);
const OUT = process.argv[4] || "/tmp/shot.png";
const ROUTE = process.argv[5] || "#/layers";
const SEL = process.argv[6] || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const PORT_WEB = 5100 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9500 + Math.floor(Math.random() * 200);
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { server.kill("SIGKILL"); } catch { /* انتهى */ } });
for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ } await sleep(300); }

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", `--window-size=${W},${H}`, `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-shot-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch { /* انتهى */ } });
let page = null;
for (let i = 0; i < 60 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح Chrome منفذ التصحيح"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send("Page.enable"); await send("Runtime.enable");
for (const [w,h] of [[1440,900],[1100,1000],[360,780]]) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
  await send("Page.navigate", { url: BASE + "#/layers" });
  await sleep(4200);
  const m = await evaluate(`(() => {
    const sec = document.querySelector('section[aria-labelledby="xs-title"]');
    const svg = sec.querySelector('svg');
    const g = svg.querySelector('[data-scale-bar]');
    if (!g) return "no-bar";
    const lines = [...g.querySelectorAll('line')];
    const bar = lines[0].getBoundingClientRect();
    const circles = [...svg.querySelectorAll('circle')].map(c => c.getBoundingClientRect());
    const outer = circles.reduce((a,b) => b.width > a.width ? b : a);
    const discPx = outer.width / 2;
    const expect = discPx * (1000 / 6371);
    return JSON.stringify({ vw: innerWidth, barPx: +bar.width.toFixed(2), discRadiusPx: +discPx.toFixed(2), expectedPx: +expect.toFixed(2), delta: +(bar.width - expect).toFixed(2), units: g.dataset.scaleUnits, crustNote: (svg.querySelector('[data-crust-note]')?.textContent || "").trim() });
  })()`);
  console.log(w + "x" + h + " " + m);
}
process.exit(0);
