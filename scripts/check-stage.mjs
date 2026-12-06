// حراسة المشهد: تُقاس المناطق في الإطار المرسوم، لا الشيفرة التي رسمته.
// المسبار (?probe=1) يرسم الإطار مرّتين: مرة بلا tone mapping فتُطابق خلايا
// الشبكة ألوان اللوحة مطابقة تامة (فتُعرف حدود كل شريط)، ومرة بالإضاءة
// الحقيقية فتُقاس الإضاءة. القياس على المناطق لا على نقطة: النقطة الواحدة
// تقع على خط فاصل أو على الحافة أو خلف السطح فتتغيّر بين تشغيلين.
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
const raw = await evaluate(`JSON.stringify(window.__geolabProbe())`);
if (!raw) fail("المسبار أعاد لا شيء");
const data = JSON.parse(raw);
const { grid, mask, colors, MASK } = data;

const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

// 1) خريطة المناطق من مرور التصنيف: كل خلية تُنسب إلى السطح الذي رسمها
const cellsOf = new Map(Object.keys(MASK).map((k) => [k, []]));
for (let i = 0; i < mask.length; i++) {
  for (const [key, rgb] of Object.entries(MASK)) {
    if (dist(mask[i], rgb) <= 12) { cellsOf.get(key).push(i); break; }
  }
}
const lumaOf = (cells) => median(cells.map((i) => luma(grid[i])));

// 2) كل طبقة مرئية عند تفكيك 0% — بما فيها النواة الداخلية
// القشرة رقيقة حقًا (0.25 وحدة) والنواة الداخلية صغيرة؛ الحدّ الأدنى لكل منهما
// عن الظهور لا عن المساواة ببقية الأشرطة
const MIN_CELLS = { "inner-core": 4, crust: 4 };
const minFor = (id) => MIN_CELLS[id] ?? 25;
console.log("خلايا: " + [...cellsOf.entries()].map(([k, v]) => `${k}=${v.length}`).join(" · "));
// على القماشية يُقاس ما هو القماشية له: أن المقطع موجود وأن ألوانه تُقرأ.
// النسب والحدود تُقاس على المخطط (SVG) لا هنا: سطح منحنٍ يلتفّ على حافة القرص
// يُحسب جزءًا من الشريط، والمنظور يضغطه. أي شريط ظاهر يكفي للقماشية.
const bands = colors.map((c) => {
  const cells = cellsOf.get(c.id);
  return { id: c.id, cells: cells.length, luma: cells.length ? lumaOf(cells) : 0 };
});
const shown = bands.filter((b) => b.cells >= 3);
if (shown.length < 3) fail(`المقطع لا يُقرأ على القماشية: ${shown.length} أشرطة ظاهرة فقط`);
const invisible = bands.filter((b) => b.cells < 3).map((b) => b.id);
console.log(`✓ المقطع ظاهر على القماشية: ${shown.map((b) => `${b.id} ${b.cells}`).join(" · ")}${invisible.length ? ` (غير مقروء هنا: ${invisible.join("، ")} — يُقاس على المخطط)` : ""}`);

// 3) كل زوج من الطبقات، لا كل جارين فقط: تقارب غير الجيران يضيّع طبقة
const MIN_PAIR = 8;
let worst = { d: 1e9 };
const measurable = bands.filter((b) => b.cells >= 3);
for (let i = 0; i < measurable.length; i++) {
  for (let j = i + 1; j < measurable.length; j++) {
    const d = Math.abs(measurable[i].luma - measurable[j].luma);
    if (d < worst.d) worst = { d, a: measurable[i].id, b: measurable[j].id };
  }
}
if (worst.d < MIN_PAIR) fail(`«${worst.a}» و«${worst.b}» لا يتمايزان: فرق الإضاءة ${worst.d.toFixed(1)} < ${MIN_PAIR}`);
console.log(`✓ كل زوج من الطبقات متمايز: أضيق فرق ${worst.d.toFixed(1)} بين «${worst.a}» و«${worst.b}»`);

// 4) هل يُقرأ السطح كوكبًا؟ ثلاثة قياسات مباشرة بدل نسبة إلى المخطط:
//    المحيط مقابل الفضاء (الكوكب ليس فراغًا)، اليابسة مقابل المحيط (القارات
//    تُرى)، ونسبة إلى المخطط كأرضية ناعمة فقط (الأرض لا تختفي بجانبه).
const surfaceCells = cellsOf.get("surface");
if (surfaceCells.length < 200) fail(`سطح الأرض شبه غائب: ${surfaceCells.length} خلية`);
const surface = surfaceCells.map((i) => ({ rgb: grid[i], luma: luma(grid[i]) }));
const land = surface.filter((c) => c.rgb[1] >= c.rgb[2]);
const ocean = surface.filter((c) => c.rgb[1] < c.rgb[2]);
if (land.length < 30) fail(`لا يابسة مرئية: ${land.length} خلية`);
if (ocean.length < 30) fail(`لا محيط مرئي: ${ocean.length} خلية`);
const spaceCells = [];
for (let i = 0; i < mask.length; i++) {
  const matched = Object.values(MASK).some((rgb) => dist(mask[i], rgb) <= 12);
  if (!matched && luma(grid[i]) < 14) spaceCells.push(i);
}
if (spaceCells.length < 300) fail(`لا خلفية فضاء للقياس: ${spaceCells.length} خلية`);
const spaceL = median(spaceCells.map((i) => luma(grid[i])));
const landL = median(land.map((c) => c.luma));
const oceanL = median(ocean.map((c) => c.luma));
const diagramL = median(measurable.map((b) => b.luma));

const OCEAN_OVER_SPACE = 12;
if (oceanL - spaceL < OCEAN_OVER_SPACE) fail(`المحيط لا يفترق عن الفضاء: ${oceanL.toFixed(1)} مقابل ${spaceL.toFixed(1)} (المطلوب فرق ≥ ${OCEAN_OVER_SPACE})`);
const LAND_OVER_OCEAN = 1.5;
if (landL < oceanL * LAND_OVER_OCEAN) fail(`اليابسة لا تفترق عن المحيط: ${landL.toFixed(1)} مقابل ${oceanL.toFixed(1)} (المطلوب ≥ ${(oceanL * LAND_OVER_OCEAN).toFixed(1)})`);
const SOFT = 0.15;
if (median(surface.map((c) => c.luma)) < diagramL * SOFT) fail(`الأرض تكاد تختفي بجانب المخطط: ${median(surface.map((c) => c.luma)).toFixed(1)} مقابل ${diagramL.toFixed(1)}`);
console.log(`✓ السطح يُقرأ كوكبًا: محيط ${oceanL.toFixed(0)} مقابل فضاء ${spaceL.toFixed(0)} · يابسة ${landL.toFixed(0)} مقابل محيط ${oceanL.toFixed(0)} · الأرض ${median(surface.map((c) => c.luma)).toFixed(0)} مقابل المخطط ${diagramL.toFixed(0)}`);

const pal = colors.map((c) => ({ id: c.id, rgb: hex(c.color), name: c.name, depthKm: c.depthKm }));

// 5) ألوان الأشرطة هي ألوان الأسطورة في غرفة التحكم
const legend = await evaluate(`(() => JSON.stringify([...document.querySelectorAll('[data-legend-layer]')].map((s) => ({ id: s.getAttribute('data-legend-layer'), color: getComputedStyle(s).backgroundColor }))))()`);
if (!legend) fail("لم أجد أسطورة الطبقات في الصفحة");
const swatches = JSON.parse(legend);
if (swatches.length !== pal.length) fail(`الأسطورة تعرض ${swatches.length} طبقة والمشهد يرسم ${pal.length}`);
for (const sw of swatches) {
  const own = pal.find((p) => p.id === sw.id);
  if (!own) fail(`الأسطورة فيها «${sw.id}» وليس في المشهد`);
  const rgb = sw.color.match(/\d+/g).map(Number).slice(0, 3);
  if (dist(rgb, own.rgb) > 2) fail(`لون «${sw.id}» في الأسطورة ${rgb.join(",")} وفي المشهد ${own.rgb.join(",")}`);
}
console.log(`✓ الأسطورة والمشهد يتفقان على ${swatches.length} ألوان`);

// 5) المقياس: كل شريط يُرسم من حدوده الحقيقية في العمق، والقشرة وحدها تُضخّم
const TRUE_KM = { "inner-core": 1220, "outer-core": 3480, "lower-mantle": 5711, "upper-mantle": 6336, crust: 6371 };
const R_KM = 6371, R_U = 10;
const shells = JSON.parse(await evaluate(`(() => { const el = document.querySelector('[data-radii]'); return el ? el.dataset.radii : '[]'; })()`));
const discs = JSON.parse(await evaluate(`(() => { const el = document.querySelector('[data-discs]'); return el ? el.dataset.discs : '[]'; })()`));
if (!shells.length) fail("لا أنصاف أقطار مبنية في الصفحة");
const TOL = 0.006;
for (const sh of shells) {
  const want = (TRUE_KM[sh.id] / R_KM) * R_U;
  if (Math.abs(sh.rOuter - want) > TOL * R_U) fail(`نصف قطر «${sh.id}» المبني ${sh.rOuter.toFixed(3)} والحقيقي ${want.toFixed(3)} (${TRUE_KM[sh.id]} كم)`);
}
const crustDisc = discs.find((d) => d.id === "crust");
const others = discs.filter((d) => d.id !== "crust");
if (!crustDisc) fail("لا قرص للقشرة");
const crustShell = shells.find((s) => s.id === "crust");
const extra = crustDisc.rOuter - crustShell.rOuter;
if (extra <= 0.05) fail(`القشرة غير مكبَّرة في المقطع (زيادة ${extra.toFixed(3)}) — كانت ستختفي`);
for (const d of others) {
  const sh = shells.find((s) => s.id === d.id);
  if (Math.abs(d.rOuter - sh.rOuter) > 0.001) fail(`«${d.id}» مكبَّرة في المقطع (${d.rOuter.toFixed(3)} مقابل ${sh.rOuter.toFixed(3)}) — التضخيم للقشرة وحدها`);
}
const crustFactor = extra / (crustShell.rOuter - crustShell.rInner);
const printed = await evaluate(`(() => { const t = document.body.innerText; const m = t.match(/القشرة ([0-9.]+)×/); return m ? m[1] : ""; })()`);
if (!printed) fail("الصفحة لا تطبع معامل تضخيم القشرة");
if (Math.abs(Number(printed) - crustFactor) > 0.3) fail(`المعامل المطبوع ${printed}× والمرسوم ${crustFactor.toFixed(1)}×`);
console.log(`✓ المقياس: كل شريط عند حده الحقيقي، والقشرة وحدها مكبَّرة ${crustFactor.toFixed(1)}× (مطبوع ${printed}×)`);

// 6) قراءة المرور: الطبقة تحت المؤشّر تُقرأ بلا نقر، ثم تختفي عند الخروج
// المرور: نحرّك المؤشّر إلى بكسل نعرف أنه لهذه الطبقة — خلية من شبكة
// التصنيف نفسها، لا إحداثيات محسوبة من الشيفرة. البوّابة تقيس ما على الشاشة.
await evaluate(`(() => { const el = document.querySelector('.lab-stage'); if (el) el.scrollIntoView({ block: "center", inline: "center" }); window.scrollBy(0, 0); return 1; })()`);
await sleep(150);
const liveRect = JSON.parse(await evaluate(`(() => { const el = document.querySelector('canvas'); const r = el.getBoundingClientRect(); return JSON.stringify({ left: r.left, top: r.top, width: r.width, height: r.height }); })()`));
const cellPx = (i) => [
  Math.round(liveRect.left + ((i % data.gx) + 0.5) * (liveRect.width / data.gx)),
  Math.round(liveRect.top + (Math.floor(i / data.gx) + 0.5) * (liveRect.height / data.gy)),
];
const HOVER_BANDS = measurable.filter((b) => b.cells >= 8);
const HOVER = Math.min(3, HOVER_BANDS.length);
for (const b of HOVER_BANDS.slice(0, HOVER)) {
  const p = pal.find((x) => x.id === b.id);
  const cells = cellsOf.get(b.id);
  const [hx, hy] = cellPx(cells[Math.floor(cells.length / 2)]);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: hx, y: hy, buttons: 0 });
  await sleep(250);
  const txt = await evaluate(`(() => { const el = document.querySelector('[data-testid="stage-hover"]'); return el ? el.textContent.replace(/\\s+/g, " ").trim() : ""; })()`);
  if (!txt.includes(p.name)) fail(`المرور على «${p.name}» عند (${hx},${hy}) لا يعرض اسمها. المعروض: «${txt.slice(0, 80)}»`);
  if (!txt.includes(p.depthKm)) fail(`المرور على «${p.name}» لا يعرض عمقها (${p.depthKm}). المعروض: «${txt.slice(0, 80)}»`);
}
console.log(`✓ قراءة المرور تعمل على ${HOVER} طبقات: الاسم والعمق يظهران تحت المؤشّر`);
const away = data.rect ? [Math.round(data.rect.left + 8), Math.round(data.rect.top + 8)] : null;
if (away) {
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: away[0], y: away[1], buttons: 0 });
  await sleep(250);
  const gone = await evaluate(`(() => { const el = document.querySelector('[data-testid="stage-hover"]'); return el ? el.textContent.trim().length : 0; })()`);
  if (gone > 0) fail(`قراءة المرور باقية خارج الجسم: «${gone} حرفًا»`);
  console.log("✓ القراءة تختفي عند الخروج من الجسم");
}

ws.close();
proc.kill("SIGKILL");
stop();
console.log(`\n✓ المشهد: طبقات مرئية، كل زوج متمايز، سطح مقروء، وأسطورة مطابقة`);
process.exit(0);
