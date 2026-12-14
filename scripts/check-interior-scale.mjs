// بوّابة مقياس InteriorLab: هل الرسم هو النسبة التي في النموذج؟
//
// السؤال: الطبقات مرسومة بـ r/6368 من نصف قطر الشكل. المتدرّب يقرأ الدوائر نسبةً؛
// فإن انحرفت (ثابت مكتوب بيد، أو مقاس يشوّه) رأى نسبة ليست في النموذج ولا يعرف.
// وكان القياس يدويًّا لمرة (البند 21)؛ هذه البوّابة تجعله حكمًا.
//
// ما تقيسه: (1) نسبة نصف قطر حد اللب والوشاح وحد اللب الداخلي إلى الدائرة الخارجية
// من مستطيلاتها المرسومة، مقابل (6371 − العمق)/6368 محسوبةً هنا من الثوابت المنشورة
// لا من الشيفرة؛ (2) أن الدوائر دوائر (العرض = الارتفاع)؛ (3) رؤوس خطوط الأشعّة:
// بدايتها ونهايتها على السطح (نسبة 1) ولا تخرج من القرص، وأن شعاعًا يعبر حد اللب
// في الوضع الافتراضي؛ (4) أن النسبة ثابتة على ثلاثة عروض (التكبير).
// التسامح 1%. العروض 360 و1280 و1920، ووضعان للمنزلقين.
// ما لا تقيسه: تكبير المتصفح (Ctrl +)، وصحّة مسار الشعاع الفيزيائي نفسه (هذا للمقياس).
// النباتات تُشغَّل في كل تشغيل: دائرة حد اللب أكبر بـ3%، وتشويه المقاس بـ
// preserveAspectRatio=none، وأشعّة بمقياس أكبر بـ5%. نبات لا يراه الحكم يُسقط البوّابة.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 6200 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9800 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });

// الثوابت المنشورة، مكتوبة هنا لا مستوردة من الشيفرة: الحساب المتوقّع يجب ألّا
// يمرّ بالدالة التي يحرسها. 6371 نصف قطر الأرض المتوسط (العمق يُقاس منه)، و6368
// سطح PREM بعد استبعاد طبقة المحيط (3 كم): هي المقام الذي ترسم به الشيفرة.
const R_EARTH = 6371, R_SURFACE = 6368;
const TOL = 0.01; // 1%
const SIZES = [{ w: 360, h: 780, mobile: true }, { w: 1280, h: 800, mobile: false }, { w: 1920, h: 1000, mobile: false }];
// وضعان للمنزلقين: الافتراضي، ووضع بعيد عنه في الاتجاهين.
const SETTINGS = [{ cmb: 2890, icb: 5150 }, { cmb: 3200, icb: 4900 }];

const failures = [];
const lines = [];
const fail = (m) => failures.push(m);

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-iscale-${process.pid}`, "about:blank"], { stdio: "ignore" });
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


const mount = async () => {
  for (let i = 0; i < 100; i++) {
    if (await ev(`document.querySelector('main')?.dataset.page === 'layers' && !!document.querySelector('[data-testid=lab-stations]')`)) return true;
    await sleep(150);
  }
  return false;
};
const setSliders = (cmb, icb) => ev(`(() => {
  const xs = [...document.querySelectorAll('input[type=range]')];
  const c = xs.find((x) => x.min === '2700'), i = xs.find((x) => x.min === '4900');
  if (!c || !i) return false;
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
  for (const [x, v] of [[c, ${cmb}], [i, ${icb}]]) { set.call(x, String(v)); x.dispatchEvent(new Event('input', { bubbles: true })); x.dispatchEvent(new Event('change', { bubbles: true })); }
  return c.value + '/' + i.value;
})()`);
// القياس: أنصاف أقطار الدوائر الثلاث من مستطيلاتها المرسومة (عرضًا وارتفاعًا، فالتشويه
// يظهر في الفرق بينهما)، ثم رؤوس كل خط شعاع بنصف قطره من مركز الدائرة الخارجية
// بوحدات الـsvg مقسومًا على نصف قطر الخارجية: رقم بلا وحدة لا يتأثر بالمقاس.
const MEASURE = `(() => {
  const svg = document.querySelector('[data-testid=lab-stations]');
  if (!svg) return null;
  const cs = [...svg.querySelectorAll(':scope > circle')].slice(0, 3);
  const rects = cs.map((e) => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  const o = cs[0];
  const cx = +o.getAttribute('cx'), cy = +o.getAttribute('cy'), R = +o.getAttribute('r');
  const rays = [...svg.querySelectorAll(':scope > g > polyline')].map((p) => {
    const pts = p.getAttribute('points').trim().split(/\\s+/).map((s) => s.split(',').map(Number));
    const rr = pts.map(([x, y]) => Math.hypot(x - cx, y - cy) / R);
    return { n: pts.length, first: rr[0], last: rr[rr.length - 1], min: Math.min(...rr), max: Math.max(...rr), minx: Math.min(...pts.map((q) => q[0])), maxx: Math.max(...pts.map((q) => q[0])) };
  });
  const sr = svg.getBoundingClientRect();
  return JSON.stringify({ rects, rays, svgW: sr.width, svgH: sr.height, cx });
})()`;

const verdict = (m, cmb, icb) => {
  const errs = []; let worst = 0;
  const [ro, rc, ri] = m.rects;
  const aspect = Math.max(...m.rects.map((r) => Math.abs(r.w / r.h - 1)));
  if (aspect > TOL) errs.push(`الدوائر لم تعد دوائر: أكبر انحراف في نسبة العرض إلى الارتفاع ${(aspect * 100).toFixed(2)}%`);
  const exp = [[(R_EARTH - cmb) / R_SURFACE, rc.w / ro.w, "حد اللب والوشاح"], [(R_EARTH - icb) / R_SURFACE, ri.w / ro.w, "حد اللب الداخلي"]];
  for (const [e, got, name] of exp) {
    const d = Math.abs(got / e - 1); worst = Math.max(worst, d);
    if (d > TOL) errs.push(`${name}: النسبة المرسومة ${got.toFixed(4)} والمتوقّعة ${e.toFixed(4)} — فرق ${(d * 100).toFixed(2)}% (الحدّ ${TOL * 100}%)`);
  }
  const eCmb = exp[0][0];
  let rayWorst = 0, throughCore = 0;
  for (const r of m.rays) {
    // الشعاع يبدأ وينتهي على السطح، ولا يخرج منه، ويبقى داخل القرص.
    for (const [k, v] of [["بدايته", r.first], ["نهايته", r.last]]) { const d = Math.abs(v - 1); rayWorst = Math.max(rayWorst, d); if (d > TOL) errs.push(`شعاع ${k} عند ${v.toFixed(3)} من نصف القطر لا 1`); }
    if (r.max > 1 + TOL) errs.push(`شعاع يخرج من القرص: أقصى بعد ${r.max.toFixed(3)}`);
    if (r.min < eCmb * (1 - TOL)) throughCore++;
  }
  return { errs, worst, rayWorst, throughCore, aspect };
};

const out = []; let cases = 0, circles = 0, raysN = 0, worstAll = 0, rayWorstAll = 0;
const widths = new Map();
for (const size of SIZES) {
  await send("Emulation.setDeviceMetricsOverride", { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: size.mobile });
  await send("Page.navigate", { url: "about:blank" }); await sleep(120);
  await send("Page.navigate", { url: BASE + "?iscale=" + size.w + "#/layers" });
  if (!(await mount())) { failures.push(`${size.w}: المختبر لم يُركَّب`); continue; }
  for (const s of SETTINGS) {
    const sv = await setSliders(s.cmb, s.icb);
    if (sv !== `${s.cmb}/${s.icb}`) { failures.push(`${size.w}: المنزلقان لم يأخذا ${s.cmb}/${s.icb} (قرآ ${sv})`); continue; }
    await sleep(400);
    const raw = await ev(MEASURE); if (!raw) { failures.push(`${size.w}: لا svg`); continue; }
    const m = JSON.parse(raw);
    const v = verdict(m, s.cmb, s.icb);
    cases++; circles += 3; raysN += m.rays.length; worstAll = Math.max(worstAll, v.worst); rayWorstAll = Math.max(rayWorstAll, v.rayWorst);
    if (!m.rays.length) failures.push(`${size.w} ${s.cmb}/${s.icb}: لا أشعّة مرسومة — فحص بلا مادة`);
    if (s.cmb === 2890 && v.throughCore === 0) failures.push(`${size.w} الافتراضي: لا شعاع يعبر حد اللب — الأشعّة لا تصل النواة`);
    for (const e of v.errs) failures.push(`${size.w} ${s.cmb}/${s.icb}: ${e}`);
    const key = `${s.cmb}/${s.icb}`; const ratio = m.rects[1].w / m.rects[0].w;
    if (!widths.has(key)) widths.set(key, []); widths.get(key).push([size.w, ratio]);
    out.push(`  ${size.w} · svg ${m.svgW.toFixed(0)}×${m.svgH.toFixed(0)} · ${key} · حد اللب ${(m.rects[1].w / m.rects[0].w).toFixed(4)} (متوقّع ${((R_EARTH - s.cmb) / R_SURFACE).toFixed(4)}) · الداخلي ${(m.rects[2].w / m.rects[0].w).toFixed(4)} (متوقّع ${((R_EARTH - s.icb) / R_SURFACE).toFixed(4)}) · ${m.rays.length} خط شعاع (يعبر النواة ${v.throughCore})`);
  }
}
// التكبير: النسبة نفسها على العروض الثلاثة.
for (const [key, arr] of widths) {
  const base = arr[0][1];
  for (const [w, r] of arr) if (Math.abs(r / base - 1) > TOL) failures.push(`${key}: النسبة ${r.toFixed(4)} عند ${w} تخالف ${base.toFixed(4)} عند ${arr[0][0]} — تغيير المقاس شوّه النسبة`);
}

// النباتان، بعد القياس النظيف: كل منهما يُفسد شيئًا بعينه ويجب أن يراه الحكم.
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
await send("Page.navigate", { url: "about:blank" }); await sleep(120);
await send("Page.navigate", { url: BASE + "?iscale=plant#/layers" });
if (!(await mount())) { console.error("✗ النبات: المختبر لم يُركَّب"); process.exit(1); }
await setSliders(2890, 5150); await sleep(400);
// نبات 1: دائرة حد اللب أكبر بـ3% (فرق نسبة).
await ev(`(() => { const c = document.querySelectorAll('[data-testid=lab-stations] > circle')[1]; c.setAttribute('r', String(+c.getAttribute('r') * 1.03)); })()`);
const p1 = verdict(JSON.parse(await ev(MEASURE)), 2890, 5150);
// نبات 2: تشويه المقاس: preserveAspectRatio=none في صندوق غير مربّع.
await ev(`(() => { const s = document.querySelector('[data-testid=lab-stations]'); s.setAttribute('preserveAspectRatio', 'none'); s.style.height = '200px'; s.style.maxWidth = '330px'; })()`);
const p2 = verdict(JSON.parse(await ev(MEASURE)), 2890, 5150);
await ev(`(() => { const s = document.querySelector('[data-testid=lab-stations]'); s.removeAttribute('preserveAspectRatio'); s.style.height = ''; })()`);
// نبات 3: أشعّة بمقياس أكبر بـ5% حول المركز (كأن دالة الرسم انحرفت): طرفها يخرج من السطح.
await ev(`(() => { const s = document.querySelector('[data-testid=lab-stations]'); const o = s.querySelector(':scope > circle'); const cx = +o.getAttribute('cx'), cy = +o.getAttribute('cy'); const p = s.querySelector(':scope > g > polyline'); p.setAttribute('points', p.getAttribute('points').trim().split(/\\s+/).map((q) => { const [x, y] = q.split(',').map(Number); return (cx + (x - cx) * 1.05) + ',' + (cy + (y - cy) * 1.05); }).join(' ')); })()`);
const p3 = verdict(JSON.parse(await ev(MEASURE)), 2890, 5150);
console.log(`PLANT iscale-ratio: حد اللب +3% ← فرق ${(p1.worst * 100).toFixed(2)}% و${p1.errs.length} إخفاقًا`);
console.log(`PLANT iscale-rays: أشعّة بمقياس +5% ← ${p3.errs.length} إخفاقًا (أكبر انحراف لطرف ${(p3.rayWorst * 100).toFixed(2)}%)`);
console.log(`PLANT iscale-aspect: preserveAspectRatio=none في 200px ← انحراف ${(p2.aspect * 100).toFixed(1)}% و${p2.errs.length} إخفاقًا`);
if (!p1.errs.some((e) => e.includes("حد اللب والوشاح"))) { console.error("✗ نبات النسبة لم يُرَ: الحكم لا يلتقط دائرة أكبر بـ3%"); process.exit(1); }
if (!p3.errs.some((e) => e.includes("شعاع"))) { console.error("✗ نبات الأشعّة لم يُرَ: الحكم لا يلتقط أشعّة بمقياس +5%"); process.exit(1); }
if (!p2.errs.some((e) => e.includes("لم تعد دوائر"))) { console.error("✗ نبات التشويه لم يُرَ: الحكم لا يلتقط دوائر صارت أقراصًا"); process.exit(1); }

if (failures.length) {
  console.error(`✗ مقياس InteriorLab: ${failures.length} إخفاق`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(out.join("\n"));
console.log(`✓ مقياس InteriorLab: ${cases} حالة (${SIZES.length} عروض × ${SETTINGS.length} وضعين)، ${circles} دائرة و${raysN} خط شعاع؛ أكبر فرق نسبة ${(worstAll * 100).toFixed(3)}% وأكبر انحراف لطرف شعاع ${(rayWorstAll * 100).toFixed(3)}% (الحدّ ${TOL * 100}%)؛ النسب ثابتة على العروض؛ ونباتاتها (دائرة +3%، تشويه المقاس، أشعّة +5%) أثبتا أن الحكم يراهما`);
process.exit(0);
