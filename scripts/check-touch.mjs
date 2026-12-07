// بوّابة اللمس: الوعد التفاعلي على الهاتف، مُقاسًا بلمسة حقيقية لا بقيمة تُضبط
// برمجيًّا. كل الفحوص الأخرى تقيس التخطيط والنصّ والتباين والمحتوى؛ وما التطبيق
// من أجله — سحب الصفيحة وتحريك المنزلق ورؤية النموذج يستجيب — لم يكن مقيسًا.
//
// المبدأ: dispatchTouchEvent من CDP، ثم قراءة ما يراه المستخدم (نصّ PGA، فرق
// بكسلات في القماش) قبل رفع الإصبع. القيمة المضبوطة برمجيًّا تُثبت أن الحالة
// تغيّرت، ولا تُثبت أن الإصبع هو ما غيّرها.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9700 + Math.floor(Math.random() * 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const NO_MOVE = process.env.TOUCH_NO_MOVE_PLANT === "1"; // إثبات: بلا حركة يجب أن تُفشل
const MIN_CANVAS_DIFF = 20000; // بكسلات عند DSF=2؛ الحركة الحقيقية تعطي >300 ألف

const failures = [];
const lines = [];
const fail = (m) => failures.push(m);

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-touch-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* انتهى */ } });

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
await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

const shot = async (name) => {
  const s = await send("Page.captureScreenshot", { format: "png" });
  const p = `/tmp/touch-${name}-${process.pid}.png`;
  if (s.result?.data) writeFileSync(p, Buffer.from(s.result.data, "base64"));
  return p;
};
const touch = (type, points) => send("Input.dispatchTouchEvent", { type, touchPoints: points });

// ── 1) المنزلق: السحب بالإصبع يغيّر القيمة، والعرض يتبع أثناء الضغط ─────────
await send("Page.navigate", { url: BASE + "#/quake" });
await sleep(4500);
await ev(`(() => { const e = document.querySelector('input[type=range]'); if (e) e.scrollIntoView({ block: "center" }); return 1; })()`);
await sleep(700);
const box = JSON.parse(await ev(`(() => { const e = document.querySelector('input[type=range]'); if (!e) return JSON.stringify(null); const r = e.getBoundingClientRect(); return JSON.stringify({ x: Math.round(r.x), y: Math.round(r.y + r.height / 2), w: Math.round(r.width), value: e.value }); })()`));
const readPga = async () => await ev(`(() => { const t = document.body.innerText.split(String.fromCharCode(10)).map((s) => s.trim()).filter(Boolean); const i = t.findIndex((s) => /PGA/.test(s)); return i < 0 ? null : t.slice(i, i + 2).join(" "); })()`);
if (!box) fail("صفحة الزلازل: لا منزلق — لا يمكن قياس السحب");
else {
  const pgaBefore = await readPga();
  const x0 = box.x + Math.round(box.w * 0.2), x1 = box.x + Math.round(box.w * 0.8);
  await touch("touchStart", [{ x: x0, y: box.y }]);
  await sleep(120);
  const valueAtStart = await ev(`document.querySelector('input[type=range]').value`);
  const pgaAtStart = await readPga();
  for (let i = 1; i <= 6; i++) {
    if (!NO_MOVE) await touch("touchMove", [{ x: x0 + Math.round((x1 - x0) * i / 6), y: box.y }]);
    await sleep(70);
  }
  const valueDown = await ev(`document.querySelector('input[type=range]').value`);
  const pgaDown = await readPga();
  await touch("touchEnd", []);
  await sleep(300);
  const valueAfter = await ev(`document.querySelector('input[type=range]').value`);
  lines.push(`   المنزلق: ${box.value} ← ${valueAtStart} (لمسة) ← ${valueDown} (أثناء السحب) ← ${valueAfter} (بعد الرفع)`);
  lines.push(`   PGA أثناء الضغط: «${pgaBefore}» ← «${pgaAtStart}» ← «${pgaDown}»`);
  if (valueDown === valueAtStart) fail(`المنزلق لم يتحرّك بالسحب: القيمة ${valueAtStart} قبل الحركة و${valueDown} بعدها — اللمس لا يحرّكه`);
  if (pgaDown === pgaAtStart) fail(`الرقم المعروض لم يتغيّر بينما الإصبع على المنزلق («${pgaDown}») — النموذج يحدّث عند الرفع فقط أو لا يحدّث`);
  if (!/g/.test(pgaDown || "")) fail(`لم أقرأ قيمة PGA من الصفحة أثناء السحب («${pgaDown}») — القراءة نفسها لا تصل إلى الرقم`);
}

// ── 2) القماش: السحب بالإصبع يحرّك النموذج، في الاتجاهين، والصفحة لا تتحرّك ──
// وسط القماش يجب أن يكون القماش: كان شريط «دوران / الأسماء» يغطّي وسط المسرح،
// فسحب من المنتصف يضغط زرًّا ولا يدير الكرة — عيب في الصفحة لا في القياس،
// وأُصلح بجعل اللوحة أسفل القماش على الهاتف. البوّابة تتحقّق من ذلك صراحةً
// وتُفشل نفسها إن عاد الغطاء.
// المشهد يدور من نفسه (autoRotate)، فتُطفأ الدوران من زرّه ويُترك خمس ثوانٍ حتى
// يسكن زخمه (damping). والتصيير يضيف ضجيج تظليل عشوائي كل إطار، فالفرق يُحسب
// بسماحية لكل قناة (TOL)، وأرضية الضجيج تُقاس على نفس المدى الزمني للسحب.
// واللفتة قد تُسقطها أداة الإدخال في المتصفح بلا سبب ظاهر؛ تُعاد المحاولة فقط
// حين تكون الإشارة غير قابلة للتمييز عن الضجيج، وتُسجَّل كمحاولة مُسقطة،
// وتُفشل البوّابة بعد ثلاث محاولات — فالإثبات السالب (بلا حركة) يفشل في كلها.
const DRAG_MS = 8 * 45 + 1200;
const TOL = 16;
const ATTEMPTS = 3;
const diffOf = (a, b, crop) => JSON.parse(execFileSync("python3", [new URL("./touch-diff.py", import.meta.url).pathname, a, b, String(TOL), crop ? crop.join(",") : ""], { encoding: "utf8" })).diff;

const attempt = async (tag) => {
  await send("Page.navigate", { url: BASE + "#/plates" });
  await sleep(4500);
  const geo = JSON.parse(await ev(`(() => {
    const c = document.querySelector("canvas");
    if (!c) return JSON.stringify(null);
    const r = c.getBoundingClientRect();
    const cx = Math.round(r.x + r.width / 2), cy = Math.round(r.y + r.height / 2);
    const D = Math.min(120, Math.round(r.width * 0.35));
    const isCanvas = (x, y) => document.elementFromPoint(x, y) === c;
    const cover = document.elementFromPoint(cx, cy);
    return JSON.stringify({ cx, cy, D, w: Math.round(r.width), h: Math.round(r.height),
      centreIsCanvas: cover === c, coverTag: cover ? cover.tagName : null, coverText: cover ? (cover.textContent || "").trim().slice(0, 20) : null,
      pathClear: isCanvas(cx, cy) && isCanvas(cx - D, cy) && isCanvas(cx + D, cy) });
  })()`));
  const spinOff = await ev(`(() => { const b = [...document.querySelectorAll("button")].find((x) => /دوران/.test(x.textContent || "")); if (!b) return "لا زر دوران"; b.click(); return "أُطفئ"; })()`);
  await sleep(5000);
  if (!geo) { fail(`صفحة الصفائح (${tag}): لا قماش — لا يمكن قياس السحب`); return null; }
  if (!geo.centreIsCanvas) { fail(`وسط القماش ليس القماش (${tag}): عنصر «${geo.coverText || geo.coverTag}» يغطّيه — الإصبع من المنتصف يضغط واجهة لا يدير النموذج`); return null; }
  if (!geo.pathClear) { fail(`مسار السحب (${tag}) يخرج عن القماش: من ${geo.cx - geo.D} إلى ${geo.cx + geo.D} على عرض ${geo.w}`); return null; }
  if (spinOff !== "أُطفئ") { fail(`صفحة الصفائح (${tag}): لم أجد زر الدوران (${spinOff}) — لا يمكن إسكان المشهد قبل القياس`); return null; }
  const crop = [26, Math.round((geo.cy - 60) * 2), 668, 240];
  const idleA = await shot(`plates-idle-a-${tag}`);
  await sleep(DRAG_MS);
  const idleB = await shot(`plates-idle-b-${tag}`);
  const floor = diffOf(idleA, idleB, crop);
  const scrollBefore = await ev("window.scrollY");
  const before = await shot(`plates-before-${tag}`);
  const dragBy = async (dir) => {
    await touch("touchStart", [{ x: geo.cx, y: geo.cy }]);
    for (let i = 1; i <= 8; i++) {
      if (!NO_MOVE) await touch("touchMove", [{ x: geo.cx + dir * Math.round((geo.D * i) / 8), y: geo.cy }]);
      await sleep(45);
    }
    await touch("touchEnd", []);
    await sleep(1200);
  };
  await dragBy(1);
  const right = await shot(`plates-right-${tag}`);
  await dragBy(-1);
  const left = await shot(`plates-left-${tag}`);
  const scrollAfter = await ev("window.scrollY");
  const dBR = diffOf(before, right, crop), dRL = diffOf(right, left, crop);
  return { geo, floor, dBR, dRL, scrollBefore, scrollAfter };
};

let m = null, used = 0, last = null;
for (let i = 1; i <= ATTEMPTS && !m; i++) {
  used = i;
  m = await attempt(`محاولة${i}`);
  if (m) last = m;
  if (!m) break;
  const limit = Math.max(MIN_CANVAS_DIFF, m.floor * 3);
  if (m.dBR < limit || m.dRL < limit) {
    const dropped = m.dBR < m.floor * 2 || m.dRL < m.floor * 2;
    lines.push(`   القماش محاولة ${i}: ضجيج ${m.floor} · قبل↔يمين ${m.dBR} · يمين↔يسار ${m.dRL} · الحدّ ${limit}${dropped ? " — لفتة مُسقطة، تُعاد" : ""}`);
    if (dropped) m = null;
  }
}
if (m) {
  const limit = Math.max(MIN_CANVAS_DIFF, m.floor * 3);
  lines.push(`   القماش (محاولة ${used} من ${ATTEMPTS}): نقطة المنتصف (${m.geo.cx},${m.geo.cy}) · مسافة ${m.geo.D}px · ضجيج ${m.floor} · قبل↔يمين ${m.dBR} · يمين↔يسار ${m.dRL} · الحدّ ${limit}`);
  if (m.dBR < limit) fail(`سحب يمين لم يحرّك النموذج بما يفوق الضجيج: ${m.dBR} بكسل والحدّ ${limit} (ضجيج ${m.floor})`);
  if (m.dRL < limit) fail(`سحب يسار بعد سحب يمين لم يغيّر الموضع: ${m.dRL} بكسل والحدّ ${limit} (ضجيج ${m.floor}) — الاتجاه لا يصل إلى النموذج`);
  if (m.scrollAfter !== m.scrollBefore) fail(`الصفحة تحرّكت تحت الإصبع: scrollY ${m.scrollBefore} ← ${m.scrollAfter}`);
} else if (used === ATTEMPTS) {
  fail(`القماش: ثلاث محاولات وكلّها دون الحدّ — اللفتة لا تحرّك النموذج (آخرها: ضجيج ${last ? last.floor : "—"} · قبل↔يمين ${last ? last.dBR : "—"} · يمين↔يسار ${last ? last.dRL : "—"})`);
}

// ── 3) إصبعان: ماذا يحدث فعلًا — يُطبع ولا يُحكم ────────────────────────────
await send("Page.navigate", { url: BASE + "#/layers" });
await sleep(4000);
const cb2 = JSON.parse(await ev(`(() => { const c = document.querySelector("canvas"); if (!c) return JSON.stringify(null); const r = c.getBoundingClientRect(); return JSON.stringify({ x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }); })()`));
if (cb2) {
  const z0 = await ev("visualViewport ? visualViewport.scale : null");
  await touch("touchStart", [{ x: cb2.x - 30, y: cb2.y, id: 1 }, { x: cb2.x + 30, y: cb2.y, id: 2 }]);
  for (let i = 1; i <= 5; i++) {
    if (!NO_MOVE) await touch("touchMove", [{ x: cb2.x - 30 - i * 10, y: cb2.y, id: 1 }, { x: cb2.x + 30 + i * 10, y: cb2.y, id: 2 }]);
    await sleep(50);
  }
  await touch("touchEnd", []);
  await sleep(300);
  const z1 = await ev("visualViewport ? visualViewport.scale : null");
  lines.push(`   إصبعان على القماش: مقياس العرض ${z0} ← ${z1} (يُطبع للعلم: تكبير الصفحة قرار تصميم لا حكم آلي)`);
}

console.log(lines.join("\n"));
if (failures.length) {
  console.error(`\n✗ اللمس: ${failures.length} إخفاق`);
  for (const f of failures) console.error("  ✗ " + f);
  process.exit(1);
}
console.log("✓ اللمس: السحب يحرّك المنزلق والقماش، والرقم يتبع الإصبع قبل رفعه");
process.exit(0);
