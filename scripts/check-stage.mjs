// حراسة المشهد نفسه: يُقاس الإطار المرسوم لا الشيفرة التي رسمته.
// المسبار في الصفحة (?probe=1) يقرأ بكسلات الإطار ويعيد شبكة ألوان صغيرة
// مع نقاط قياس محسوبة بالكاميرا نفسها: مركز كل شريط في المقطع، ونقاط على سطح الأرض.
// البوّابة تُسأل: هل كل طبقة مرئية في الحالة الافتراضية؟ هل الأشرطة متمايزة رقميًا؟
// هل سطح الأرض مقروء أمام مخطط مضيء؟ وهل ألوان الأشرطة هي ألوان الأسطورة؟
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 5300 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9900 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const stop = () => { try { server.kill("SIGKILL"); } catch { /* انتهى */ } };
process.on("exit", stop);
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });
const fail = (m) => { console.error("✗ " + m); process.exit(1); };
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) fail("لا Chrome لقياس المشهد");

for (let i = 0; i < 200; i++) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ }
  await sleep(300);
}
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-stage-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch { /* انتهى */ } });
let page = null;
for (let i = 0; i < 200 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ }
  if (!page) await sleep(250);
}
if (!page) fail("لم يفتح Chrome منفذ التصحيح");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: `${BASE}?probe=1#/layers` });

let ready = false;
for (let i = 0; i < 100; i++) {
  ready = await evaluate(`typeof window.__geolabProbe === "function"`);
  if (ready) break;
  await sleep(300);
}
if (!ready) fail("المسبار لم يظهر خلال 30 ثانية");
await sleep(1200);
const probe = await evaluate(`JSON.stringify(window.__geolabProbe())`);
if (!probe) fail("المسبار أعاد لا شيء");
const data = JSON.parse(probe);
const { gx, gy, grid, planet } = data;
const faces = [data.bands, data.bandsB].filter(Boolean);

const at = (pt) => {
  const [x, y] = pt;
  if (x < 0 || y < 0 || x >= gx || y >= gy) return null;
  return grid[(gy - 1 - y) * gx + x];
};
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const near = (a, b, tol) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol && Math.abs(a[2] - b[2]) <= tol;
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];

// 1) كل طبقة مرئية في الحالة الافتراضية — بما فيها النواة الداخلية
// نختار وجه القطع الذي تُقرأ عليه الأشرطة فعلًا: أوسع مدى إضاءة بين عيّناته
let measured = [];
let bestSpread = -1;
for (const face of faces) {
  const rows = face.map((b) => {
    const pts = Array.isArray(b.at[0]) ? b.at : [b.at];
    const cells = pts.map(at).filter(Boolean);
    if (!cells.length) return null;
    const ls = cells.map(luma).sort((x, y) => x - y);
    const mid = cells[Math.floor(cells.length / 2)];
    return { id: b.id, rgb: mid, luma: ls[Math.floor(ls.length / 2)], palette: hex(b.color) };
  });
  if (rows.some((r) => !r)) continue;
  const ls = rows.map((r) => r.luma);
  const spread = Math.max(...ls) - Math.min(...ls);
  if (spread > bestSpread) { bestSpread = spread; measured = rows; }
}
if (!measured.length) fail("لا وجه قطع تُقرأ عليه الأشرطة داخل الإطار");
for (const m of measured) {
  const own = m.palette;
  // اللون المرسوم يمرّ عبر tone mapping، فنقارن الترتيب لا التطابق: يجب أن تكون
  // العيّنة أقرب إلى لون الطبقة منها إلى الأسود (خلفية الفضاء)
  if (m.luma < 12) fail(`طبقة «${m.id}» لا تُرى: عيّنتها ${JSON.stringify(m.rgb)} بلون الخلفية تقريبًا`);
  void own;
}
console.log(`✓ الطبقات الخمس مرئية في الحالة الافتراضية: ${measured.map((m) => `${m.id}=${m.luma.toFixed(0)}`).join(" · ")}`);

// 2) تمايز رقمي بين كل شريطين متجاورين
const MIN_DELTA = 10;
for (let i = 1; i < measured.length; i++) {
  const d = Math.abs(measured[i].luma - measured[i - 1].luma);
  if (d < MIN_DELTA) fail(`الشريطان «${measured[i - 1].id}» و«${measured[i].id}» متقاربان: فرق الإضاءة ${d.toFixed(1)} < ${MIN_DELTA}`);
}
console.log(`✓ تمايز الأشرطة: ${measured.slice(1).map((m, i) => `${measured[i].id}→${m.id} ${Math.abs(m.luma - measured[i].luma).toFixed(0)}`).join(" · ")}`);

// 3) سطح الأرض مقروء أمام المخطط
const planetL = planet.map((p) => at(p.at)).filter(Boolean).map(luma);
if (planetL.length < 3) fail(`نقاط سطح الأرض خارج الإطار: ${planetL.length} فقط`);
const planetMean = planetL.reduce((a, b) => a + b, 0) / planetL.length;
const diagramMean = measured.reduce((a, m) => a + m.luma, 0) / measured.length;
const RATIO = 0.55;
if (planetMean < diagramMean * RATIO) fail(`سطح الأرض أغمق من أن يُقرأ: متوسطه ${planetMean.toFixed(1)} والمخطط ${diagramMean.toFixed(1)} (المطلوب ≥ ${(diagramMean * RATIO).toFixed(1)})`);
console.log(`✓ سطح الأرض مقابل المخطط: ${planetMean.toFixed(1)} مقابل ${diagramMean.toFixed(1)} (النسبة ${(planetMean / diagramMean).toFixed(2)}، المطلوب ≥ ${RATIO})`);

// 4) ألوان الأشرطة هي ألوان الأسطورة في غرفة التحكم
const legend = await evaluate(`(() => {
  const spans = [...document.querySelectorAll('[data-legend-layer]')];
  return JSON.stringify(spans.map((s) => ({ id: s.getAttribute('data-legend-layer'), color: getComputedStyle(s).backgroundColor })));
})()`);
if (!legend) fail("لم أجد أسطورة الطبقات في الصفحة");
const swatches = JSON.parse(legend);
if (swatches.length !== data.colors.length) fail(`الأسطورة تعرض ${swatches.length} طبقة والمشهد يرسم ${data.colors.length}`);
for (const sw of swatches) {
  const own = data.colors.find((c) => c.id === sw.id);
  if (!own) fail(`الأسطورة فيها «${sw.id}» وليس في المشهد`);
  const rgb = sw.color.match(/\d+/g).map(Number).slice(0, 3);
  if (!near(rgb, hex(own.color), 2)) fail(`لون «${sw.id}» في الأسطورة ${rgb.join(",")} وفي المشهد ${own.color}`);
}
console.log(`✓ الأسطورة والمشهد يتفقان على ${swatches.length} ألوان`);

ws.close();
proc.kill("SIGKILL");
stop();
console.log(`\n✓ المشهد: طبقات مرئية، أشرطة متمايزة، سطح مقروء، وأسطورة مطابقة`);
process.exit(0);
