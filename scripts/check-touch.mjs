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
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pending.has(o.id)) { pending.get(o.id)(o); pending.delete(o.id); } else if (o.method === "Fetch.requestPaused") serveScene(o.params); };
const send = (method, params = {}) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
// نبات الإمالة: يُزال الحدّ من الحزمة المخدومة (5° ← 0) فيجب أن تُقرأ البوّابة
// حمراء باسمه. نباتٌ يمرّ أخضر ليس نباتًا — ولهذا يُشترط أن يظهر الإخفاق.
const TILT_PLANT = process.env.TILT_PLANT === "1";
let tiltPatched = 0;
const serveScene = async (params) => {
  try {
    const body = await (await fetch(params.request.url)).text();
    const next = body.replace(/minPolarAngle=5\*Math\.PI\/180/g, "minPolarAngle=0");
    if (next !== body) tiltPatched++;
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

// ── 2ب) المشاهد الثلاثة: الوسط قماش والسحب يحرّكها — عند العرضين ────────────
// العيب الذي وُلد منه هذا القسم: لوحة التحكّم في البراكين والزلازل والطبقات كانت
// `absolute right-3 top-3` بعرض 270–280 داخل مسرح 334، فتغطّي 84% منه على الهاتف.
// elementFromPoint في مركز القماش كان يعيد INPUT.geo-slider، فكل «اسحب الكرة» في
// هذه الوحدات غير قابلة للتنفيذ على الهاتف. والعيب كان عند 360 وحده — فلو فُحص
// عرض واحد لمرّ. ولذلك يُفحص العرضان لكل مشهد.
const SCENES_ALL = ["volcano", "quake", "layers"];
const WIDTHS_ALL = [{ w: 360, h: 780, tag: "360" }, { w: 1280, h: 800, tag: "1280" }];
// مرشّح تطوير: TOUCH_ONLY=volcano يفحص مشهدًا واحدًا، وTOUCH_ONLY=volcano@360 عرضًا
// واحدًا. السبب أن الفحص الكامل يمرّ على ستة تركيبات ويطبع في النهاية، فقياس واحد
// طويل لا يقع في نافذة أمر واحدة (قُتل مرّة عند 105 ث بلا مخرج). والمُرشَّح يُقال
// في المخرج، فلا يُقرأ تشغيل مُرشَّح كتشغيل كامل — كما في check-print.
const ONLY = (process.env.TOUCH_ONLY || "").split(",").map((x) => x.trim()).filter(Boolean);
const SCENES = ONLY.length ? SCENES_ALL.filter((r) => ONLY.some((o) => o.split("@")[0] === r)) : SCENES_ALL;
const WIDTHS = ONLY.some((o) => o.includes("@"))
  ? WIDTHS_ALL.filter((v) => ONLY.some((o) => o.split("@")[1] === v.tag))
  : WIDTHS_ALL;
if (!SCENES.length || !WIDTHS.length) { console.error(`✗ مرشّح لا يطابق شيئًا: TOUCH_ONLY=${process.env.TOUCH_ONLY} — المشاهد ${SCENES_ALL.join("، ")}، العروض ${WIDTHS_ALL.map((v) => v.tag).join("، ")}`); process.exit(2); }
const reach = async (route, vw) => {
  await send("Emulation.setDeviceMetricsOverride", { width: vw.w, height: vw.h, deviceScaleFactor: 2, mobile: vw.w < 600 });
  // مقياس الصفحة يُعاد إلى 1 صراحةً: تغيير مقاس الجهاز من هاتف إلى شاشة لا يعيد
  // مقياسًا ثُبِّت قبله، فتبقى الصفحة مكبَّرة 1.28 بينما getBoundingClientRect
  // يقرأ بوحدات التخطيط — فيقع كل إحداثيّ في غير موضعه: قِيس على الطبقات@1280
  // قصاصةٌ 360×240 عند مركز القماش التقطت سماءً سوداء وحدّ الكوكب في طرفها،
  // والسحب أعطى 17713 بينما هو نفسه يعطي 317238 من الموضع الصحيح.
  await send("Emulation.setPageScaleFactor", { pageScaleFactor: 1 });
  // التنقّل بالهاش وحده لا يعيد بناء الصفحة، والموجّه يعيد كتابة الهاش، فإعادة
  // التحميل بعده تُحمّل المسار القديم: قِيس ذلك — ثلاثة «مشاهد» أعطت قماش الصفائح
  // نفسه (334×218 و56/56 نقطة حرّة)، أي أن البوّابة كانت تقيس صفحة واحدة ثلاث
  // مرّات بأسماء مختلفة. فالمعلَم في الاستعلام يجبر تحميلًا كاملًا، والمسار يُتحقّق
  // منه قبل أي قياس.
  await send("Page.navigate", { url: `${BASE}?reach=${Date.now()}#/${route}` });
  await send("Page.reload", { ignoreCache: false });
  for (let i = 0; i < 60; i++) { if (await ev(`!!document.querySelector('canvas')`)) break; await sleep(250); }
  await ev(`(() => { const c = document.querySelector('canvas'); if (c) c.scrollIntoView({ block: "center" }); return 1; })()`);
  await sleep(2500);
  const opened = JSON.parse(await ev(`JSON.stringify({ hash: location.hash, title: document.title })`));
  if (opened.hash !== "#/" + route) {
    fail(`${route}@${vw.tag}: المسار لم يُفتح — الهاش «${opened.hash}» بعد التنقّل إلى #/${route}؛ قياس على صفحة أخرى لا يُقرأ (عنوان الصفحة «${opened.title}»)`);
    return;
  }
  const geo = JSON.parse(await ev(`(() => {
    const c = document.querySelector("canvas");
    if (!c) return JSON.stringify(null);
    const r = c.getBoundingClientRect();
    const cx = Math.round(r.x + r.width / 2), cy = Math.round(r.y + r.height / 2);
    const cover = document.elementFromPoint(cx, cy);
    // شبكة لا نقطة: مركزٌ حرّ قد يكون صدفة، والمطلوب أن يكون المشهد هو ما تحت
    // الإصبع في معظمه. تُعدّ النقاط الحرّة من 35 نقطة داخل القماش.
    let free = 0, total = 0;
    for (let fx = 0.15; fx <= 0.86; fx += 0.1) for (let fy = 0.2; fy <= 0.86; fy += 0.1) {
      const x = Math.round(r.x + r.width * fx), y = Math.round(r.y + r.height * fy);
      if (x < 2 || y < 2 || x > innerWidth - 2 || y > innerHeight - 2) continue;
      total++;
      if (document.elementFromPoint(x, y) === c) free++;
    }
    return JSON.stringify({ cx, cy, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), centreIsCanvas: cover === c,
      scale: visualViewport ? visualViewport.scale : 1, iw: innerWidth, dpr: devicePixelRatio,
      cover: cover ? cover.tagName + (cover.className ? "." + String(cover.className).split(" ")[0] : "") : null, free, total });
  })()`));
  const where = `${route}@${vw.tag}`;
  if (!geo) { fail(`${where}: لا قماش — لا شيء يُسحب`); return; }
  // الإحداثيّات التي يُرسلها الفأرة بوحدات التخطيط، ولقطة الشاشة بوحدات الجهاز:
  // فإن لم يكن المقياس 1 ولم يكن innerWidth هو العرض المطلوب، فالقصاصة والسحب
  // يقيسان موضعين مختلفين — وهذا يُفشل الفحص باسمه، لا يُترك ليظهر كعيب مشهد.
  if (Math.abs((geo.scale ?? 1) - 1) > 0.01 || geo.iw !== vw.w) {
    fail(`${where}: مقياس الصفحة ${geo.scale} وinnerWidth ${geo.iw} بدل ${vw.w} — الإحداثيّات واللقطة بوحدتين مختلفتين، فلا سحب ولا قصاصة تقيس ما تظنّ`);
    return;
  }
  if (!geo.centreIsCanvas) { fail(`${where}: وسط القماش ليس القماش — «${geo.cover}» يغطّيه، فالإصبع من المنتصف يضغط واجهة لا يدير المشهد (قماش ${geo.w}×${geo.h}، ونقاط حرّة ${geo.free}/${geo.total})`); return; }
  if (geo.free < Math.ceil(geo.total * 0.25)) { fail(`${where}: ${geo.free} نقطة حرّة من ${geo.total} داخل القماش — المشهد مكشوف بنسبة أقلّ من 25% (الحدّ الخشن؛ والحكم الحقيقي على المركز والسحب)`); return; }
  // المقارنة على القماش كلّه لا على قصاصة ثابتة: قصاصة 240×120 من قماش ارتفاعه
  // 190 كانت تصيب سماءً سوداء في البركان، فسحبٌ يحرّك المشهد كله يُقاس 4165
  // مقابل أرضية 20000 مكتوبة للصفائح. والحدّ نسبةٌ إلى الضجيج المقيس لا رقم
  // مطلق: الحدّ المطلق أداةٌ لأرضية الصفائح، لا حكمٌ على أي مشهد.
  // نافذة حول مركز القماش لا شريط من حافّته: قصاصة بعرض 360 من يسار قماش عرضه
  // 1162 تقع خارج المشهد كلّه، فقِيس سحبٌ صحيح بـ0 و1 بكسل على 1280 والحدث وصل.
  const crop = [Math.max(0, geo.cx - 180) * 2, Math.max(0, geo.cy - 120) * 2, 360 * 2, 240 * 2];
  const a = await shot(`reach-${route}-${vw.tag}-a`);
  await sleep(DRAG_MS);
  const b = await shot(`reach-${route}-${vw.tag}-b`);
  const floor = diffOf(a, b, crop);
  // الفأرة لا اللمس: `Input.dispatchTouchEvent` لا يصل إلى الصفحة إلا مع محاكاة
  // لمس مفعّلة، وهي مفعّلة عند 360 (mobile) وغير مفعّلة عند 1280 — فقِيس سحبٌ
  // يعطي 0 بكسل على شاشة واسعة والحدث لم يُسلَّم أصلًا. والفأرة تصل في العرضين،
  // وOrbitControls يستمع إلى مؤشّر لا إلى نوع إصبع.
  // المسافة نسبةٌ من عرض القماش لا 90 بكسل ثابتة: بكسل واحد يغطّي زاوية أكبر على
  // قماش ضيّق، فالسحب نفسه يدير الكرة 3.5 أضعاف على 360 منها على 1280 — قِيس
  // على الطبقات: 78873 مقابل 18173 لنفس الـ90 بكسل. فاللفتة تُوحَّد كنسبة (25%
  // من العرض، بين 60 و300 بكسل) حتى يقيس العرضان الإيماءة نفسها.
  const D = Math.max(60, Math.min(300, Math.round(geo.w * 0.25)));
  // عدّ أحداث المؤشّر على القماش: الحكم على المشهد يحتاج أولًا أن يُعرف أن
  // الإيماءة وصلته. الفرق بين مشهد يمرّ ومشهد يفشل قد يكون في التسليم لا في
  // الرسم، وقراءة الفرق وحدها لا تفرّق بينهما.
  const armCounter = async () => {
    await ev(`(() => { window.__ev = { down: 0, move: 0, up: 0, cancel: 0, docmove: 0, hit: null };
      const c = document.querySelector("canvas");
      if (!c) return 0;
      const map = { pointerdown: "down", pointermove: "move", pointerup: "up", pointercancel: "cancel" };
      for (const n of Object.keys(map)) c.addEventListener(n, () => { window.__ev[map[n]]++; }, true);
      document.addEventListener("pointermove", () => { window.__ev.docmove++; }, true);
      return 1; })()`);
  };
  const readCounter = async (cx, cy) => JSON.parse(await ev(`(() => { const c = document.querySelector("canvas"); const h = document.elementFromPoint(${cx}, ${cy}); window.__ev.hit = h ? h.tagName + (h === c ? "(canvas)" : "") : null; return JSON.stringify(window.__ev); })()`));
  const dragBy = async (dir) => {
    const cx = geo.cx, cy = geo.cy;
    await armCounter();
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 8; i++) {
      if (!NO_MOVE) await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: cx + dir * Math.round((D * i) / 8), y: cy, button: "left", buttons: 1 });
      await sleep(45);
    }
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx + dir * D, y: cy, button: "left", buttons: 0, clickCount: 1 });
    await sleep(1200);
    return await readCounter(cx, cy);
  };
  // القياس قبل السحب لا بعد القياس الأول: بين قياس الهندسة وأوّل سحب ثانيةٌ
  // وربع، وفيها قد يتحرّك التخطيط (لوحة الطبقات تطول بعد تحميل القائمة، أو
  // scrollIntoView ناعم من المكوّن نفسه). قِيس على الطبقات@1280: السحب نفسه
  // يعطي 317238 بكسلاً حين يبدأ من مركز القماش المقيس في اللحظة، و17620 حين
  // يبدأ من إحداثية قِيسَت قبل 1.2 ثانية — أي أن الأداة كانت تسحب في الهواء
  // ثم تتّهم المشهد. فالمركز يُعاد قياسه ويُشترط ثباته، والسحب يبدأ منه.
  const still = JSON.parse(await ev(`(() => { const c = document.querySelector("canvas"); if (!c) return JSON.stringify(null); const r = c.getBoundingClientRect(); const cx = Math.round(r.x + r.width/2), cy = Math.round(r.y + r.height/2); const cover = document.elementFromPoint(cx, cy); return JSON.stringify({ cx, cy, w: Math.round(r.width), h: Math.round(r.height), isCanvas: cover === c, cover: cover ? cover.tagName + (cover.className ? "." + String(cover.className).split(" ")[0] : "") : null }); })()`));
  if (!still || !still.isCanvas || Math.abs(still.cx - geo.cx) > 4 || Math.abs(still.cy - geo.cy) > 4 || still.w !== geo.w || still.h !== geo.h) {
    fail(`${where}: التخطيط تحرّك بين القياس والسحب — القماش ${geo.w}×${geo.h} عند (${geo.cx},${geo.cy}) ثم ${still ? `${still.w}×${still.h} عند (${still.cx},${still.cy})` : "اختفى"}${still && !still.isCanvas ? ` و«${still.cover}» تحت الإصبع` : ""}؛ سحبٌ من إحداثية قديمة يقيس الهواء لا المشهد`);
    return;
  }
  const before = await shot(`reach-${route}-${vw.tag}-before`);
  const evR = await dragBy(1);
  const right = await shot(`reach-${route}-${vw.tag}-right`);
  const evL = await dragBy(-1);
  const left = await shot(`reach-${route}-${vw.tag}-left`);
  const dR = diffOf(before, right, crop), dL = diffOf(right, left, crop);
  // الحدّ ثلاثة أضعاف الضجيج المقيس في النافذة نفسها (قاعدة الصفائح هنا)، لا
  // عشرة: عشرة كانت تفشل مشهدًا يتحرّك فعلًا لأن أنيميشن الطبقات وحدها تعطي
  // 14953 في النافذة، وسحبٌ يدير الكرة يعطي 18173 — إشارة داخل الضجيج، والأداة
  // هي الخطأ لا العتبة. واللفتة النسبية ترفع الإشارة بلا مسّ العتبة.
  const limit = Math.max(500, floor * 3);
  // الإمالة: تُقرأ بالدرجات من القطب من مسبار القراءة فقط (window.__sceneTilt)،
  // لا من فرق بكسلات. الفرق يقيس الصورة لا الزاوية: عند القطب يدور السموت فينقلب
  // المشهد بـ260654 بكسل بعد أن يكون قد توقّف فعلًا — قِيس ذلك، فأُبطل الحدس.
  // والسحب الرأسي يُكرَّر حتى تتوقّف القراءة، والتوقّف مرّتين هو الحدّ.
  const tiltAt = async () => { const v = await ev("window.__sceneTilt ? window.__sceneTilt() : null"); return v === null || v === undefined ? null : Number(v); };
  const dragV = async (dy) => {
    const cx = geo.cx, cy = geo.cy;
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 6; i++) {
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: cx, y: cy + Math.round((dy * i) / 6), button: "left", buttons: 1 });
      await sleep(40);
    }
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx, y: cy + dy, button: "left", buttons: 0, clickCount: 1 });
    await sleep(900);
  };
  const t0 = await tiltAt();
  if (t0 === null) fail(`${where}: لا مسبار إمالة — لا تُقاس الزاوية`);
  else {
    let prev = t0, up = 0, upDeg = t0;
    for (let i = 1; i <= 6; i++) {
      await dragV(-120);
      const cur = await tiltAt();
      up = i; upDeg = cur;
      if (Math.abs(cur - prev) < 0.2) { upDeg = cur; break; }
      prev = cur;
    }
    let prev2 = upDeg, down = 0, downDeg = upDeg;
    for (let i = 1; i <= 8; i++) {
      await dragV(120);
      const cur = await tiltAt();
      down = i; downDeg = cur;
      if (Math.abs(cur - prev2) < 0.2) break;
      prev2 = cur;
    }
    lines.push(`   ${where}: إمالة ${t0}° ← ${upDeg}° بعد ${up} سحبة رفع ← ${downDeg}° بعد ${down} سحبة خفض`);
    // الحدّ خمس درجات من القطب و93.6 من الأسفل: لا تصعد إلى القطب (حيث ينقلب
    // السموت) ولا تنزل تحت الأفق.
    // الحدّان يُقاسان على الطرفين المقيسين لا على اسم المرحلة: المرحلة الأولى
    // تبلغ السقف والثانية تبلغ الأرضية، فاختبار «upDeg < 4.5» لم يكن يُقرأ أبدًا
    // — كشفه نبات الإمالة: أُزيل الحدّ من ستّ حزم وبقيت البوّابة خضراء.
    const lo = Math.min(upDeg, downDeg), hi = Math.max(upDeg, downDeg);
    if (lo < 4.5) fail(`${where}: الإمالة صعدت إلى ${lo}° — دون حدّ 5° من القطب، وعند القطب ينقلب السموت`);
    if (hi > 94.1) fail(`${where}: الإمالة نزلت إلى ${hi}° — تحت الأفق، والحدّ 93.6°`);
    if (up >= 6 && Math.abs(upDeg - t0) < 0.2) fail(`${where}: الإمالة لم تتغيّر أصلًا بالسحب الرأسي (${t0}° ثابتة) — الإيماءة لا تصل`);
  }
  // التخميد: تُقرأ الزاوية كل 100 مللي ثانية بعد رفع الإصبع، بلا انتظار استقرار
  // (وإلا قِيس الانتظار لا الحركة). الانزلاق مجموع ما تحرّكته الكاميرا بعد
  // الرفع بالدرجات، والسكون أول قراءة تهبط حركتها تحت 0.05°. والزمن زمنٌ
  // مرسوم: إطارات × dt، ومعدّل الإطارات يُطبع بجانبه — كما في check:tapradius:3.
  const settleScene = async () => {
    // الزمن من حلقة المشهد نفسه (window.__sceneFrames) لا من عدّ إطارات خارجي:
    // عدُّ rAF من الصفحة أعطى 0–4 إطار/ث في متصفّح رأس فقُرئ تخميدٌ لم يستقرّ في
    // صفحة تستقرّ. وحدقة الصفحة هي مصدر زمنها.
    await ev("(() => { const f = window.__sceneFrames; if (f) { window.__s0 = { n: f.n, t: f.t }; } return 1; })()");
    const cx = geo.cx, cy = geo.cy;
    await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cx, y: cy, button: "left", buttons: 1, clickCount: 1 });
    for (let i = 1; i <= 6; i++) {
      await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: cx + Math.round((D * i) / 6), y: cy, button: "left", buttons: 1 });
      await sleep(40);
    }
    await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cx + D, y: cy, button: "left", buttons: 0, clickCount: 1 });
    // القراءة كل 100 مللي ثانية، بلا انتظار استقرار — وإلا قِيس الانتظار لا الحركة.
    const series = [];
    for (let i = 0; i < 60; i++) {
      await sleep(100);
      const r = JSON.parse(await ev(`JSON.stringify({ n: window.__sceneFrames.n, t: window.__sceneFrames.t, a: window.__sceneAz(), p: window.__sceneTilt() })`));
      series.push(r);
      if (series.length >= 8) {
        const tail = series.slice(-6);
        let calm = true;
        for (let k = 1; k < tail.length && calm; k++) if (Math.abs(tail[k].a - tail[k-1].a) >= 0.05 || Math.abs(tail[k].p - tail[k-1].p) >= 0.05) calm = false;
        if (calm) break;
      }
    }
    let coast = 0, frames = null, drawn = null;
    for (let i = 1; i < series.length; i++) {
      const m = Math.abs(series[i].a - series[i-1].a) + Math.abs(series[i].p - series[i-1].p);
      if (frames === null && m < 0.05) { frames = series[i].n - series[0].n; drawn = (series[i].t - series[0].t) / 1000; }
      if (frames === null) coast += m;
    }
    const first = series[0], last = series[series.length - 1];
    const spanF = last.n - first.n, spanT = (last.t - first.t) / 1000;
    return { coast: Math.round(coast * 10) / 10, frames, drawn, fps: spanT > 0 ? Math.round((spanF / spanT) * 10) / 10 : 0, samples: series.length };
  };
  // قسم التخميد لا يُشغَّل افتراضيًّا بعد: قياسه الأول كان يقيس المتصفّح لا المشهد
  // (0–4 إطار/ث)، وصار يقرأ الزمن من حلقة المشهد نفسه (window.__sceneFrames) لكنه
  // لم يُشغَّل منذ ذلك التعديل. يُشغَّل بـSCENE_SETTLE=1 حتى يُثبت، ثم يصير افتراضيًّا.
  // الصمت عن قسمٍ لم يُشغَّل هو نفسه عيب: السطر يقول ذلك في كل تشغيل.
  const RUN_SETTLE = process.env.SCENE_SETTLE === "1";
  if (!RUN_SETTLE) lines.push(`   ${where}: التخميد غير مقيس في هذا التشغيل (SCENE_SETTLE=1 يشغّله) — الزمن من حلقة المشهد لا من عدّ خارجي`);
  const st = RUN_SETTLE ? await settleScene() : null;
  const measurable = st ? st.fps >= 20 : false;
  // يُطبع فورًا لا في آخر الملف: الفحص يمرّ على ستة تركيبات، وتشغيل يُقتل في منتصفه
  // كان يترك قياس التخميد في الذاكرة وحدها — قِيس ذلك مرّتين (105 ث و100 ث، بلا سطر).
  if (st) { const line = `   ${where}: تخميد — انزلاق ${st.coast}° · ${st.frames ?? "—"} إطارًا · ${st.drawn === null ? "—" : st.drawn.toFixed(2)} ث مرسومة · ${st.fps} إطار/ث (حلقة المشهد)`; lines.push(line); console.log(line); }
  if (st && !measurable) {
    lines.push(`   ${where}: التخميد لم يُحكم — ${st.fps} إطار/ث أقلّ من 20، فزمن الإطار يقيس الجهاز لا السلوك`);
  } else if (st) {
    if (st.drawn !== null && st.drawn > 1.5) fail(`${where}: التخميد لم يستقرّ في 1.5 ث مرسومة — ${st.drawn.toFixed(2)} ث (${st.frames} إطارًا عند ${st.fps} إطار/ث)`);
    if (st.coast > 40) fail(`${where}: انزلاق التخميد ${st.coast}° بعد رفع الإصبع — الحدّ 40°`);
  }
  lines.push(`   ${where}: قماش ${geo.w}×${geo.h} · نقاط حرّة ${geo.free}/${geo.total} · مقياس ${geo.scale ?? 1} · الوسط قماش · ضجيج ${floor} · لفتة ${D}px · يمين ${dR} · يسار ${dL} · الحدّ ${limit} · أحداث ${evR.down}/${evR.move}/${evR.up} تحت «${evR.hit}»`);
  // إيماءة لم تُسلَّم ليست عيب مشهد: تُقال باسمها حتى لا تُقرأ كعيب تصميم.
  const delivered = evR.down > 0 && evR.move >= 4;
  if (!delivered && (dR < limit || dL < limit)) {
    fail(`${where}: الإيماءة لم تصل القماش — ${evR.down} ضغط و${evR.move} تحريك و${evR.up} رفع، و«${evR.hit}» تحت نقطة البداية؛ القياس على مشهد لا يُسحب أصلًا لا يُقرأ عيبًا فيه`);
  }
  if (delivered && dR < limit) fail(`${where}: سحب ${D} بكسل يمينًا وصل القماش (${evR.move} تحريك) ولم يحرّك المشهد بما يفوق الضجيج — ${dR} بكسل والحدّ ${limit} (ضجيج ${floor})`);
  if (delivered && dL < limit) fail(`${where}: سحب يسار بعد يمين وصل القماش (${evL.move} تحريك) ولم يغيّر الموضع — ${dL} بكسل والحدّ ${limit} (ضجيج ${floor})`);
};
if (TILT_PLANT) {
  await send("Fetch.enable", { patterns: [{ urlPattern: "*/assets/Volcano-*.js", requestStage: "Request" }, { urlPattern: "*/assets/Earthquake-*.js", requestStage: "Request" }, { urlPattern: "*/assets/EarthLayers-*.js", requestStage: "Request" }] });
}
if (ONLY.length) lines.push(`· مُرشَّح: ${SCENES.length} مشهدًا (${SCENES.join("، ")}) × ${WIDTHS.length} عرضًا (${WIDTHS.map((v) => v.tag).join("، ")}) — هذا ليس الفحص الكامل`);
for (const route of SCENES) for (const vw of WIDTHS) await reach(route, vw);
if (TILT_PLANT) {
  if (!tiltPatched) { console.error("✗ نبات الإمالة لم يجد ما يعدّله في الحزم المخدومة — البوّابة لا ترى ما وُجدت لتراه"); process.exit(1); }
  const reds = failures.filter((f) => f.includes("صعدت إلى"));
  if (!reds.length) { console.error(`✗ نبات الإمالة أزال الحدّ (${tiltPatched} حزمة) وما زالت البوّابة خضراء — النبات لم يُحدث أثره`); process.exit(1); }
  console.error(`PLANT tilt: أُزيل الحدّ من ${tiltPatched} حزمة ← ${reds.length} إخفاقًا باسمه، أوّلها: ${reds[0]}`);
  process.exit(1);
}
await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 1, mobile: true });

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
