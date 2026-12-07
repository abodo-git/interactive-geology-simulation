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
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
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
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });
for (let i = 0; i < 60; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ } await sleep(300); }

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars", `--window-size=${W},${H}`, `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-shot-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* انتهى */ } });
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
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: W < 500 });
await send("Page.navigate", { url: BASE + ROUTE });
await sleep(4500);

// الحالة التي تُصوَّر: كل ما يمكن أن يغيّره السكربت أو المستخدم
const stateOf = () => evaluate(`(() => JSON.stringify({
  hash: location.hash,
  sliders: [...document.querySelectorAll('input[type=range]')].map((s) => [s.min, s.max, s.value]),
  radii: document.querySelector('[data-radii]')?.dataset.radii || "",
  bands: [...document.querySelectorAll('[data-band-id]')].map((g) => g.dataset.bandId),
  ticks: [...document.querySelectorAll('[data-tick-km]')].map((l) => l.dataset.tickKm),
  explode: document.querySelector('input[type=range][max="1"]')?.value || "",
  // نصّ الصفحة نفسه: نسخة تتغيّر تحت الكاميرا تُنتج إطارًا صحيحًا هندسيًا
  // وكاذبًا نصًّا. بصمة بسيطة تكفي لكشف التغيّر.
  text: (() => { const t = document.body.innerText.replace(/\\s+/g, " ").trim(); let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return t.length + ":" + h; })(),
}))()`);

if (SEL) { await evaluate(`(() => { const el = document.querySelector(${JSON.stringify(SEL)}); if (el) el.scrollIntoView({ block: "center" }); return 1; })()`); await sleep(600); }
const before = await stateOf();
const shot = await send("Page.captureScreenshot", { format: "png" });
const after = await stateOf();

if (before !== after) {
  console.error("✗ الصفحة تغيّرت بين القياس واللقطة — لا يُكتب إطار");
  console.error("  قبل: " + before);
  console.error("  بعد: " + after);
  process.exit(2);
}
writeFileSync(OUT, Buffer.from(shot.result.data, "base64"));
console.log(JSON.stringify({ out: OUT, w: W, h: H, route: ROUTE, state: JSON.parse(before) }));
process.exit(0);
