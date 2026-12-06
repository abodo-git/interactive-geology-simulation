// بوّابة التسميات: كل تسمية صفيحة إمّا داخل القماش كاملةً أو لا تُرسم.
// التسميات كائنات sprite في المشهد لا عناصر DOM، فالتطبيق يعرض صناديقها
// بالبكسل عبر window.__plateLabels. البوّابة تحكم على الهندسة بنفسها — تقارن
// x±w/2 و y±h/2 بحدود القماش المقروءة من الصفحة — ولا تثق بعلم inside الذي
// يحسبه التطبيق، بل تُفشل نفسها إن اختلف العلم عن حكمها.
// الإثبات السالب: LABELS_PLANT=1 يجعل البوّابة تعدّ كل تسمية مرئية، فيجب أن تُفشل.
import { spawn, execFileSync } from "node:child_process";

const PW = 5900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PW}/`;
const PORT = 9700 + Math.floor(Math.random() * 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PLANT = process.env.LABELS_PLANT === "1";
const VIEWS = [[360, 780], [360, 640], [1280, 800]];

const failures = [];
const lines = [];
const fail = (m) => failures.push(m);

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PW), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { server.kill("SIGKILL"); } catch { /* انتهى */ } });
for (let i = 0; i < 80; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* يبدأ */ } await sleep(250); }

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-labels-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { proc.kill("SIGKILL"); } catch { /* انتهى */ } });

let page = null;
for (let i = 0; i < 240 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ }
  if (!page) await sleep(250);
}
if (!page) { console.error("✗ لم يفتح المتصفح"); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); } };
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

for (const [w, h] of VIEWS) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w < 700 });
  await send("Page.navigate", { url: BASE + "#/plates" });
  await sleep(4500);
  // المشهد يدور من نفسه؛ تُطفأ الدوران ليستقرّ الإسقاط، ثم تُقاس لقطة أولى،
  // ثم تُدار الكرة بإصبع حقيقي وتُقاس ثانية — تسمية تخرج أثناء الدوران تُفشل أيضًا.
  await ev(`(() => { const b = [...document.querySelectorAll("button")].find((x) => /دوران/.test(x.textContent || "")); if (b) b.click(); return 1; })()`);
  await sleep(4000);
  const read = async (tag) => JSON.parse(await ev(`(() => {
    const c = document.querySelector("canvas");
    if (!c) return JSON.stringify({ error: "لا قماش" });
    const r = c.getBoundingClientRect();
    const f = window.__plateLabels;
    if (typeof f !== "function") return JSON.stringify({ error: "لا قياس: window.__plateLabels غائب" });
    const all = f();
    return JSON.stringify({ cw: Math.round(r.width), ch: Math.round(r.height), cx: Math.round(r.x), cy: Math.round(r.y), labels: all });
  })()`));
  const judge = (d, tag) => {
    if (d.error) { fail(`${tag}: ${d.error}`); return; }
    const shown = PLANT ? d.labels : d.labels.filter((l) => l.visible);
    const out = shown.filter((l) => l.x - l.w / 2 < 0 || l.x + l.w / 2 > d.cw || l.y - l.h / 2 < 0 || l.y + l.h / 2 > d.ch);
    // الاتجاه الخطر وحده: التطبيق يقول «داخل» والهندسة تقول «خارج». العكس
    // (يُخفي تسمية تكاد تلامس الحدّ) تشدّد مقبول وليس إخفاقًا.
    const disagree = d.labels.filter((l) => {
      const inside = l.x - l.w / 2 >= 0 && l.x + l.w / 2 <= d.cw && l.y - l.h / 2 >= 0 && l.y + l.h / 2 <= d.ch;
      return l.inside && !inside;
    });
    lines.push(`   ${tag}: القماش ${d.cw}×${d.ch} · ${d.labels.length} تسمية · مرسومة ${d.labels.filter((l) => l.visible).length} · خارج القماش ${out.length}`);
    if (d.labels.length !== 12) fail(`${tag}: ${d.labels.length} تسمية لا 12 — صفيحة بلا تسمية أو تسمية مكرّرة`);
    if (out.length) fail(`${tag}: ${out.length} تسمية مرسومة تخرج عن القماش — ${out.map((l) => `«${l.name}» عند ${l.x}±${Math.round(l.w / 2)}`).join("، ")}`);
    if (disagree.length) fail(`${tag}: التطبيق يعدّ ${disagree.length} تسمية داخل القماش وهي خارجه — ${disagree.map((l) => `«${l.name}» عند ${l.x}±${Math.round(l.w / 2)}`).join("، ")}`);
    if (d.labels.filter((l) => l.visible).length < 4) fail(`${tag}: ${d.labels.filter((l) => l.visible).length} تسمية فقط مرسومة — إطفاء التسميات كلها ليس حلًّا`);
  };
  judge(await read("ساكن"), `${w}×${h} ساكن`);
  if (w < 700) {
    const cx = Math.round(await ev(`(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return r.x + r.width / 2; })()`));
    const cy = Math.round(await ev(`(() => { const r = document.querySelector("canvas").getBoundingClientRect(); return r.y + r.height / 2; })()`));
    await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: cx, y: cy }] });
    for (let i = 1; i <= 8; i++) { await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: cx + i * 12, y: cy }] }); await sleep(45); }
    await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await sleep(1500);
    judge(await read("بعد السحب"), `${w}×${h} بعد السحب`);
  }
}

if (failures.length) {
  console.error(`✗ التسميات: ${failures.length} إخفاق`);
  failures.forEach((f) => console.error(`  ✗ ${f}`));
  lines.forEach((l) => console.log(l));
  process.exit(1);
}
lines.forEach((l) => console.log(l));
console.log(`✓ التسميات: ${VIEWS.length} مقاسات، كل تسمية مرسومة داخل القماش كاملةً`);
process.exit(0);
