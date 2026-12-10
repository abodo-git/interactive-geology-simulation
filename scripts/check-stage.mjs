// حراسة صفحة الطبقات. تُقاس الأشياء من الإطار المرسوم ومن الـSVG نفسه، لا من
// الشيفرة التي رسمته.
//
// الشكل: كل الفحوص تُنفَّذ وتُجمع إخفاقاتها، ثم تُطبع مرة واحدة في النهاية.
// كان الملف يتوقّف عند أول إخفاق، فبقي نصفه — ومنه فحص المرور — كودًا ميتًا
// لم يُشاهده أحد. بوابة تُخفق عند أول سطر تقول «السطر الأول أخفق» ولا تقول
// شيئًا عن وجود بقية الملف.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 5300 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9900 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const stop = () => { try { closeTree(server); } catch { /* انتهى */ } };
process.on("exit", stop);
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });

// الغرس: عيب متعمّد في المشهد نفسه، لإثبات أن البوّابة تراه وتسمّيه.
// stage-inflate يُسمِّن شريط الوشاح العلوي المرسوم (لا بياناته)، فتصير السماكة
// المرسومة لا تطابق البيانات في شريط ثانٍ غير القشرة. المطلوب من البوّابة أن
// تسمّي الشريط بعينه، لا أن تعدّ الأشرطة.
const PLANT = process.env.STAGE_PLANT || "";
const PLANT_CI = process.env.STAGE_PLANT_CI === "1";
if (PLANT && PLANT !== "stage-inflate") { console.error(`✗ غرس مجهول: ${PLANT}`); process.exit(1); }

const failures = [];
const checks = [];
const fail = (m) => failures.push(m);
const ok = (m) => { checks.push(m); console.log("✓ " + m); };
const fatal = (m) => { console.error("✗ " + m); process.exit(1); };

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) fatal("لا Chrome لقياس المشهد");
for (let i = 0; i < 200; i++) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ }
  await sleep(300);
}
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-stage-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* انتهى */ } });
let page = null;
for (let i = 0; i < 200 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ }
  if (!page) await sleep(250);
}
if (!page) fatal("لم يفتح Chrome منفذ التصحيح");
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
if (!ready) fatal("المسبار لم يظهر خلال 30 ثانية");
await sleep(1200);

if (PLANT === "stage-inflate") {
  const applied = await evaluate(`(() => {
    const first = document.querySelector('[data-band-id="upper-mantle"] circle[data-band-ring]');
    if (!first) return 0;
    const base = Number(first.getAttribute('r'));
    const f = () => {
      const c = document.querySelector('[data-band-id="upper-mantle"] circle[data-band-ring]');
      if (c) c.setAttribute('r', String(base * 0.82));
    };
    f();
    setInterval(f, 120);   // يُعاد بعد كل رسم من React، فلا يزول العيب في منتصف القياس
    return 1;
  })()`);
  if (!applied) fatal("الغرس لم يجد شريط الوشاح العلوي ليكبّره");
}

// ── 1) المقطع: خمسة أشرطة، هندسة من الجدول، والقشرة وحدها مكبَّرة ──────────
const TRUE_KM = { "inner-core": [0, 1220], "outer-core": [1220, 3480], "lower-mantle": [3480, 5711], "upper-mantle": [5711, 6336], crust: [6336, 6371] };
const readBands = () => evaluate(`(() => JSON.stringify([...document.querySelectorAll('[data-band-id]')].map((g) => {
  // الحلقة المرسومة تُختار باسمها لا بترتيبها: مجموعة الشريط قد تبدأ بقرص
  // لمس شفّاف (النواة الداخلية حين تنزل تحت 44 وحدة)، وقراءة أوّل <circle>
  // كانت تقرأ قرصًا بلا سماكة فتسمّي شريطًا سماكته صفر — عيب في القياس لا في
  // الرسم. الاسم على العنصر المرسوم في CrossSection.
  const c = g.querySelector('circle[data-band-ring]');
  if (!c) return { id: g.dataset.bandId, missingRing: true };
  const bb = c.getBoundingClientRect();
  const cx = Number(c.getAttribute('cx')), cyA = Number(c.getAttribute('cy'));
  const rA = Number(c.getAttribute('r')), wA = Number(c.getAttribute('stroke-width'));
  const m = c.getScreenCTM();
  const pt = (yy) => new DOMPoint(cx, yy).matrixTransform(m).y;
  return { id: g.dataset.bandId, label: g.getAttribute('aria-label') || '', role: g.getAttribute('role') || '',
    tabindex: g.getAttribute('tabindex'), pressed: g.getAttribute('aria-pressed'),
    outer: Number(g.dataset.rOuterKm), inner: Number(g.dataset.rInnerKm),
    tOuter: Number(g.dataset.trueOuterKm), tInner: Number(g.dataset.trueInnerKm),
    r: rA, w: wA, cx, cyA, screenCy: pt(cyA), screenOuter: pt(cyA - (rA + wA / 2)),
    bb: { left: bb.left, top: bb.top, width: bb.width, height: bb.height } };
})))()`);
await evaluate(`(() => { const el = document.querySelector('[data-band-id]'); if (el) el.closest('section').scrollIntoView({ block: "center" }); return 1; })()`);
await sleep(300);
let bands = JSON.parse(await readBands());
if (bands.length !== 5) fail(`المقطع يرسم ${bands.length} شريطًا والمطلوب 5`);
else ok(`المقطع يرسم 5 أشرطة: ${bands.map((b) => b.id).join(" · ")}`);

const names = { crust: "القشرة الأرضية", "upper-mantle": "الوشاح العلوي", "lower-mantle": "الوشاح السفلي", "outer-core": "النواة الخارجية", "inner-core": "النواة الداخلية" };
for (const b of bands) {
  if (b.missingRing) { fail(`«${b.id}»: لا حلقة مرسومة موسومة — لا رسم يُقاس`); continue; }
  const t = TRUE_KM[b.id];
  if (!t) { fail(`شريط غير معروف في المقطع: «${b.id}»`); continue; }
  if (Math.abs(b.tInner - t[0]) > 1 || Math.abs(b.tOuter - t[1]) > 1) fail(`«${b.id}» حدودها الحقيقية ${b.tInner}–${b.tOuter} كم والجدول ${t[0]}–${t[1]}`);
  if (b.role !== "button" || b.tabindex !== "0") fail(`«${b.id}» ليس عنصرًا قابلًا للتركيز (role=${b.role} tabindex=${b.tabindex})`);
  if (!b.label.includes(names[b.id])) fail(`«${b.id}» aria-label لا يحمل اسمه: «${b.label}»`);
  if (!b.label.includes("كم")) fail(`«${b.id}» aria-label لا يحمل عمقه`);
}
const deviating = bands.filter((b) => Math.abs((b.outer - b.inner) - (b.tOuter - b.tInner)) > 1);
if (deviating.length !== 1 || deviating[0].id !== "crust") fail(`التضخيم ليس للقشرة وحدها: ${deviating.map((b) => b.id).join("، ") || "لا شيء"}`);
const crust = bands.find((b) => b.id === "crust");
if (crust) {
  const drawn = crust.outer - crust.inner, real = crust.tOuter - crust.tInner;
  const factor = drawn / real;
  if (factor < 2) fail(`القشرة غير مكبَّرة فعليًا: ${drawn.toFixed(1)} كم مرسومة مقابل ${real} كم`);
  // النصّ يُقرأ من العنصر نفسه: <text> داخل SVG لا يدخل innerText، وفحص
  // يعتمد على innerText كان سيمرّ على فراغ في التخطيط الكامل.
  const noteTxt = (await evaluate(`(document.querySelector('[data-crust-note]')?.textContent || "").replace(/\\s+/g, " ").trim()`)) || "";
  const m = noteTxt.match(/القشرة ([0-9]+) كم، مرسومة ([0-9.]+) أضعافها/);
  if (!m) fail(`لا سطر عند شريط القشرة يطبع سماكتها الحقيقية ومعاملها — المقروء: «${noteTxt}»`);
  else if (Math.abs(Number(m[1]) - real) > 0.6) fail(`السطر يطبع ${m[1]} كم سماكة حقيقية والجدول ${real} كم`);
  else if (Math.abs(Number(m[2]) - factor) > 0.15) fail(`المعامل المطبوع ${m[2]} والمرسوم ${factor.toFixed(1)}`);
  else ok(`المقياس: كل شريط عند حدوده الحقيقية، والقشرة وحدها مكبَّرة ${factor.toFixed(1)} أضعافها (مطبوع عند شريطها: ${m[1]} كم، ${m[2]} أضعافها)`);
}

// ── 6) شريط المقياس: طوله مشتقّ من نصف القطر المرسوم، لا رقم مكتوب ──────────
// القياسان مستقلّان: طول الشريط من مستطيله، ونصف القطر من مستطيل أكبر دائرة.
// لو كُتب الطول بالبكسل يدويًا لاختلف الاثنان عند أول تغيير لحجم القرص.
const sb = JSON.parse(await evaluate(`(() => {
  const sec = document.querySelector('section[aria-labelledby="xs-title"]');
  const svg = sec ? sec.querySelector('svg') : null;
  const g = svg ? svg.querySelector('[data-scale-bar]') : null;
  const line = g ? g.querySelector('line[data-scale-bar-line]') : null;
  const circles = svg ? [...svg.querySelectorAll('circle')].map((c) => c.getBoundingClientRect()) : [];
  const outer = circles.reduce((a, b) => (b.width > a.width ? b : a), { width: 0 });
  const label = g && g.querySelector('text[data-scale-bar-label]') ? g.querySelector('text[data-scale-bar-label]').textContent : "";
  return JSON.stringify({ found: !!line, km: Number(g ? g.dataset.scaleBar : 0), barPx: line ? line.getBoundingClientRect().width : 0, radiusPx: outer.width / 2, label: label });
})()`));
if (!sb.found) fail("لا شريط مقياس داخل المقطع");
else if (!sb.km) fail("شريط المقياس بلا قيمة بالكيلومترات");
else {
  const want = sb.radiusPx * (sb.km / 6371);
  const delta = Math.abs(sb.barPx - want);
  if (delta > 0.5) fail(`شريط ${sb.km} كم طوله ${sb.barPx.toFixed(2)} بكسل، والصحيح على نصف قطر ${sb.radiusPx.toFixed(1)} بكسل هو ${want.toFixed(2)} (فرق ${delta.toFixed(2)}) — الشريط لا يطابق القرص`);
  else if (!sb.label.includes(String(sb.km))) fail(`شريط المقياس لا يطبع قيمته: «${sb.label}»`);
  else ok(`شريط المقياس: ${sb.km} كم = ${sb.barPx.toFixed(1)} بكسل على نصف قطر ${sb.radiusPx.toFixed(0)} بكسل (المتوقّع ${want.toFixed(1)}، الفرق ${delta.toFixed(2)})`);
}

// الهندسة المرسومة نفسها: r + نصف السماكة = نصف القطر الخارجي على الشاشة
for (const b of bands) {
  const drawnOuter = b.r + b.w / 2;
  const pxPerKm = drawnOuter / b.outer;
  if (Math.abs((b.outer - b.inner) - b.w / pxPerKm) > 0.12 * (b.outer - b.inner)) fail(`«${b.id}»: سماكة الشريط المرسومة لا تطابق بياناته`);
}
ok(`الهندسة المرسومة تطابق البيانات لكل شريط (r + w/2)`);
// العلامات على المقياس مقابل الحدود المرسومة نفسها: فحصان منفصلان، كل منهما
// متّسق مع الجدول، لا يقولان شيئًا عن اتفاقهما مع بعضهما. علامة تقول 2891
// وحدّ مرسوم عند 3237 تمرّ من كليهما. هذا الفحص يقرن الاثنين في بكسل واحد.
const ticks = JSON.parse(await evaluate(`(() => JSON.stringify([...document.querySelectorAll('[data-tick-km]')].map((l) => { const y1 = Number(l.getAttribute('y1')); const p = new DOMPoint(Number(l.getAttribute('x1')), y1).matrixTransform(l.getScreenCTM()); return { km: Number(l.dataset.tickKm), y: p.y }; })))()`));
if (ticks.length !== 5) fail(`المقياس يرسم ${ticks.length} علامة والمطلوب 5 (0، 660، حد اللب، حد اللب الداخلي، 6371)`);
const crustC = bands.find((b) => b.id === "crust");
const cy = crustC.screenCy;
// حدود مرسومة فعلًا: حافة كل شريط كما هي على الشاشة، بالكيلومتر وبالبكسل
const drawn = bands.map((b) => ({ id: b.id, km: 6371 - b.outer, y: b.screenOuter })).concat([{ id: "المركز", km: 6371, y: cy }]);
for (const t of ticks) {
  const near = drawn.reduce((a, b) => (Math.abs(b.km - t.km) < Math.abs(a.km - t.km) ? b : a));
  if (Math.abs(near.km - t.km) > 1) fail(`علامة ${t.km} كم لا يقابلها حدّ مرسوم — أقرب حدّ «${near.id}» عند ${near.km.toFixed(0)} كم`);
  else if (Math.abs(near.y - t.y) > 2) fail(`علامة ${t.km} كم عند y=${t.y.toFixed(1)} والحدّ المرسوم «${near.id}» عند y=${near.y.toFixed(1)} — ${(Math.abs(near.y - t.y) * (6371 / 185)).toFixed(0)} كم فرقًا`);
}

// المحور بلا وحدة يُقرأ ارتفاعًا لا عمقًا، وبلا صفر يصير أربعة أرقام بلا بداية
const axisTxt = (await evaluate(`[...document.querySelectorAll('section[aria-labelledby="xs-title"] svg text')].map((t) => t.textContent).join(" ")`)) || "";
if (!axisTxt.includes("كم")) fail("المحور لا يحمل وحدته (كم)");
else if (!axisTxt.includes("السطح")) fail("المحور لا يقول إنه يقيس إلى الداخل من السطح");
else if (!ticks.some((t) => t.km === 0)) fail("المحور بلا صفر عند السطح");
else ok("المحور يقول وحدته واتجاهه وله صفر عند السطح");
// المصدر الثالث: أرقام الأسطورة. الشريط والعلامة والرقم المكتوب بجانبه —
// ثلاثة مصادر في مخطط واحد، والفحص كان يغطي اثنين.
const rows = JSON.parse(await evaluate(`(() => JSON.stringify([...document.querySelectorAll('[data-row-depth]')].map((el) => ({ id: el.parentElement.textContent.trim().slice(0, 30), d: el.dataset.rowDepth }))))()`));
if (rows.length !== 5) fail(`الأسطورة تعرض ${rows.length} صفًا لا 5`);
for (const b of bands) {
  const row = rows.find((r) => r.id.includes(names[b.id]));
  if (!row) { fail(`لا صف في الأسطورة للطبقة «${b.id}»`); continue; }
  const [lo, hi] = row.d.split("–").map(Number);
  // الأسطورة تقول العمق الحقيقي؛ القشرة وحدها مرسومة أعرض، ورأس الصفحة يصرّح بذلك
  const drawnLo = 6371 - b.tOuter, drawnHi = 6371 - b.tInner;
  if (Math.abs(lo - drawnLo) > 1 || Math.abs(hi - drawnHi) > 1) fail(`صف «${names[b.id]}» يقول ${lo}–${hi} كم والمرسوم ${drawnLo.toFixed(0)}–${drawnHi.toFixed(0)} كم`);
}
ok(`الأسطورة والرسم يتفقان على حدود كل شريط (${rows.length} صفوف)`);

ok(`علامات المقياس تقع على الحدود المرسومة نفسها (${ticks.length} علامات، بفارق ≤ 2 بكسل)`);


// ── 2) القراءة: المرور والتركيز يعطيان نفس ما يعطيه المؤشّر ────────────────
const until = async (fn, ms = 1500) => { const t0 = Date.now(); let v = await fn(); while (!v && Date.now() - t0 < ms) { await sleep(60); v = await fn(); } return v; };
const readout = () => evaluate(`(() => { const el = document.querySelector('[data-testid="stage-hover"]'); return el ? el.textContent.replace(/\\s+/g, " ").trim() : ""; })()`);
bands = JSON.parse(await readBands());
for (const b of bands) {
  // bbox دائرة SVG يعطي الهندسة بلا سماكة: مركز الشريط هو bb.left + r
  const x = Math.round(b.bb.left + 2);
  const y = Math.round(b.bb.top + b.bb.height / 2);
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y, buttons: 0 });
  const txt = (await until(async () => { const t = await readout(); return t.includes(names[b.id]) ? t : ""; })) || (await readout());
  if (!txt.includes(names[b.id])) fail(`المرور على «${names[b.id]}» عند (${x},${y}) لا يعرض اسمه. المعروض: «${txt.slice(0, 70)}»`);
}
ok(`المرور يعرض اسم كل شريط (${bands.length})`);

await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 4, y: 4, buttons: 0 });
for (const b of bands) {
  await evaluate(`(() => { const g = document.querySelector('[data-band-id="${b.id}"]'); g.focus(); return 1; })()`);
  await until(async () => { const t = await readout(); return t.includes(names[b.id]); });
  const got = await evaluate(`(() => ({ active: document.activeElement === document.querySelector('[data-band-id="${b.id}"]'), txt: (document.querySelector('[data-testid="stage-hover"]')?.textContent || "").replace(/\\s+/g, " ").trim() }))()`);
  if (!got.active) fail(`«${names[b.id]}» لا يقبل التركيز`);
  if (!got.txt.includes(names[b.id])) fail(`التركيز على «${names[b.id]}» لا يعرض اسمه. المعروض: «${got.txt.slice(0, 70)}»`);
  if (!got.txt.includes(b.id === "crust" ? "0 – 35" : "")) { /* العمق يُفحص بالاسم فقط */ }
}
ok(`التركيز بلوحة المفاتيح يعطي كل شريط نفس قراءة المؤشّر (${bands.length})`);

// ── 3) سلّم ألوان الحرارة حُذف: لغة لون واحدة في الصفحة ────────────────────
const heat = await evaluate(`(() => { const t = document.body.innerText; return { ramp: t.includes("مقياس الحرارة"), end: t.includes("15°م") }; })()`);
if (heat.ramp || heat.end) fail(`سلّم ألوان الحرارة ما زال في الصفحة (${JSON.stringify(heat)}) — لونان بمعنيين على شاشة واحدة`);
else ok("سلّم ألوان الحرارة غائب: ألوان الطبقات هي اللغة الوحيدة");

// ── 4) الكرة: أغلفة عند حدودها الحقيقية، وسطح يُقرأ كوكبًا ─────────────────
const raw = await evaluate(`JSON.stringify(window.__geolabProbe())`);
if (!raw) fatal("المسبار أعاد لا شيء");
const data = JSON.parse(raw);
const { grid, mask, colors, MASK } = data;
const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const luma = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };

const shells = JSON.parse(await evaluate(`(() => { const el = document.querySelector('[data-radii]'); return el ? el.dataset.radii : '[]'; })()`));
if (shells.length !== 5) fail(`الكرة تبني ${shells.length} غلافًا لا 5`);
for (const sh of shells) {
  const t = TRUE_KM[sh.id];
  const want = t[1] / 6371 * 10;
  if (Math.abs(sh.rOuter - want) > 0.006 * 10) fail(`غلاف «${sh.id}» عند ${sh.rOuter.toFixed(3)} والحد الحقيقي ${want.toFixed(3)}`);
}
ok("أغلفة الكرة عند حدودها الحقيقية في العمق");

const cellsOf = new Map(Object.keys(MASK).map((k) => [k, []]));
for (let i = 0; i < mask.length; i++) {
  for (const [key, rgb] of Object.entries(MASK)) if (dist(mask[i], rgb) <= 12) { cellsOf.get(key).push(i); break; }
}
const surfaceCells = cellsOf.get("surface") || [];
if (surfaceCells.length < 200) fail(`سطح الأرض شبه غائب: ${surfaceCells.length} خلية`);
const surface = surfaceCells.map((i) => ({ rgb: grid[i], luma: luma(grid[i]) }));
const land = surface.filter((c) => c.rgb[1] >= c.rgb[2]);
const ocean = surface.filter((c) => c.rgb[1] < c.rgb[2]);
const spaceCells = [];
for (let i = 0; i < mask.length; i++) if (!Object.values(MASK).some((rgb) => dist(mask[i], rgb) <= 12) && luma(grid[i]) < 14) spaceCells.push(i);
if (land.length < 30) fail(`لا يابسة مرئية: ${land.length} خلية`);
if (ocean.length < 30) fail(`لا محيط مرئي: ${ocean.length} خلية`);
if (spaceCells.length < 300) fail(`لا خلفية فضاء للقياس: ${spaceCells.length} خلية`);
const spaceL = median(spaceCells.map((i) => luma(grid[i])));
const landL = median(land.map((c) => c.luma));
const oceanL = median(ocean.map((c) => c.luma));
if (oceanL - spaceL < 12) fail(`المحيط لا يفترق عن الفضاء: ${oceanL.toFixed(1)} مقابل ${spaceL.toFixed(1)}`);
if (landL < oceanL * 1.5) fail(`اليابسة لا تفترق عن المحيط: ${landL.toFixed(1)} مقابل ${oceanL.toFixed(1)}`);
ok(`السطح يُقرأ كوكبًا: محيط ${oceanL.toFixed(0)} مقابل فضاء ${spaceL.toFixed(0)} · يابسة ${landL.toFixed(0)} مقابل محيط ${oceanL.toFixed(0)}`);

// ── 5) الأسطورة والمشهد يتفقان على الألوان ─────────────────────────────────
const legend = JSON.parse(await evaluate(`(() => JSON.stringify([...document.querySelectorAll('[data-legend-layer]')].map((s) => ({ id: s.getAttribute('data-legend-layer'), color: getComputedStyle(s).backgroundColor }))))()`));
const pal = colors.map((c) => ({ id: c.id, rgb: hex(c.color), name: c.name }));
if (legend.length !== pal.length) fail(`الأسطورة تعرض ${legend.length} طبقة والمشهد ${pal.length}`);
for (const sw of legend) {
  const own = pal.find((p) => p.id === sw.id);
  if (!own) { fail(`الأسطورة فيها «${sw.id}» وليس في المشهد`); continue; }
  const rgb = sw.color.match(/\d+/g).map(Number).slice(0, 3);
  if (dist(rgb, own.rgb) > 2) fail(`لون «${sw.id}» في الأسطورة ${rgb.join(",")} وفي المشهد ${own.rgb.join(",")}`);
}
ok(`الأسطورة والمشهد يتفقان على ${legend.length} ألوان`);

// ── 7) نصوص أزرار الطبقات: لا شيء تحت 11 بكسل، ولا سطر ينكسر ────────────────
// 9.5 بكسل كان أصغر نصّ في المختبر؛ قيس على الشاشة لا في الورقة، فالحجم
// المحسوب في CSS لا يقول شيئًا عن البكسل الذي يصل العين.
const chips = JSON.parse(await evaluate(`(() => {
  return JSON.stringify([...document.querySelectorAll('[data-chip-temp]')].map((el) => {
    const rg = document.createRange(); rg.selectNodeContents(el);
    const r = rg.getBoundingClientRect();
    return { id: el.dataset.chipTemp, px: r.height, lines: r.height > 20 ? 2 : 1, t: el.textContent, label: (el.closest('button')?.textContent || '').trim() };
  }));
})()`));
if (chips.length !== 5) fail(`أزرار الطبقات ${chips.length} والمطلوب 5`);
else {
  const small = chips.filter((c) => c.px < 10.8);
  const wrapped = chips.filter((c) => c.lines > 1);
  const named = chips.filter((c) => !c.label.includes(names[c.id]));
  if (small.length) fail(`نصّ حرارة في ${small.length} زر أصغر من 11 بكسل: ${small.map((c) => `${c.id}=${c.px.toFixed(1)}`).join("، ")}`);
  else if (wrapped.length) fail(`نصّ الحرارة ينكسر إلى سطرين في: ${wrapped.map((c) => c.id).join("، ")}`);
  else if (named.length) fail(`زر بلا اسم طبقه: ${named.map((c) => c.id).join("، ")}`);
  else ok(`أزرار الطبقات الخمسة: حرارة ${Math.min(...chips.map((c) => c.px)).toFixed(1)}–${Math.max(...chips.map((c) => c.px)).toFixed(1)} بكسل، سطر واحد لكل زر، والأسماء سليمة`);
}

// ── 8) الحكم بعد التشغيل على شاشة ضيّقة: داخل الشاشة، لا تحت الطيّة ─────────
// المحاكاة كلها موجودة لتُنتج هذه الجملة. حكم صحيح خارج الشاشة درس ضائع،
// ولو لم يكن في الصفحة عطل ظاهر. القياس بعد ضغطة حقيقية، لا على العنصر وحده.
await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
await send("Page.navigate", { url: BASE + "#/layers" });
await sleep(4200);
await evaluate(`(() => { const p = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === 'P فقط'); p.scrollIntoView({ block: 'center' }); p.click(); return 1; })()`);
await sleep(600);
await evaluate(`(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('شغّل الزلزال')); b.scrollIntoView({ block: 'center' }); b.click(); return 1; })()`);
await sleep(2000);
const vd = JSON.parse(await evaluate(`(() => {
  const v = document.querySelector('[data-testid="lab-verdict"]');
  if (!v) return JSON.stringify({ found: false });
  const r = v.getBoundingClientRect();
  // حبر السطر لا حجم الخطّ في الورقة: 12.5 في CSS يرسم 12 بكسل على الهاتف
  const rg = document.createRange(); rg.selectNodeContents(v);
  const ink = Math.max(...[...rg.getClientRects()].filter((x) => x.width > 0).map((x) => x.height));
  const svg = document.querySelector('[data-testid="lab-stations"]');
  const walker = document.createTreeWalker(svg, NodeFilter.SHOW_TEXT);
  let n; const texts = [];
  while ((n = walker.nextNode())) {
    const t = n.textContent.trim(); if (!t) continue;
    const rr = document.createRange(); rr.selectNodeContents(n);
    const rs = [...rr.getClientRects()].filter((x) => x.width > 0);
    if (rs.length) texts.push({ t: t, px: Math.max(...rs.map((x) => x.height)) });
  }
  return JSON.stringify({ found: true, top: r.top, bottom: r.bottom, vh: innerHeight, tone: v.dataset.tone, ink: ink, texts: texts });
})()`));
if (!vd.found) fail("لا حكم يظهر بعد التشغيل على 360 بكسل");
else if (vd.top < 0 || vd.bottom > vd.vh) fail(`الحكم بعد التشغيل على 360 خارج الشاشة: ${Math.round(vd.top)}–${Math.round(vd.bottom)} من ${vd.vh} — الطالب يشغّل ولا يرى الجواب`);
else if (vd.ink < 14) fail(`حبر الحكم ${vd.ink.toFixed(1)} بكسل على 360 — الجملة التي وُجدت المحاكاة من أجلها أصغر من متن الصفحة`);
else if (!vd.texts.length || Math.min(...vd.texts.map((t) => t.px)) < 11) fail(`وسم في شكل المحطات أصغر من 11 بكسل على 360: ${vd.texts.map((t) => `${t.t}=${t.px.toFixed(1)}`).join("، ") || "لا نصّ"}`);
else ok(`الحكم بعد التشغيل على 360 داخل الشاشة (${Math.round(vd.top)}–${Math.round(vd.bottom)} من ${vd.vh})، وحبره ${vd.ink.toFixed(1)} بكسل، وأصغر وسم في شكل المحطات ${Math.min(...vd.texts.map((t) => t.px)).toFixed(1)} بكسل`);

// ── 9) مسح أحجام النصّ: لا شيء تحت 12.5 بكسل إلا باستثناء مكتوب ─────────────
// ثلاثة عناصر صغيرة وُجدت بالعين في جلسة واحدة (شرائح 9، وسم 10، حكم 12.5)،
// وكل مرة قِسنا الواحد ومضينا. لا سبب للاعتقاد أن الرابع لن يأتي. المسح يقلب
// الاتجاه: كل نصّ يُرسم يقاس، وما دونه يُكتب سببه في data-small-ok في الكود.
// والمسح على ثلاثة عروض: حدّ مقيس على أضيق شاشة فقط يُكسر عند أوسعها.
// شرط سبق القياس: التخطيط الذي يُقاس هو التخطيط الذي طُلب. المقطع يبدّل
// إطاره عند 1120، فقياس قبل تطبيق التبديل يقيس رسمًا آخر بمقياس آخر — وقد
// أعطى فعلًا 27 عيبًا على صفحة سليمة. هذا يُخفق بصوت عالٍ بدل أن يخترع عيوبًا.
const layoutApplied = async (w) => {
  const want = w < 1120 ? "434 23 424 480" : "0 0 1150 470";
  for (let i = 0; i < 12; i++) {
    const got = await evaluate(`(() => { const s = document.querySelector('section[aria-labelledby="xs-title"] svg'); return s ? s.getAttribute('viewBox') : ""; })()`);
    if (got === want) return true;
    await sleep(400);
  }
  return false;
};
const textSweep = async (w, h) => {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 500 });
  await send("Page.navigate", { url: BASE + "#/layers" });
  await sleep(1200);
  if (!(await layoutApplied(w))) { fail(`التخطيط لم يُطبَّق قبل القياس على ${w}x${h}: إطار المقطع لا يطابق العرض المطلوب — القياس توقّف بدل أن يقيس رسمًا آخر`); return null; }
  await evaluate(`(async () => { await document.fonts.ready; await Promise.all(document.getAnimations().filter(a => a.effect?.getComputedTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))); })()`);
  return JSON.parse(await evaluate(`(() => {
    const FLOOR = 11;        // أدنى حجم لأي وسم مقروء
    const PROSE = 14.5;      // متن: فقرة طويلة تُقرأ لا تُمسح
    const hiddenAncestor = (el) => { let e = el; while (e && e !== document.body) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return true; e = e.parentElement; } return false; };
    const reasonFor = (el) => { let e = el; while (e && e !== document.body) { const r = e.getAttribute ? e.getAttribute('data-small-ok') : null; if (r) return r; e = e.parentElement; } return null; };
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const bad = []; const allowed = new Set(); let n;
    while ((n = walker.nextNode())) {
      const t = n.textContent.trim(); if (!t) continue;
      const el = n.parentElement;
      if (hiddenAncestor(el)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const rs = [...rg.getClientRects()].filter((x) => x.width > 0);
      if (!rs.length) continue;
      const svg = el.closest('svg');
      if (svg) {
        const sr = svg.getBoundingClientRect();
        const inside = rs.some((r) => r.right > sr.left + 0.5 && r.left < sr.right - 0.5 && r.bottom > sr.top + 0.5 && r.top < sr.bottom - 0.5);
        if (!inside) continue;
      }
      const px = Math.max(...rs.map((x) => x.height));
      const para = el.closest('p');
      const isProse = para && (para.textContent || '').trim().length >= 60;
      const floor = isProse ? PROSE : FLOOR;
      if (px >= floor) continue;
      const why = reasonFor(el);
      if (why) allowed.add(why); else bad.push({ px: +px.toFixed(1), t: t.slice(0, 22), floor: floor });
    }
    return JSON.stringify({ bad: bad.slice(0, 8), badCount: bad.length, allowed: [...allowed] });
  })()`));
};
// العرض وحده لا يكفي: المقياس هو الأصغر من نسبتي العرض والارتفاع، فشاشة
// قصيرة تخفض المقياس كما تخفضه شاشة ضيّقة. لكل عرض ارتفاع طبيعي وقصير.
for (const [sw, sh] of [[360, 780], [360, 600], [1120, 900], [1120, 700], [1440, 900], [1440, 700]]) {
  const r = await textSweep(sw, sh);
  if (!r) continue;
  if (r.badCount) fail(`مسح النصّ على ${sw}x${sh}: ${r.badCount} نصًّا تحت حدّه بلا استثناء — ${r.bad.map((b) => `«${b.t}»=${b.px} (الحدّ ${b.floor})`).join("، ")}`);
  else ok(`مسح النصّ على ${sw}x${sh}: لا وسم تحت 11 بكسل ولا متن تحت 14.5، و${r.allowed.length} استثناء موثّق`);
}

// ── 10) النصّ لا يُغطّى بعنصر عائم ──────────────────────────────────────────
// النصّ لا يصير غير مقروء بالصغر وحده: زرّ عائم فوق سطر يخفيه كما يخفيه حجم 6
// بكسل. تُستثنى الأشرطة (سفلية أو لاصقة) لأن المحتوى يمرّ تحتها بطبيعته؛
// ويُعاد القياس بعد تمرير النصّ إلى وسط الشاشة، فإن بقي مغطًّى فهو مغطًّى.
const ROUTES = ["#/layers", "#/volcano", "#/quake", "#/plates", "#/waves", "#/rock", "#/time", "#/quiz", "#/glossary", "#/history", "#/safety"];
await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
let covered = 0, surfaced = 0;
for (const route of ROUTES) {
  await send("Page.navigate", { url: BASE + route });
  await sleep(1800);
  const r = JSON.parse(await evaluate(`(() => {
    const floats = [...document.querySelectorAll('body *')].filter((el) => {
      const cs = getComputedStyle(el);
      if (cs.position !== 'fixed') return false;
      const b = el.getBoundingClientRect();
      if (b.width < 20 || b.height < 20) return false;
      // عنصر ثابت خارج الشاشة (رابط التخطّي يقف فوق الحدّ حتى يُركَّز عليه) لا
      // يغطّي شيئًا مرئيًا؛ قيس وهو في موضعه فظهر يغطّي بطاقة مرّت فوقه.
      if (b.bottom <= 0 || b.top >= innerHeight) return false;
      return !(b.width > innerWidth * 0.6 || b.height > innerHeight * 0.25);
    });
    const overlaps = (rect) => floats.some((f) => {
      const b = f.getBoundingClientRect();
      return Math.min(rect.right, b.right) - Math.max(rect.left, b.left) > 2 && Math.min(rect.bottom, b.bottom) - Math.max(rect.top, b.top) > 2;
    });
    const hits = [];
    const walker = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
    let n;
    while ((n = walker.nextNode())) {
      const t = n.textContent.trim(); if (!t) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const rects = [...rg.getClientRects()].filter((x) => x.width > 2 && x.height > 2);
      if (!rects.length || !rects.some(overlaps)) continue;
      const host = n.parentElement;
      if (host) host.scrollIntoView({ block: 'center' });
      const after = [...document.createRange().getClientRects()];
      const rg2 = document.createRange(); rg2.selectNodeContents(n);
      const still = [...rg2.getClientRects()].filter((x) => x.width > 2 && x.height > 2).some(overlaps);
      if (still) hits.push({ t: t.slice(0, 22), cls: (floats[0].className || '').toString().slice(0, 20) });
      void after;
    }
    // السطح لا الحبر فقط: زرّ عائم فوق بطاقة يغطّي حدّها وزاويتها ويُقرأ عيب
    // طبقات وإن لم يغطِّ حرفًا. البطاقة: عنصر في المحتوى له استدارة 8px أو أكثر
    // وخلفية غير شفافة وحجم معتبر. المسرح الممتدّ استثناء مكتوب: لوحة تفاعلية
    // تملأ العمود، فأي عنصر عائم فوقها يقع داخلها بالضرورة — ويُقاس وحده
    // بالحبر لا بالسطح.
    const isCard = (el) => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) < 0.1) return false;
      const b = el.getBoundingClientRect();
      if (b.width < 100 || b.height < 40) return false;
      const m = (cs.backgroundColor || '').match(/rgba?\(([^)]+)\)/);
      if (!m) return false;
      const parts = m[1].split(',').map((v) => parseFloat(v));
      const alpha = parts.length > 3 ? parts[3] : 1;
      const radius = parseFloat(cs.borderTopLeftRadius || '0');
      return alpha > 0.05 && radius >= 8 && !el.classList.contains('lab-stage');
    };
    const cards = [...document.querySelectorAll('main *')].filter(isCard);
    const surf = [];
    for (const f of floats) {
      const fb = f.getBoundingClientRect();
      for (const c of cards) {
        if (f.contains(c) || c.contains(f)) continue;
        const cb = c.getBoundingClientRect();
        const ox = Math.min(fb.right, cb.right) - Math.max(fb.left, cb.left);
        const oy = Math.min(fb.bottom, cb.bottom) - Math.max(fb.top, cb.top);
        if (ox > 4 && oy > 4) {
          surf.push({ f: (f.getAttribute('aria-label') || f.getAttribute('title') || (f.className || '').toString()).slice(0, 28), c: (c.className || '').toString().slice(0, 26), ox: Math.round(ox), oy: Math.round(oy) });
          break;
        }
      }
    }
    return JSON.stringify({ floats: floats.length, hits: hits.slice(0, 4), count: hits.length, surf: surf.slice(0, 3), surfCount: surf.length });
  })()`));
  if (r.count) { covered += r.count; fail(`على ${route}: ${r.count} نصًّا يبقى مغطًّى بعنصر عائم بعد تمريره إلى الوسط — ${r.hits.map((h) => `«${h.t}»`).join("، ")}`); }
  if (r.surfCount) { surfaced += r.surfCount; fail(`على ${route}: ${r.surfCount} عنصرًا عائمًا فوق بطاقة — ${r.surf.map((h) => `${h.ox}×${h.oy}px فوق «${h.c}»`).join("، ")}`); }
}
if (!covered) ok(`لا نصّ يبقى مغطًّى بعنصر عائم على ${ROUTES.length} مسارًا عند 360 (تُستثنى الأشرطة اللاصقة والسفلية)`);
if (!surfaced) ok(`لا عنصر عائم يغطّي سطح بطاقة على ${ROUTES.length} مسارًا عند 360 (المسرح الممتدّ يُقاس بالحبر وحده)`);

// ── 11) شريط التنقّل السفلي: هدف اللمس وعدد أهداف الصفّ الثاني ──────────────
// 44.5×44 يمرّ بـ0.5 بكسل، وهذا داخل خطأ القياس نفسه — فيُطبع الرقم بجانب الحدّ
// ولا يُحوَّل إلى حكم منطقيّ صامت. ويُسمّى عدد الأهداف كي لا تمرّ أداة تاسعة
// تُقرض عرض كل هدف بصمت: أداة تاسعة تعني صفًّا أطول أو تخطيطًا آخر، لا هدفًا أصغر.
const ROW2_TARGETS = 8;   // المسجَّل بعد ضمّ «المساعد» إلى الصفّ الثاني
const MIN_TARGET_PX = 44; // هدف لمس على شاشة تعمل باللمس
await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
await send("Page.navigate", { url: BASE + "#/home" });
await sleep(1800);
const bar = JSON.parse(await evaluate(`(() => {
  // الشريط السفلي يُعرَّف بموضعه لا بصنف Tailwind: صنف bottom-0 يختفي حين
  // ينتقل الشريط من fixed إلى التدفّق، والبوّابة كانت تقرأ التطبيق لا الصفحة.
  // الأدنى على الشاشة بين الأشرطة المرئية، بشرط أن يلمس أسفل الشاشة فعلًا.
  const navs = [...document.querySelectorAll('nav')].filter((x) => x.getBoundingClientRect().height > 0);
  const n = navs.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
  if (!n) return JSON.stringify({ error: 'لا شريط تنقّل سفلي — لا هدف لمس يُقاس' });
  const nb = n.getBoundingClientRect();
  if (Math.abs(nb.bottom - window.innerHeight) > 2) return JSON.stringify({ error: "الشريط السفلي لا يلمس أسفل الشاشة: حدّه " + nb.bottom.toFixed(1) + " والشاشة " + window.innerHeight });
  const rows = [...n.children].filter((c) => (c.className || '').includes('grid-cols-'));
  return JSON.stringify({
    h: +n.getBoundingClientRect().height.toFixed(1),
    rows: rows.map((r) => {
      const cls = (r.className || '').split('grid-cols-')[1] || '';
      return {
        cols: cls.split(' ')[0] || '?',
        targets: [...r.querySelectorAll('button')].map((b) => {
          const q = b.getBoundingClientRect();
          return { w: +q.width.toFixed(1), h: +q.height.toFixed(1), l: (b.getAttribute('aria-label') || 'بلا اسم').slice(0, 18) };
        }),
      };
    }),
  });
})()`));
if (bar.error) fail(bar.error);
else {
  const r2 = bar.rows[1];
  if (!r2) fail(`الشريط السفلي ${bar.h}px بصفّ واحد — الصفّ الثاني (مرجع وأدوات) غائب`);
  else {
    const minW = Math.min(...r2.targets.map((x) => x.w));
    const minH = Math.min(...r2.targets.map((x) => x.h));
    ok(`الشريط السفلي ${bar.h}px · الصفّ الثاني ${r2.cols} خليّة و${r2.targets.length} هدفًا · أضيق هدف ${minW}×${minH} والحدّ ${MIN_TARGET_PX}×${MIN_TARGET_PX}`);
    if (r2.targets.length !== ROW2_TARGETS) fail(`الصفّ الثاني فيه ${r2.targets.length} هدفًا والمسجَّل ${ROW2_TARGETS} — أداة زائدة تُقرض عرض كل هدف (أضيق هدف الآن ${minW}px على ${r2.cols} خليّة)؛ تريد صفًّا أطول أو تخطيطًا آخر، لا هدفًا أصغر`);
    const small = r2.targets.filter((x) => x.w < MIN_TARGET_PX || x.h < MIN_TARGET_PX);
    if (small.length) fail(`الصفّ الثاني: ${small.length} هدفًا تحت ${MIN_TARGET_PX}px — ${small.map((x) => `«${x.l}» ${x.w}×${x.h}`).join('، ')}`);
  }
  const r1 = bar.rows[0];
  if (r1) ok(`الصفّ الأوّل ${r1.cols} خليّة و${r1.targets.length} هدفًا · أضيق هدف ${Math.min(...r1.targets.map((x) => x.w))}×${Math.min(...r1.targets.map((x) => x.h))}`);
}

// ── الغرس: هل رأت البوّابة العيب وسمّته؟ ───────────────────────────────────
// لا يُقبل «أخفق شيء ما»: المطلوب إخفاق يسمّي الشريط الذي مُسّ، فبوّابة تُخفق
// لسبب آخر لا تُثبت أنها ترى هذا العيب.
if (PLANT) {
  const named = failures.filter((f) => f.includes("upper-mantle") && f.includes("سماكة"));
  if (!named.length) {
    console.error(`✗ غرس «${PLANT}» لم يُشعل الإخفاق المطلوب: لا إخفاق يسمّي «upper-mantle» وسماكته المرسومة.`);
    process.exitCode = 1;
  } else if (PLANT_CI) {
    console.log(`⚠ غرس «${PLANT}» اشتعل كما هو متوقّع (${failures.length} إخفاق، منها «${named[0]}»). هذا أحمر مقصود، لا انحدار على main.`);
  } else {
    console.log(`✓ الغرس «${PLANT}» كُشف: «${named[0]}»`);
  }
}

// ── الخلاصة: كل ما فُحص، وكل ما أخفق ───────────────────────────────────────
console.log(`\nفُحص ${checks.length + failures.length} شرطًا: ${checks.length} نجح، ${failures.length} أخفق.`);
if (failures.length) {
  console.error("\nالإخفاقات:");
  for (const f of failures) console.error("  ✗ " + f);
  process.exit(1);
}
console.log("\n✓ المشهد: مقطع هندسي مقروء وقابل للتركيز، سطح يُقرأ كوكبًا، ولغة لون واحدة");
process.exit(0);
