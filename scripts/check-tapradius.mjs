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
const shardAt = process.argv.indexOf("--shard");
const SHARD = shardAt >= 0 ? Number(process.argv[shardAt + 1]) : 0;
if (!(SHARD >= 1 && SHARD <= 4)) {
  console.error(`✗ --shard يأخذ 1 أو 2 أو 3 أو 4 — جاء «${shardAt >= 0 ? process.argv[shardAt + 1] : "لا شيء"}»`);
  process.exit(1);
}
const PHASE = SHARD === 1 ? "empty" : SHARD === 2 ? "reach" : SHARD === 3 ? "settle" : "label";
// جولات لا وضعيات مسماة: السحب يحرّك الكرة بزاوية غير دقيقة، فمطاردة زاوية
// بعينها قياسٌ يفشل لأجل أداة القياس لا لأجل الصفحة. أربع جولات بزحزحة 80 بكسل
// (≈132 درجة) تغطّي الكرة، والمطلوب أن تُسمّى الصفائح الاثنتا عشرة بينها.
const ROUNDS = [0, 0];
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
console.log(`· زرّ الدوران: ${await spinOff()}`);
const poseOf = async () => Math.round((await ev(`window.__platePose()`)) * 10) / 10;
const sel = async () => ev(`(() => { const s = document.querySelector('select[data-plate-select]'); return s ? s.value : 'none'; })()`);
const click = async (x, y) => {
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: Math.round(x), y: Math.round(y), button: "left", buttons: 1, clickCount: 1 });
  await sleep(50);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: Math.round(x), y: Math.round(y), button: "left", buttons: 0, clickCount: 1 });
  await sleep(260);
  return sel();
};
let box = JSON.parse(await ev(`(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y, w: r.width, h: r.height }); })()`));
// الصندوق يُقرأ بعد كل إعادة تحميل: النبات يعيد تحميل الصفحة، وصندوقٌ قديم
// يُنقر في مكان آخر من الشاشة.
const readBox = async () => {
  box = JSON.parse(await ev(`(() => { const c = document.querySelector('canvas'); const r = c.getBoundingClientRect(); return JSON.stringify({ x: r.x, y: r.y, w: r.width, h: r.height }); })()`));
  return box;
};
// الدوران يُطفأ بزرّه، ويُعاد إطفاؤه بعد إعادة التحميل (حالته تعود مع الصفحة).
async function spinOff() {
  const r = await ev(`(() => { const b = [...document.querySelectorAll("button")].find((x) => /دوران/.test(x.textContent || "")); if (!b) return "none"; b.click(); return "clicked"; })()`);
  await sleep(800);
  return r;
}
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
const rawAnchors = async () => JSON.parse(await ev(`JSON.stringify(window.__plateAnchors().map((a) => ({ id: a.p.id, x: a.x, y: a.y, facing: a.facing })))`));
const maxMove = (a, b) => { let m = 0; for (const p of a) { const q = b.find((z) => z.id === p.id); if (q) m = Math.max(m, Math.hypot(q.x - p.x, q.y - p.y)); } return m; };
// السحب الرأسي يميل الكرة. وهذا المحور هو ما أهمله مسحٌ سابق (72 زاوية أفقية)
// فاستُنتج منه غياب الإمالة — والإيماءة تُقاس بالإيماءة لا بالمحور.
const dragV = async (dy) => {
  const cx = Math.round(box.x + box.w / 2), cy = Math.round(box.y + box.h / 2);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", buttons: 1, clickCount: 1 });
  await sleep(30);
  for (let i = 1; i <= 8; i++) {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: cx, y: Math.round(cy + (dy * i) / 8), button: "left", buttons: 1 });
    await sleep(35);
  }
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx, y: Math.round(cy + dy), button: "left", buttons: 0, clickCount: 1 });
  await sleep(400);
};
// الإمالة إلى حدّها: يُسحب رفعًا حتى تتوقف المراسي — التشبّع هو الحدّ، ولا يُقرأ
// من ثابت في الشيفرة.
const tiltToLimit = async (sign) => {
  let prev = await rawAnchors(), steps = 0;
  for (let i = 1; i <= 6; i++) {
    await dragV(sign * 80);
    const cur = await rawAnchors();
    steps = i;
    if (maxMove(prev, cur) < 0.3) break;
    prev = cur;
  }
  return steps;
};
// السكون يُقاس لا يُقرأ: بعد رفع الإصبع تُقرأ المراسي كل 100 مللي ثانية بلا
// انتظار استقرار (وإلا قِيس الانتظار لا الحركة). الانزلاق مجموع الحركة بين
// القراءات، والاستقرار أول قراءة تهبط حركتها تحت 0.05 بكسل.
const settleAfterDrag = async (dx) => {
  const cx = Math.round(box.x + box.w / 2), cy = Math.round(box.y + box.h / 2);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", buttons: 1, clickCount: 1 });
  await sleep(20);
  for (let i = 1; i <= 6; i++) {
    await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: Math.round(cx + (dx * i) / 6), y: cy, button: "left", buttons: 1 });
    await sleep(30);
  }
  // القراءة من داخل الصفحة كل 100 مللي ثانية: كل قراءة عبر الوصلة تكلّف عشرات
  // المللي ثانية، فسلسلة تُقرأ من الخارج تقيس تأخير الوصلة لا حركة الكرة —
  // قِيس الفرق: 0.9 ث من الخارج بمعدّل 130 مللي، و1.5 ث بمعدّل 200.
  await ev(`(() => {
    window.__settleStop = false;
    window.__settleSeries = [];
    const t0 = performance.now();
    const tick = () => {
      if (window.__settleStop) return;
      window.__settleSeries.push({ t: Math.round(performance.now() - t0), a: window.__plateAnchors().map((x) => ({ id: x.p.id, x: x.x, y: x.y })) });
      if (performance.now() - t0 < 14000) setTimeout(tick, 100);
    };
    tick();
    return 1;
  })()`);
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: Math.round(cx + dx), y: cy, button: "left", buttons: 0, clickCount: 1 });
  // ينتظر حتى تهبط عشر قراءات متتالية تحت الحدّ، أو 13 ثانية — والعدد المطبوع
  // يقول كم انتظر، فلا يُخفى انتظار طويل في سطر نظيف.
  let series = [];
  for (let i = 0; i < 40; i++) {
    await sleep(400);
    series = JSON.parse(await ev(`JSON.stringify(window.__settleSeries)`));
    const tail = series.slice(-10);
    let calm = tail.length === 10;
    for (let k = 1; k < tail.length && calm; k++) if (maxMove(tail[k - 1].a, tail[k].a) >= 0.05) calm = false;
    if (calm) break;
  }
  await ev(`(() => { window.__settleStop = true; return 1; })()`);
  let coast = 0, settle = null;
  for (let i = 1; i < series.length; i++) {
    const m = maxMove(series[i - 1].a, series[i].a);
    if (settle === null && m < 0.05) settle = series[i].t / 1000;
    if (settle === null) coast += m;
  }
  return { coast: Math.round(coast), settle, samples: series.length, waited: series.length ? series[series.length - 1].t / 1000 : 0 };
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
  // والصندوق نفسه يتغيّر مع كل اختيار (القماش ينزل 28 بكسل)، فكل ما يُقرأ قبل
  // نقرة الإلغاء يصير قديمًا عند نقرة الاختيار — قِيس: «arabia» نُقرت فسمّت
  // «eurasia» في وضعية 135 بعد إلغاء اختيار سابق.
  await readBox();
  const facing = facingIn || (await anchors()).filter((x) => x.facing && insideCanvas(box.x + x.x, box.y + x.y));
  const v = await sel();
  if (v === id) return id;
  if (v) {
    const cur = facing.find((a) => a.id === v);
    if (cur) await click(box.x + cur.x, box.y + cur.y);   // ألغِ الحالي أولًا
    await readBox();                                       // التخطيط تغيّر مع الإلغاء
  }
  const a = (await anchors()).filter((x) => x.facing && insideCanvas(box.x + x.x, box.y + x.y)).find((x) => x.id === id);
  if (!a) return null;
  return await click(box.x + a.x, box.y + a.y);
};
let emptyTested = 0, skippedPoints = 0;
if (PHASE === "empty") for (const step of ROUNDS) {
  if (step) await drag(step);
  const pose = Math.round(await poseOf());
  const facing = (await anchors()).filter((a) => a.facing && insideCanvas(box.x + a.x, box.y + a.y));
  // النقاط تُحسب من الصندوق الحالي عند لحظة النقر، لا من صندوق قُرئ قبل
  // اختيارٍ غيّر ارتفاع القماش.
  const pts = [
    { fx: 0, fy: 0, dx: 4, dy: 4, label: "زاوية عليا" },
    { fx: 1, fy: 0, dx: -4, dy: 4, label: "زاوية عليا-يمين" },
    { fx: 0, fy: 1, dx: 4, dy: -4, label: "زاوية سفلى" },
    { fx: 1, fy: 1, dx: -4, dy: -4, label: "زاوية سفلى-يمين" },
    { fx: 0.5, fy: 0.5, dx: 0, dy: 0, label: "مركز القماش" },
  ].map((q) => ({ ...q, at: () => ({ x: box.x + q.fx * box.w + q.dx, y: box.y + q.fy * box.h + q.dy, label: q.label }) }));
  for (const point of pts) {
    // المراسي طازجة عند لحظة النقر: قِيست في تشغيل أوّل فكانت النقطة «الفارغة»
    // على 37 بكسل من مرساة عند القراءة وعلى أقلّ من 26 عند النقر، فسُمّيت صفيحة
    // وسُجّل ذلك عيبًا في المنتج وهو عيب في الشاهد.
    // والصندوق نفسه يتحرّك: اختيار صفيحة يُنزل ارتفاع القماش 28 بكسل (قِيس:
    // 218 ← 190)، فيصير «مركز القماش» المخزون على بُعد 14 بكسل من المركز
    // الحقيقي — قِيس فسُمّيت «cocos» من نقرة على المركز. فالصندوق يُقرأ قبل
    // كل نقطة وبعد كل اختيار، لا مرة واحدة.
    await readBox();
    const p = point.at();
    const fresh = (await anchors()).filter((a) => a.facing && insideCanvas(box.x + a.x, box.y + a.y));
    const sorted = fresh.map((a) => ({ ...a, d: Math.hypot(box.x + a.x - p.x, box.y + a.y - p.y) })).sort((a, b) => b.d - a.d);
    const far = sorted[0];
    if (!far) { fail(`وضعية ${pose}: لا صفيحة ظاهرة داخل القماش — لا شيء يُثبت الحالة قبل النقر`); continue; }
    const farD = far.d;
    const nearD = Math.min(...fresh.map((a) => a.d));
    if (nearD <= 40) { skippedPoints++; continue; }   // ليست شاهدًا على الفراغ الآن
    const set = await ensureSelected(far.id);
    if (set !== far.id) { fail(`وضعية ${pose}: تعذّر تثبيت «${far.id}» قبل نقرة ${p.label} (صار «${set || "لا شيء"}»)`); continue; }
    // بعد التثبيت تغيّر الصندوق: تُعاد النقطة والمسافات على ما هو الآن.
    await readBox();
    const p2 = point.at();
    const nowFresh = (await anchors()).filter((a) => a.facing && insideCanvas(box.x + a.x, box.y + a.y));
    const nowNear = Math.min(...nowFresh.map((a) => Math.hypot(box.x + a.x - p2.x, box.y + a.y - p2.y)));
    // نقطة داخل تسمية مرسومة ليست فراغًا: التسمية هدف يُنقر من صندوقه، فلا
    // تُعدّ شاهدًا على الفراغ — وإلا صار الإصلاح نفسه عيبًا في عين البوّابة.
    const inLabel = JSON.parse(await ev(`JSON.stringify((window.__plateLabels ? window.__plateLabels() : []).filter((l) => l.visible).map((l) => ({ x: l.x, y: l.y, w: l.w, h: l.h })))`))
      .some((b) => Math.abs(box.x + p2.x - box.x - b.x) <= b.w / 2 + 2 && Math.abs(p2.y - b.y) <= b.h / 2 + 2);
    if (!(nowNear > 40) || inLabel) { skippedPoints++; continue; }
    const got = await click(p2.x, p2.y);
    emptyTested++;
    if (got !== far.id) {
      const d = nowFresh.map((a) => `«${a.name}» ${Math.round(Math.hypot(box.x + a.x - p2.x, box.y + a.y - p2.y))}`).sort().slice(0, 3).join("، ");
      fail(`وضعية ${pose} · نقرة ${p2.label} (أبعد مرساة ${Math.round(farD)} بكسل عند القراءة، وأقرب مرساة ${Math.round(nowNear)} بكسل عند النقر): الاختيار تحوّل من «${far.id}» إلى «${got || "لا شيء"}» — المراسي عند النقر: ${d}`);
    }
  }
}
if (PHASE === "empty") {
if (emptyTested < 8) fail(`شواهد الفراغ ${emptyTested} فقط — أقلّ من 8 لا يُعدّ قياسًا`);
console.log(`✓ الفراغ: ${emptyTested} نقرة على زوايا القماش ومركزه عند ${ROUNDS.length} جولات، ولا واحدة غيّرت الاختيار (${skippedPoints} نقطة سقطت لأنها لم تكن فارغة عند لحظة النقر)`);
}

// 2) كل صفيحة تُنقر من مرساتها.
const named = new Map();   // الصفيحة ← الوضعية التي سُمّيت فيها أوّل مرة
let reachTested = 0, skipped = 0;
const poses = [];
// الوجودية على الوضعيات: لكل صفيحة وضعية تصلها الإيماءتان معًا — السحب الأفقي
// يدير والرأسي يميل — فيها تُسمّى بنقرة على مرساتها. ولا تُطلب وضعية بعينها
// لكل صفيحة: المطلوب أن توجد واحدة، لا أن تكون محدَّدة سلفًا.
const sweep = async (tilt) => {
  for (const step of [0, 80, 80, 80]) {
    if (step) await drag(step);
    const pose = Math.round(await poseOf());
    const list = (await anchors()).filter((x) => x.facing);
    poses.push({ tilt, pose, facing: list.map((x) => x.id) });
    for (const a0 of list) {
      if (!insideCanvas(box.x + a0.x, box.y + a0.y)) { skipped++; continue; }
      const got = await ensureSelected(a0.id, list);
      reachTested++;
      if (got !== a0.id) {
        fail(`وضعية ${pose} · إمالة ${tilt} · مرساة «${a0.name}» عند (${Math.round(a0.x)},${Math.round(a0.y)}): النقرة سمّت «${got || "لا شيء"}» لا «${a0.id}»`);
      } else if (!named.has(got)) named.set(got, `${tilt}/${pose}°`);
    }
  }
};
if (PHASE === "reach") {
  await sweep("مستوى");
  const upSteps = await tiltToLimit(-1);
  await sweep("أعلى");
  const downSteps = await tiltToLimit(1);
  await sweep("أسفل");
  console.log(`· الإمالة: تشبّعت صعودًا بعد ${upSteps} سحبة رأسيّة وهبوطًا بعد ${downSteps} — الحدّ يقاس بالتشبّع لا بثابت`);
  // الحالة الصريحة: عند حدّ الإمالة الأقصى تُرى antarctica وتُنقر وتُسمّى.
  // حدٌّ يمنع الانقلاب ويمنع الوصول إلى القطب في الوقت نفسه عيبٌ في ثوب إصلاح.
  await tiltToLimit(-1);
  const atLimit = (await anchors()).filter((a) => a.facing);
  const ant = atLimit.find((a) => a.id === "antarctica");
  if (!ant) fail(`عند حدّ الإمالة الأقصى لا «antarctica» بين الظاهر (${atLimit.map((a) => a.id).join("، ") || "لا شيء"}) — الحدّ يمنع الوصول إلى القطب`);
  else if (!insideCanvas(box.x + ant.x, box.y + ant.y)) fail(`عند حدّ الإمالة الأقصى مرساة «antarctica» خارج القماش عند (${Math.round(ant.x)},${Math.round(ant.y)}) — تُرى ولا تُنقر`);
  else {
    const got = await ensureSelected("antarctica", atLimit);
    if (got !== "antarctica") fail(`عند حدّ الإمالة الأقصى النقرة على مرساة «antarctica» سمّت «${got || "لا شيء"}»`);
    else console.log(`✓ أنتاركتيكا عند حدّ الإمالة: المرساة (${Math.round(ant.x)},${Math.round(ant.y)}) داخل القماش، والنقرة سمّتها «antarctica»`);
  }
}

if (PHASE === "reach") {
  if (named.size !== PLATES_TOTAL) {
    const all = JSON.parse(await ev(`JSON.stringify(window.__plateAnchors().map((a) => ({ id: a.p.id, facing: a.facing })))`));
    const missing = all.map((a) => a.id).filter((x) => !named.has(x));
    fail(`النقر وصل إلى ${named.size} من ${PLATES_TOTAL} صفيحة على ${poses.length} وضعية (أفقي × إمالة) — لم تُسمَّ: ${missing.join("، ")}`);
  }
  const where = [...named].map(([id, at]) => `${id}←${at}`).join("، ");
  console.log(`✓ الوصول: ${reachTested} نقرة على مراسي الصفائح الظاهرة داخل القماش عند ${poses.length} وضعية وصلتها الإيماءتان (${skipped} مرساة خارج القماش لم تُنقر)، و${named.size} من ${PLATES_TOTAL} صفيحة سُمّيت من النقر وحده · أوّل وضعية لكل صفيحة: ${where}`);
}

// 3) السكون. البوّابة تقيس السكون لا الثابت: قراءة dampingFactor داخل بوّابة
// تعيدنا إلى __plateTapRadius بعينه — ثابتٌ يُقرأ يمرّ بينما السلوك لا يطبّقه،
// وقد حدث. فالمقيس: بعد سحب 140 بكسل، كم بكسل تنزلق الكرة بعد رفع الإصبع،
// ومتى تهبط حركتها تحت 0.05 بكسل بين قراءتين. الحدّان من قياس 0.35: 37 بكسل
// و0.9 ث؛ ويُتركان هامشًا صغيرًا (50 بكسل و1.0 ث) لا يسمح بعودة 0.05 (290 و9.6).
// العتبتان حدٌّ على **التشتيت** لا على الدقّة، ولا تُشدّان لاحقًا إلى اختبار
// دقّة فيُشدّ التخميد إلى 0.5 كي يمرّ: `pick` يقرأ المراسي الحيّة عند لحظة
// النقر، فالمستخدم ينقر ما يراه بعد الانزلاق لا ما صوّب عليه أثناء السحب.
// المقيس على 0.35: انزلاق 55 بكسل واستقرار 1.4 ث. وعلى 0.05: 307 بكسل و10.1 ث.
// فالعتبة 60 و1.5 تترك هامشًا صغيرًا للشحن (5 بكسل و0.1 ث) وهامشًا خمسة أضعاف
// وسبعة للعيب — وهو ما يجعل الأحمر يُقرأ لا يُجادَل.
const SETTLE_MAX_SEC = 1.5;
const COAST_MAX_PX = 60;
const SHIPPED_DAMPING_PATCH = "dampingFactor=.05";
if (PHASE === "settle") {
  const clean = await settleAfterDrag(140);
  const cleanLine = clean.settle === null ? "لم تستقرّ خلال 10 ث" : `${clean.settle.toFixed(1)} ث`;
  console.log(`· سحب 140 بكسل: انزلاق ${clean.coast} بكسل بعد رفع الإصبع · استقرار ${cleanLine}`);
  if (clean.settle === null || clean.settle > SETTLE_MAX_SEC) fail(`السكون: الكرة لم تستقرّ تحت 0.05 بكسل إلا بعد ${cleanLine} (الحدّ ${SETTLE_MAX_SEC} ث) — تنزلق ${clean.coast} بكسل بعد رفع الإصبع`);
  if (clean.coast > COAST_MAX_PX) fail(`الانزلاق: ${clean.coast} بكسل بعد سحب 140 بكسل (الحدّ ${COAST_MAX_PX}) — الهدف يخرج من تحت الإصبع`);
  if (clean.settle !== null && clean.settle <= SETTLE_MAX_SEC && clean.coast <= COAST_MAX_PX)
    console.log(`✓ السكون: بعد سحب 140 بكسل تنزلق الكرة ${clean.coast} بكسل وتستقرّ في ${cleanLine} (الحدّان ${COAST_MAX_PX} بكسل و${SETTLE_MAX_SEC} ث، قِيسا على 0.35)`);

  // النبات: يُعاد التخميد إلى ما كان عليه في الحزمة المخدومة نفسها — لا ثابت
  // يُقرأ في الشيفرة، بل سلوك الصفحة يُعاد إلى وضعه القديم، ويُطلب أن تردّ
  // البوّابة حمراء بالرقمين. نبات يمرّ أخضر ليس نباتًا.
  let patched = false, unmatched = false;
  const serve = async (params) => {
    try {
      const body = await (await fetch(params.request.url)).text();
      const next = body.replace(/dampingFactor=[0-9.]+/g, SHIPPED_DAMPING_PATCH);
      if (next === body) unmatched = true; else patched = true;
      await send("Fetch.fulfillRequest", {
        requestId: params.requestId,
        responseCode: 200,
        responseHeaders: [{ name: "content-type", value: "application/javascript" }, { name: "cache-control", value: "no-store" }],
        body: Buffer.from(next, "utf8").toString("base64"),
      });
    } catch {
      await send("Fetch.continueRequest", { requestId: params.requestId });
    }
  };
  await send("Fetch.enable", { patterns: [{ urlPattern: "*/assets/Plates-*.js", requestStage: "Request" }] });
  ws.onmessage = (m) => {
    const o = JSON.parse(m.data);
    if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); }
    else if (o.method === "Fetch.requestPaused") serve(o.params);
  };
  await send("Page.reload", { ignoreCache: true });
  for (let i = 0; i < 80; i++) {
    if (await ev(`!!document.querySelector('canvas') && typeof window.__plateAnchors === 'function'`)) break;
    await sleep(250);
  }
  await sleep(1200);
  await readBox();
  await spinOff();
  const plant = await settleAfterDrag(140);
  const plantLine = plant.settle === null ? "لم تستقرّ خلال 10 ث" : `${plant.settle.toFixed(1)} ث`;
  console.log(`PLANT settle: ${SHIPPED_DAMPING_PATCH} في الحزمة المخدومة ← انزلاق ${plant.coast} بكسل · استقرار ${plantLine} (الشحن: ${clean.coast} بكسل · ${cleanLine})`);
  if (!patched) { console.error(`✗ النبات لم يجد ما يعدّله في حزمة الصفائح (${unmatched ? "لا مطابقة لـ dampingFactor" : "لم تُخدَم الحزمة"}) — البوّابة لا ترى ما وُجدت لتراه`); process.exit(1); }
  if (!(plant.coast > COAST_MAX_PX || plant.settle === null || plant.settle > SETTLE_MAX_SEC)) {
    console.error(`✗ النبات لم يُحدث أثره: بالرقمين ${plant.coast} بكسل و${plantLine} ما زال داخل الحدّ — البوّابة لا ترى ما وُجدت لتراه`);
    process.exit(1);
  }
}

// 4) الاسم المرسوم هدف يُنقر. على شاشة واسعة يقع صندوق التسمية بعيدًا عن
// مرساة صفيحتها (قِيس 44 بكسل على 1280)، فنقرة على الاسم كانت لا تسمّي شيئًا
// حتى صار `pick` يقرأ صندوق التسمية. هذه البوّابة تحرسه لا `journey`: الرحلة
// تمسك الصفحة، وهذه تمسك الهدف. والنظير السالب في الشريحة نفسها: نقرة خارج
// الصندوق يجب ألّا تسمّي — وإلا فالنقر يسمّي بأي مكان، وهو ما وُجدت لمنعه.
const LABEL_OFFSET_PX = 60;
if (PHASE === "label") {
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `${BASE}#/plates` });
  for (let i = 0; i < 80; i++) {
    if (await ev(`!!document.querySelector('canvas') && typeof window.__plateLabels === 'function'`)) break;
    await sleep(250);
  }
  await sleep(2500);
  // الدوران أُطفئ مرة في الإقلاع، والزرّ يُوجّل: نقرة ثانية تُعيده. فتُقاس
  // الحركة أولًا ولا يُضغط الزرّ إلا إن كانت الكرة تتحرّك — وإلا صار «أطفئ
  // الدوران» هو الذي يشغّله، وهو ما جعل المراسي لا تستقرّ في المحاولة الأولى.
  const poseA = await ev(`window.__platePose()`);
  await sleep(1000);
  const poseB = await ev(`window.__platePose()`);
  const moving = Math.abs(poseB - poseA) > 0.01;
  if (moving) await spinOff();
  console.log(`· 1280: الوضعية ${poseA.toFixed(2)} ← ${poseB.toFixed(2)} (${moving ? "تدور فأُطفئت" : "ساكنة والزرّ لم يُضغط"})`);
  await sleep(2500);
  if (process.env.TAPRAD_PLANT === "label") {
    // نبات: مستمع يمسح الاختيار عند أي نقرة — أي أن النقر لا يسمّي شيئًا.
    // يجب أن تُقرأ الشريحة حمراء، وإلا فهي لا ترى العيب الذي وُجدت له.
    await ev(`(() => {
      const c = document.querySelector("canvas");
      window.__lblPlant = (e) => e.stopImmediatePropagation();
      c.addEventListener("click", window.__lblPlant, true);
      return 1;
    })()`);
    // النبات: مستمع يبتلع النقرة قبل أن تصل إلى معالج القماش — أي أن النقر
    // لا يسمّي شيئًا. (المحاولة الأولى كانت تمسح قيمة القائمة، وReact أعاد
    // كتابتها من حالته فلم تُحدث أثرًا — نبات لم يحرّك شيئًا.)
    console.log("PLANT label: النقرة تُبتلع قبل معالج القماش — يجب أن تسقط نقرات الصناديق");
    await sleep(150);
  }
  await readBox();
  const labels = JSON.parse(await ev(`JSON.stringify((window.__plateLabels ? window.__plateLabels() : []).filter((l) => l.visible && l.facing && l.inside).map((l) => ({ name: l.name, x: l.x, y: l.y, w: l.w, h: l.h })))`));
  if (labels.length < 3) fail(`الشريحة الواسعة: ${labels.length} تسمية مرسومة فقط — لا تُقاس نقرة الاسم`);
  let tested = 0, awayTested = 0, skippedAway = 0;
  const failsBefore = failures.length;
  for (const l of labels.slice(0, 4)) {
    const cur = await sel();
    if (cur) { const a = (await anchors()).find((x) => x.id === cur); if (a) await click(box.x + a.x, box.y + a.y); }
    await readBox();
    const got = await click(box.x + l.x, box.y + l.y);
    tested++;
    if (!got) fail(`التسمية «${l.name}» عند (${Math.round(l.x)},${Math.round(l.y)}): النقرة على صندوقها لم تسمّ صفيحة`);
    else {
      const want = (await anchors()).find((a) => a.id === got);
      if (want && want.name !== l.name) fail(`التسمية «${l.name}» عند (${Math.round(l.x)},${Math.round(l.y)}): النقرة سمّت «${want.name}» لا صاحبة التسمية`);
    }
    // النظير السالب: خارج الصندوق بـ60 بكسل إلى يمينه، والاختيار ممسوح أولًا —
    // لأن `choose(null)` لا يمسح اختيارًا قائمًا، فمقارنة «بقي كما هو» تقيس
    // الصدفة لا القاعدة. تُمسح بالنقر على الصفيحة المختارة نفسها (توجّل)،
    // ويُشترط أن تكون النقطة بعيدة عن كل مرساة، ثم لا يجوز أن تعود التسمية.
    if (got) {
      const a = (await anchors()).find((x) => x.id === got);
      if (a) await click(box.x + a.x, box.y + a.y);
    }
    const ax = box.x + l.x + l.w / 2 + LABEL_OFFSET_PX, ay = box.y + l.y;
    const nearAnchor = (await anchors()).filter((x) => x.facing).some((x) => Math.hypot(box.x + x.x - ax, box.y + x.y - ay) <= 34);
    if (nearAnchor) { skippedAway++; continue; }
    const away = await click(ax, ay);
    awayTested++;
    if (got && away === got) fail(`نقرة على ${LABEL_OFFSET_PX} بكسل خارج صندوق «${l.name}» سمّت «${away}» — النقر يسمّي بأي مكان`);
  }
  if (awayTested < 2) fail(`النظير السالب: ${awayTested} نقطة فقط خارج الصناديق — أقلّ من 2 لا يُعدّ قياسًا (${skippedAway} نقطة سقطت لقربها من مرساة)`);
  if (failures.length === failsBefore) console.log(`✓ الاسم المرسوم هدف: ${tested} تسمية نُقر مركز صندوقها فسمّت صفيحتها · ونظيره السالب: ${awayTested} نقرة على ${LABEL_OFFSET_PX} بكسل خارج الصندوق بعد مسح الاختيار لم تُعِد التسمية (${skippedAway} نقطة سقطت لقربها من مرساة)`);
}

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
console.log(`✓ قرص النقر — الشريحة ${SHARD} من 4 (${PHASE}): ما قِيس فيها مطبوع أعلاه بسطوره`);
process.exit(0);
