// حراسة الجملة التي يقرأها الطالب في مختبر الطبقات:
// الأرقام في الجملة المنقوشة في الصفحة تُقرأ من الـDOM وتُقارن بإعادة حساب من بيانات الحلقة نفسها
// (data-stations على الـSVG)، لا من المتغيّر الذي بنى الجملة — وإلا افترقت الجملة عن الشكل بصمت.
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 4700 + Math.floor(Math.random() * 300);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9341;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("npx", ["vite", "preview", "--port", String(PORT_WEB), "--strictPort"], { stdio: "ignore" });
const stop = () => { try { server.kill("SIGKILL"); } catch { /* انتهى */ } };
process.on("exit", stop);
const fail = (m) => { console.error("✗ " + m); process.exit(1); };

const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) fail("لا Chrome لقراءة الصفحة");

for (let i = 0; i < 40; i++) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ }
  await sleep(300);
}
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  `--user-data-dir=/tmp/cdp-verdict-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch { /* انتهى */ } });

let page = null;
for (let i = 0; i < 40 && !page; i++) {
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

const clickText = async (t) => evaluate(`(() => {
  const b = [...document.querySelectorAll("button")].find((x) => x.textContent.trim() === ${JSON.stringify(t)});
  if (!b) return false; b.click(); return true;
})()`);

const read = async () => evaluate(`(() => {
  const svg = document.querySelector('[data-testid="lab-stations"]');
  const verdict = document.querySelector('[data-testid="lab-verdict"]');
  const ask = document.querySelector('[data-testid="lab-ask"]');
  return {
    stations: svg ? JSON.parse(svg.getAttribute("data-stations")) : null,
    verdict: verdict ? verdict.textContent.replace(/\\s+/g, " ").trim() : "",
    ask: ask ? ask.textContent.replace(/\\s+/g, " ").trim() : "",
  };
})()`);

const check = async (label, expectDiffer) => {
  const { stations, verdict, ask } = await read();
  if (!stations) fail(`${label}: لا بيانات حلقة في الصفحة`);
  const differ = stations.filter((s) => s.model !== s.record);
  if (expectDiffer !== (differ.length > 0)) fail(`${label}: توقّعنا ${expectDiffer ? "اختلافاً" : "اتفاقاً"} والحلقة تقول ${differ.length} اختلافاً`);
  const n = differ.length, total = stations.length, first = differ[0]?.d;
  if (!verdict) fail(`${label}: لا حكم منقوش`);
  const nums = (verdict.match(/\d+/g) || []).map(Number);
  if (n > 0) {
    if (!nums.includes(n)) fail(`${label}: الحكم لا يذكر عدد المحطات المختلفة (${n}). النص: ${verdict}`);
    if (!nums.includes(total)) fail(`${label}: الحكم لا يذكر مجموع المحطات (${total})`);
    if (!nums.includes(first)) fail(`${label}: الحكم لا يذكر أول محطة مختلفة (${first}). النص: ${verdict}`);
    if (!ask.includes("مختلفان")) fail(`${label}: جملة المحطة 157 لا تقول إنهما مختلفان. النص: ${ask}`);
    if (!ask.includes(String(n))) fail(`${label}: جملة المحطة 157 لا تذكر عدد المحطات المختلفة (${n})`);
  } else {
    if (!nums.includes(total)) fail(`${label}: جملة الاتفاق لا تذكر مجموع المحطات (${total}). النص: ${verdict}`);
    if (!ask.includes("متفقان")) fail(`${label}: جملة المحطة 157 لا تقول إنهما متفقان. النص: ${ask}`);
  }
  return { n, total, first, verdict };
};

await send("Page.navigate", { url: BASE + "#/layers" });
await sleep(2500);

const CASES = [
  { label: "سائل + توقّع P", solid: false, chip: "P فقط", tone: "good" },
  { label: "صلب + توقّع P (جواب صحيح بالحظ)", solid: true, chip: "P فقط", tone: "warn" },
  { label: "سائل + توقّع P و S (نموذج صحيح وتوقّع خاطئ)", solid: false, chip: "P و S", tone: "warn" },
  { label: "صلب + توقّع لا شيء", solid: true, chip: "لا شيء", tone: "bad" },
];

const toneOf = () => evaluate(`(() => { const v = document.querySelector('[data-testid="lab-verdict"]'); return v ? v.getAttribute("data-tone") : null; })()`);

for (const c of CASES) {
  if (!(await clickText(c.solid ? "صلب" : "سائل"))) fail(`${c.label}: لم أجد زر الحالة`);
  await sleep(150);
  if (!(await clickText(c.chip))) fail(`${c.label}: لم أجد رقاقة «${c.chip}»`);
  await sleep(150);
  if (!(await clickText("شغّل الزلزال"))) fail(`${c.label}: زر التشغيل معطّل أو مفقود`);
  await sleep(900);
  const tone = await toneOf();
  if (tone !== c.tone) fail(`${c.label}: الحكم ظهر بـ«${tone}» والمتوقّع «${c.tone}»`);
  const r = await check(c.label, c.solid);
  console.log(`✓ ${c.label}: ${tone} · ${r.n} اختلاف من ${r.total} محطة`);
  console.log(`  «${r.verdict.slice(0, 90)}…»`);
}
process.exit(0);
