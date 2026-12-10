// بوّابة قرص النقر: هل اللمسة على الفراغ تُبقي الفراغ فراغًا، وهل كل صفيحة تُنقر؟
//
// العيب الذي وُلدت منه: `TAP_RADIUS_PX = 26` كان معلنًا ومصدَّرًا إلى
// `window.__plateTapRadius`، والتعليق يقول إن الهدف قرص 26 بكسل — و`pick` لم يكن
// يطبّقه: يأخذ أقرب مركز صفيحة ظاهرة مهما بلغ بعده. فنقرة في زاوية القماش، على
// بعد أكثر من 150 بكسل من أي مركز، كانت تسمّي صفيحة. وبوّابة كانت تقرأ الثابت
// المصدَّر فتمرّ. فلا يُقاس هنا ثابت: تُقاس النقرة.
//
// والسؤال الثاني لا يُترك للثاني: قرصٌ صحيح قد يجعل صفيحة غير قابلة للنقر إن
// تقاربت مراسيها، فقياسٌ يمنع النقر على الفراغ بلا قياسٍ يقابل يمنع النقر على
// الصفيحة نفسها. لذلك تُنقر مرساة كل صفيحة ظاهرة عند أربع وضعيات، ويُطلب أن
// تُسمّى الصفائح الاثنتا عشرة كلها من النقر وحده.
//
// النبات: مستمع نقر على القماش يضبط القائمة على «caribbean» عند أي نقرة — أي
// يعيد سلوك ما قبل الإصلاح (نقرة في أي مكان تسمّي صفيحة). يجب أن تُقرأ الزاوية
// «caribbean» بعد «لا شيء»، وإلا فالبوّابة لا ترى ما وُجدت لتراه.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 6150 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9750 + Math.floor(Math.random() * 90);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });

const PLATES_TOTAL = 12;
// شريحتان: هذا المسبار لا يسع نافذة أمر واحدة (120 ثانية)، فالقاعدة نفسها
// التي كُتبت لـcheck:text-layout تنطبق هنا — شريحتان بحدّين، لا قتل صامت.
const PHASE = process.env.TAPRAD_PHASE || "empty";
// جولات لا وضعيات مسماة: السحب يحرّك الكرة بزاوية غير دقيقة، فمطاردة زاوية
// بعينها قياسٌ يفشل لأجل أداة القياس لا لأجل الصفحة. أربع جولات بزحزحة 80 بكسل
// (≈132 درجة) تغطّي الكرة، والمطلوب أن تُسمّى الصفائح الاثنتا عشرة بينها.
const ROUNDS = PHASE === "reach" ? [0, 80, 80, 80] : [0, 0];
const PLANT_ID = "caribbean";
const failures = [];
const lines = [];
const fail = (m) => failures.push(m);

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-taprad-${process.pid}`, "about:blank"], { stdio: "ignore" });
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

for (let i = 0; i < 80; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* يبدأ */ } await sleep(250); }
await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });
await send("Page.navigate", { url: `${BASE}#/plates` });
for (let i = 0; i < 60; i++) {
  if (await ev(`!!document.querySelector('canvas') && typeof window.__plateAnchors === 'function'`)) break;
  await sleep(250);
}
await ev(`(async () => { await document.fonts.ready; return 1; })()`);
await sleep(1200);

// الدوران التلقائي يُطفأ بزرّه قبل أي قياس: الكرة تدور، فالمراسي تُقرأ في لحظة
// وتُنقر في أخرى — قِيس ذلك: مرساة «cocos» عند (160,146) ثم عند (251,91) في
// التشغيل نفسه، فسُمّيت صفيحة جارة وسُجّل عيبًا في المنتج وهو عيب في الشاهد.
const spinOff = await ev(`(() => { const b = [...document.querySelectorAll("button")].find((x) => /دوران/.test(x.textContent || "")); if (!b) return "none"; b.click(); return "clicked"; })()`);
await sleep(800);
console.log(`· زرّ الدوران: ${spinOff}`);
const poseOf = async () => Math.round((await ev(`window.__platePose()`)) * 10) / 10;
const sel = async () => ev(`(() => { const s = document.querySelector('select[data-plate-select]'); return s ? s.value : 'none'; })()`);
const click = async (x, y) => {
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: Math.round(x), y: Math.round(y), button: "left", buttons: 1, clickCount: 1 });
  await sleep(50);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: Math.round(x), y: Math.round(y), button: "left", buttons: 0, clickCount: 1 });
  await sleep(260);
  return sel();
};
const box = JSON.parse(await ev(`(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y, w: r.width, h: r.height }); })()`));
// المراسي لا تُقرأ إلا إذا تطابقت قراءتان متتاليتان: المشهد يدور في السكون
// (قِيس: 0.45 درجة كل 600ms قبل إطفاء الدوران، و0.0 بعده). قراءة واحدة قد تقع
// في وضعية والنقرة في أخرى — وهذا ما جعل مرساة «cocos» تُقاس عند (160,146)
// وتُنقر عند (251,91).
const anchorsRaw = async () => JSON.parse(await ev(`JSON.stringify(window.__plateAnchors().map((a) => ({ id: a.p.id, name: a.p.name, x: a.x, y: a.y, facing: a.facing })))`));
// «قراءتان متطابقتان» تُقاس بالمسافة لا بتساوي الأعداد العشرية: تخميد OrbitControls
// يترك حركة تتلاشى ولا تنعدم، فمطابقة JSON حرفيًّا تنتظر أبدًا. الشرط: ألّا يتحرّك
// أي مرساة أكثر من 0.05 بكسل بين قراءتين، وأن تبقى الوضعية كما هي.
const STABLE_PX = 0.05;
const anchors = async () => {
  let prev = await anchorsRaw();
  for (let i = 0; i < 30; i++) {
    await sleep(220);
    const next = await anchorsRaw();
    let move = 0;
    for (const a of prev) {
      const b = next.find((z) => z.id === a.id);
      if (b) move = Math.max(move, Math.hypot(b.x - a.x, b.y - a.y));
    }
    if (move < STABLE_PX) return next;
    prev = next;
  }
  fail(`المراسي لم تستقرّ: آخر حركة أكبر من ${STABLE_PX} بكسل بين قراءتين — لا يُنقر على مشهد يتحرّك`);
  return prev;
};
// لا `__plateSetPose` هنا: الحتمية يجب أن تكون قابلة للوصول بيد إنسان — زرّ
// يوقف الدوران، ثم سحب يدوّر الكرة. خطّاف يثبّت وضعية يُثبت حالة لا يصلها مستخدم.
const drag = async (dx) => {
  const cy = Math.round(box.y + box.h / 2), x0 = Math.round(box.x + box.w / 2);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: x0, y: cy, button: "left", buttons: 1, clickCount: 1 });
  await sleep(30);
  for (let i = 1; i <= 6; i++) {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: Math.round(x0 + (dx * i) / 6), y: cy, button: "left", buttons: 1 });
    await sleep(40);
  }
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: Math.round(x0 + dx), y: cy, button: "left", buttons: 0, clickCount: 1 });
  await sleep(500);
};
const DEG_PER_PX = 33 / 20;   // قِيس في سلسلة السحب: 20 بكسل ≈ 33 درجة
const gotoPose = async (target) => {
  for (let i = 0; i < 10; i++) {
    const p = await poseOf();
    const d = ((target - p + 540) % 360) - 180;
    if (Math.abs(d) < 8) return p;
    await drag(Math.max(-260, Math.min(260, Math.round(d / DEG_PER_PX))));
  }
  return await poseOf();
};
const setSelect = async (v) => ev(`(() => {
  const s = document.querySelector('select[data-plate-select]');
  if (!s) return 'no-select';
  // React يتتبّع القيمة بنفسه: الإسناد المباشر يُرى «بلا تغيير» فيُبتلع الحدث.
  // فبالمُعيّن الأصلي على النموذج، ثم حدث change.
  const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
  setter.call(s, ${JSON.stringify(v)});
  s.dispatchEvent(new Event('change', { bubbles: true }));
  return s.value;
})()`);
const clearSel = async () => {
  let v = await sel();
  if (!v) return "";
  const a = (await anchors()).find((x) => x.id === v);
  if (a) await click(box.x + a.x, box.y + a.y);   // النقر على الصفيحة نفسها يلغي الاختيار
  v = await sel();
  if (v) v = await setSelect("");
  await sleep(250);
  const left = await sel();
  if (left) fail(`تعذّر إلغاء الاختيار: بقي «${left}» — قياس على اختيار قديم لا يُقرأ`);
  return left;
};

// 1) الفراغ لا يغيّر الاختيار: تُختار أولًا أبعد صفيحة عن النقطة (فتُثبت الحالة)،
// ثم تُنقر النقطة. لو سمّت النقرة صفيحة أخرى — أو أي صفيحة — تغيّر الاختيار
// فقُرئ إخفاقًا. لا يُقاس «بقي فارغًا» لأن `choose(null)` لا يمسح اختيارًا سابقًا،
// فقياسٌ على فراغٍ سابق يقيس الصدفة لا القاعدة.
// اختيار صفيحة بعينها. النقر على الصفيحة المختارة نفسها يُلغي الاختيار (توجّل
// مقصود في choose)، فنقرة ثانية على المرساة نفسها تمسح لا تُثبت — وهذا هو ما
// جعل أول تشغيل يقرأ «11 من 12» و«تعذّر تثبيت pacific»: كلتاهما توجّل، لا عيب.
const insideCanvas = (x, y) => x >= box.x + 1 && x <= box.x + box.w - 1 && y >= box.y + 1 && y <= box.y + box.h - 1;
const ensureSelected = async (id, facingIn) => {
  // المراسي تُقرأ طازجة عند كل نقرة: قِيست مرة واحدة في تشغيل أوّل فتحوّلت مواضعها
  // بعشرات البكسلات بين القراءة والنقر، فسُمّيت صفيحة جارة بدل المقصودة.
  const facing = facingIn || (await anchors()).filter((x) => x.facing && insideCanvas(box.x + x.x, box.y + x.y));
  const v = await sel();
  if (v === id) return id;
  if (v) {
    const cur = facing.find((a) => a.id === v);
    if (cur) await click(box.x + cur.x, box.y + cur.y);   // ألغِ الحالي أولًا
  }
  const a = facing.find((x) => x.id === id);
  if (!a) return null;
  return await click(box.x + a.x, box.y + a.y);
};
let emptyTested = 0, skippedPoints = 0;
if (PHASE === "empty") for (const step of ROUNDS) {
  if (step) await drag(step);
  const pose = Math.round(await poseOf());
  const facing = (await anchors()).filter((a) => a.facing && insideCanvas(box.x + a.x, box.y + a.y));
  const pts = [
    { x: box.x + 4, y: box.y + 4, label: "زاوية عليا" },
    { x: box.x + box.w - 4, y: box.y + 4, label: "زاوية عليا-يمين" },
    { x: box.x + 4, y: box.y + box.h - 4, label: "زاوية سفلى" },
    { x: box.x + box.w - 4, y: box.y + box.h - 4, label: "زاوية سفلى-يمين" },
    { x: box.x + box.w / 2, y: box.y + box.h / 2, label: "مركز القماش" },
  ];
  for (const p of pts) {
    // المراسي طازجة عند لحظة النقر: قِيست في تشغيل أوّل فكانت النقطة «الفارغة»
    // على 37 بكسل من مرساة عند القراءة وعلى أقلّ من 26 عند النقر، فسُمّيت صفيحة
    // وسُجّل ذلك عيبًا في المنتج وهو عيب في الشاهد.
    const fresh = (await anchors()).filter((a) => a.facing && insideCanvas(box.x + a.x, box.y + a.y));
    const sorted = fresh.map((a) => ({ ...a, d: Math.hypot(box.x + a.x - p.x, box.y + a.y - p.y) })).sort((a, b) => b.d - a.d);
    const far = sorted[0];
    if (!far) { fail(`وضعية ${pose}: لا صفيحة ظاهرة داخل القماش — لا شيء يُثبت الحالة قبل النقر`); continue; }
    const farD = far.d;
    const nearD = Math.min(...fresh.map((a) => a.d));
    if (nearD <= 40) { skippedPoints++; continue; }   // ليست شاهدًا على الفراغ الآن
    const set = await ensureSelected(far.id);
    if (set !== far.id) { fail(`وضعية ${pose}: تعذّر تثبيت «${far.id}» قبل نقرة ${p.label} (صار «${set || "لا شيء"}»)`); continue; }
    const got = await click(p.x, p.y);
    emptyTested++;
    if (got !== far.id) {
      const d = sorted.map((a) => `«${a.name}» ${Math.round(Math.hypot(box.x + a.x - p.x, box.y + a.y - p.y))}`).slice(0, 3).join("، ");
      fail(`وضعية ${pose} · نقرة ${p.label} (أبعد مرساة ${Math.round(farD)} بكسل): الاختيار تحوّل من «${far.id}» إلى «${got || "لا شيء"}» — أبعد المراسي: ${d}`);
    }
  }
}
if (PHASE === "empty") {
if (emptyTested < 8) fail(`شواهد الفراغ ${emptyTested} فقط — أقلّ من 8 لا يُعدّ قياسًا`);
console.log(`✓ الفراغ: ${emptyTested} نقرة على زوايا القماش ومركزه عند ${ROUNDS.length} جولات، ولا واحدة غيّرت الاختيار (${skippedPoints} نقطة سقطت لأنها لم تكن فارغة عند لحظة النقر)`);
}

// 2) كل صفيحة تُنقر من مرساتها.
const named = new Set();
let reachTested = 0, skipped = 0;
if (PHASE === "reach") for (const step of ROUNDS) {
  if (step) await drag(step);
  const pose = Math.round(await poseOf());
  const list = (await anchors()).filter((x) => x.facing);
  for (const a0 of list) {
    if (!insideCanvas(box.x + a0.x, box.y + a0.y)) { skipped++; continue; }
    const got = await ensureSelected(a0.id, list);
    reachTested++;
    if (got !== a0.id) {
      fail(`وضعية ${pose} · مرساة «${a0.name}» عند (${Math.round(a0.x)},${Math.round(a0.y)}): النقرة سمّت «${got || "لا شيء"}» لا «${a0.id}»`);
    } else named.add(got);
  }
}
if (named.size !== PLATES_TOTAL) {
  const missing = (await anchors()).map((a) => a.id).filter((x) => !named.has(x));
  const all = JSON.parse(await ev(`JSON.stringify(window.__plateAnchors().map((a)=>({id:a.p.id,facing:a.facing,x:Math.round(a.x),y:Math.round(a.y)})))`));
  fail(`النقر وصل إلى ${named.size} من ${PLATES_TOTAL} صفيحة — لم تُسمَّ: ${missing.join("، ")} · كل المراسي الآن: ${all.map((a) => `${a.id}${a.facing ? "" : "(خلفية)"}(${a.x},${a.y})`).join(" ")}`);
}
console.log(`✓ الوصول: ${reachTested} نقرة على مراسي الصفائح الظاهرة داخل القماش عند ${ROUNDS.length} جولات (${skipped} مرساة خارج القماش لم تُنقر)، و${named.size} من ${PLATES_TOTAL} صفيحة تُسمّى من النقر وحده`);

// 3) النبات: مستمع يعيد سلوك ما قبل القرص — أي نقرة تسمّي صفيحة.
if (PHASE === "empty") {
  const facing = (await anchors()).filter((a) => a.facing && insideCanvas(box.x + a.x, box.y + a.y));
  const corner = { x: box.x + 4, y: box.y + 4, label: "زاوية عليا" };
  const far = [...facing].sort((a, b) => Math.hypot(box.x + b.x - corner.x, box.y + b.y - corner.y) - Math.hypot(box.x + a.x - corner.x, box.y + a.y - corner.y))[0];
  const before = await ensureSelected(far.id);
  await ev(`(() => {
    const c = document.querySelector('canvas');
    window.__tapPlant = () => {
      const s = document.querySelector('select[data-plate-select]');
      if (!s) return;
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(s, ${JSON.stringify(PLANT_ID)});
      s.dispatchEvent(new Event('change', { bubbles: true }));
    };
    c.addEventListener('click', window.__tapPlant, true);
    return 1;
  })()`);
  await sleep(150);
  const after = await click(corner.x, corner.y);
  await ev(`(() => { const c = document.querySelector('canvas'); if (window.__tapPlant) c.removeEventListener('click', window.__tapPlant, true); delete window.__tapPlant; return 1; })()`);
  console.log(`PLANT tapradius: ثُبّت «${before}»، ثم نقرة ${corner.label} قبل النبات لا تغيّره، وبعده صار «${after || "لا شيء"}» (أثر ${after && after !== before ? 1 : 0})`);
  if (after === before) {
    console.error(`✗ النبات لم يُحدث أثره: نقرة الفراغ لم تغيّر الاختيار بعد حقن المستمع — البوّابة لا ترى ما وُجدت لتراه`);
    process.exit(1);
  }
}

if (failures.length) {
  console.error(`✗ قرص النقر: ${failures.length} إخفاق`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(lines.join("\n"));
console.log(`✓ قرص النقر: الفراغ لا يسمّي صفيحة، وكل ${PLANTS_TOTAL} صفيحة تُسمّى من مرساتها، ونباته أعاد سلوك ما قبل القرص فقرأته البوّابة`);
process.exit(0);
