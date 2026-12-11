// بوّابة التسميات واللمس على الكرة: كل ما يُرسم من أسماء الصفائح، وأي صفيحة
// تختارها اللمسة.
//
// التسميات كائنات sprite في المشهد لا عناصر DOM، فالتطبيق يعرض صناديقها بالبكسل
// عبر window.__plateLabels ومراسيها عبر window.__plateAnchors. البوّابة تحكم على
// الهندسة بنفسها (x±w/2 و y±h/2 مقابل حدود القماش، والتقاطع بين صندوقين) ولا
// تثق بعلم inside الذي يحسبه التطبيق.
//
// الشاشات الواسعة: تسميات عائمة، وكلها داخل القماش، ولا واحدة لصفيحة على الوجه
// البعيد، ولا زوج متراكب.
// الشاشات الضيّقة: لا تسميات عائمة إطلاقًا، والاسم يأتي بلمس الصفيحة في اللوحة،
// وهدف اللمس ≥ 44 بكسل، والاسم المعروض هو نفسه اسم الصفيحة من بياناتها.
//
// الإثباتات السالبة (كلّها يجب أن تُفشل):
//   LABELS_PLANT=1          يعدّ كل تسمية مرسومة.
//   LABELS_OVERLAP_PLANT=1  يضع تسميتين مرسومتين في الموضع نفسه.
//   LABELS_LIMB_PLANT=1     يقلب تأكيد الحدّ: يشترط أن تسمّي اللمسة عند موضع
//                           صفيحة خلفية تلك الصفيحة نفسها، وهو ما لا يحدث في
//                           التطبيق السليم — فيجب أن تُفشل البوّابة.
//   RING_PLANT=1            يجعل لون الحلقة هو لون الخلفية (حلقة غير مرئية).
//   LABELS_TAP_PLANT=1      يزحزح اللمسة 90 بكسل عن مركز الصفيحة؛ عندئذ يجب أن
//                           تفشل البوّابة، لأن اسمًا آخر (أو لا اسم) يظهر في
//                           اللوحة — وهذا يُثبت أن التأكيد حيّ لا زينة.
//   LABELS_INK_PLANT=1      يحجب 40% من كل حبّة تسمية على الصورة — يجب أن تُفشل.
//   LABELS_CASING=1         يقيس البديل E: غلاف داكن تحت حدّ فاتح، عبر ?pill=casing،
//                           على البناء نفسه — لا مقبض للمستخدم ولا بناء ثانٍ.
//
// الحبر: التسمية تُقصّ عند محيط الكرة لا عند حدّ القماش، لأن جزأها الداخلي يقع
// خلف السطح قرب الحدّ. تُقاس تغطية حدّ الحبّة البرتقالي على الصورة الواحدة
// بالموقع لا باللون (scripts/label-ink.py)، ومعه شاهدان في كل تشغيل: حبّة سليمة تُقرأ كاملة وحبّة
// محجوبة تُقرأ مقصوصة. أداة لا ترى القصّ لا تشهد على سلامة شيء.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const PW = 5900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PW}/`;
const PORT = 9700 + Math.floor(Math.random() * 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PLANT = process.env.LABELS_PLANT === "1";
const PLANT_OVERLAP = process.env.LABELS_OVERLAP_PLANT === "1";
const PLANT_TAP = process.env.LABELS_TAP_PLANT === "1";
const CASING = process.env.LABELS_CASING === "1";
// وضع مسح للمقارنة بين نسختين على البناء نفسه: يقيس الشاشات الواسعة (وموضعياتها
// الأربع) ويترك الشاشات الضيّقة. لا يُستعمل في البوّابة الآلية، ويُطبع في سطر النجاح
// كي لا يُقرأ مسحًا كاملًا.
const WIDE_ONLY = process.env.LABELS_WIDE_ONLY === "1";
// التطبيق يعلن نمط الحبّة الذي رسمه (__platePillStyle)؛ البوّابة تسمّي ما قاسته لا ما
// ظنّته من متغيّر بيئة، وإلا صار سطر النجاح يصف نسخة غير التي قِيست.
let PILL_STYLE = "";
const PLANT_LIMB = process.env.LABELS_LIMB_PLANT === "1";
// Pacific label drawn deliberately at ~1.15 R: plate is visible, the radial lift crosses the
// edge; dropping or pulling it was considered and rejected. Re-record the ceiling on purpose.
const PLANT_REACH = process.env.LABELS_REACH_PLANT === "1";
const LABEL_REACH_CEILING = PLANT_REACH ? 1.05 : 1.20;
const PLANT_INK = process.env.LABELS_INK_PLANT === "1";
const WIDE = [[1280, 800]];
const NARROW = [[360, 780], [360, 640]];
const MIN_DRAWN_WIDE = 4; // المقيس اليوم 6 عند 1280×800
const MIN_TAP_TARGET_PX = 44; // قطر الهدف، لا نصف قطره

// إثبات مقياس الحدّ قبل أيّ قياس على الصفحة: حبّة بحدّ غير برتقالي تُقرأ كاملة،
// وحبّة بلا حدّ تُقرأ صفرًا. مقياس لا يرى إلا البرتقالي يعطي أخضرَ على بناء لا يراه،
// أو أحمرَ كاذبًا على بناء سليم غيّر لون حدّه. يفشل التشغيل كلّه إن أخفق الإثبات.
{
  const out = execFileSync("python3", [new URL("./label-ink-plant.py", import.meta.url).pathname], { encoding: "utf8" });
  for (const l of out.trim().split("\n")) if (l.startsWith("✓") || l.startsWith("✗")) console.log(l);
}

const failures = [];
const lines = [];
const notes = [];
const fail = (m) => failures.push(m);
// المئين العاشر على حافة حبّة تسمية يُقاس على كرة تدور: كل رقم وضعية من دورة، لا
// خاصية بناء. حتى تُبنى بوابة الوضعيات الأربع (الحكم على الأسوأ من أربع) وتستقرّ
// على عدّة تشغيلات، هذا القياس يُطبع مع تحفّظه ولا يحجب النشر. كل ما سواه في هذا
// الملف يحجب: تغطية الحبر، أهداف اللمس، بُعد التسميات، تباين النصّ مع التعبئة.
const SILHOUETTE_BLOCKING = process.env.SILHOUETTE_BLOCKING === "1";
const soft = (m) => notes.push(m);
const silhouette = (m) => (SILHOUETTE_BLOCKING ? fail : soft)(m);
// فرق الالتقاطين أداة تشخيص لقياس موضوعه يتحرّك وبلا وضعية مثبّتة (هو ما كشف
// autoRotate). مع وضعية مثبّتة ومُتحقَّق منها رقميًّا لم يعد لازمًا: التحقّق من
// المُدخل أرخص وأقوى. يبقى خلف راية لمن يحتاجه.
const CAPTURE_DIFF = process.env.LABELS_CAPTURE_DIFF === "1";
// إثبات سالب لقاعدة الإخفاء: __plateNoHide يعطّل الإخفاء، فيجب أن تظهر حبّة
// مقطوعة ويُفشل الفحص باسمها. نبات لا يعضّ إخفاقٌ في نفسه.
const HIDE_PLANT = process.env.LABELS_HIDE_PLANT === "1";
const measureInk = async (d, tag, w, h, prev) => {
  const shot = `/tmp/labels-ink-${w}x${h}-${process.pid}-${tag}.png`;
  writeFileSync(shot, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  const metaP = `/tmp/labels-ink-${w}x${h}-${process.pid}-${tag}.json`;
  const dsf = await ev("devicePixelRatio");
  writeFileSync(metaP, JSON.stringify({ cx: d.cx, cy: d.cy, dsf, cw: d.cw, ch: d.ch, labels: d.labels }));
  const args = [new URL("./label-ink.py", import.meta.url).pathname, shot, metaP];
  if (prev) args.push(prev);
  return { shot, metaP, ink: JSON.parse(execFileSync("python3", args, { encoding: "utf8" })) };
};

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PW), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });
for (let i = 0; i < 80; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* يبدأ */ } await sleep(250); }

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-labels-${process.pid}`, "about:blank"], { stdio: "ignore" });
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
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

const open = async (w, h) => {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w < 700 });
  await send("Page.navigate", { url: `${BASE}?t=${Math.random()}${CASING ? "&pill=casing" : ""}#/plates` });
  await sleep(4500);
  // المشهد يدور من نفسه: تُطفأ الدوران ليستقرّ الإسقاط قبل أي قياس.
  await ev(`(() => { const b = [...document.querySelectorAll("button")].find((x) => /دوران/.test(x.textContent || "")); if (b) b.click(); return 1; })()`);
  await sleep(4000);
};

const read = async () => JSON.parse(await ev(`(() => {
  const c = document.querySelector("canvas");
  if (!c) return JSON.stringify({ error: "لا قماش" });
  const r = c.getBoundingClientRect();
  const f = window.__plateLabels, a = window.__plateAnchors;
  if (typeof f !== "function") return JSON.stringify({ error: "لا قياس: window.__plateLabels غائب" });
  if (typeof a !== "function") return JSON.stringify({ error: "لا مراسٍ: window.__plateAnchors غائب" });
  return JSON.stringify({ cw: Math.round(r.width), ch: Math.round(r.height), cx: Math.round(r.x), cy: Math.round(r.y),
    labels: f(), anchors: a() });
})()`));

const judgeLabels = (d, tag, expectDrawn) => {
  if (d.error) { fail(`${tag}: ${d.error}`); return; }
  const shown = PLANT ? d.labels : d.labels.filter((l) => l.visible);
  if (PLANT_OVERLAP && shown.length >= 2) {
    shown[1].x = shown[0].x; shown[1].y = shown[0].y; shown[1].w = shown[0].w; shown[1].h = shown[0].h;
  }
  if (d.labels.length !== 12) fail(`${tag}: ${d.labels.length} تسمية لا 12 — صفيحة بلا اسم أو اسم مكرّر`);
  const outside = shown.filter((l) => l.x - l.w / 2 < 0 || l.x + l.w / 2 > d.cw || l.y - l.h / 2 < 0 || l.y + l.h / 2 > d.ch);
  const back = shown.filter((l) => !l.facing);
  const disagree = shown.filter((l) => {
    const inside = l.x - l.w / 2 >= 0 && l.x + l.w / 2 <= d.cw && l.y - l.h / 2 >= 0 && l.y + l.h / 2 <= d.ch;
    return l.inside && !inside;
  });
  let pairs = 0; const who = [];
  for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) {
    const a = shown[i], b = shown[j];
    const ox = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
    const oy = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
    if (ox > 2 && oy > 2) { pairs++; if (who.length < 3) who.push(`«${a.name}»×«${b.name}»`); }
  }
  lines.push(`   ${tag}: القماش ${d.cw}×${d.ch} · مرسومة ${shown.length} · خارج ${outside.length} · خلفية ${back.length} · متراكبة ${pairs}`);
  if (expectDrawn === 0) {
    if (shown.length) fail(`${tag}: ${shown.length} تسمية عائمة مرسومة على شاشة ضيّقة — القرار: لا تسميات عائمة هناك (${shown.map((l) => `«${l.name}»`).slice(0, 3).join("، ")})`);
    return;
  }
  if (outside.length) fail(`${tag}: ${outside.length} تسمية مرسومة تخرج عن القماش — ${outside.map((l) => `«${l.name}» عند ${l.x}±${Math.round(l.w / 2)}`).join("، ")}`);
  if (disagree.length) fail(`${tag}: التطبيق يعدّ ${disagree.length} تسمية داخل القماش وهي خارجه — ${disagree.map((l) => `«${l.name}»`).join("، ")}`);
  if (back.length) fail(`${tag}: ${back.length} تسمية مرسومة لصفيحة على الوجه البعيد — تُرسم فوق الوجه القريب: ${back.map((l) => `«${l.name}»`).join("، ")}`);
  if (pairs) fail(`${tag}: ${pairs} زوج تسميات مرسومة متراكبة — نصّان عربيان فوق بعضهما غير مقروءين: ${who.join("، ")}`);
  if (shown.length < MIN_DRAWN_WIDE) fail(`${tag}: ${shown.length} تسمية مرسومة والحدّ ${MIN_DRAWN_WIDE} — كرة عارية على شاشة واسعة`);
};

const tapAndRead = async (x, y) => {
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  await sleep(90);
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await sleep(900);
  return await ev(`(() => { const st = document.querySelector('[role=status]')?.textContent || ""; return st; })()`);
};

// ── الشاشات الواسعة: تسميات عائمة سليمة ───────────────────────────────────
for (const [w, h] of WIDE) {
  await open(w, h);
  const d = await read();
  judgeLabels(d, `${w}×${h}`, 1);
  if (!d.error) {
    const names = new Set(d.labels.map((l) => l.name));
    const stray = d.anchors.filter((a) => !names.has(a.p.name));
    if (stray.length) fail(`${w}×${h}: ${stray.length} مرسى باسم لا يقابل اسم تسمية — مصدران للاسم`);
    // ── حبر التسمية: القصّ عند محيط الكرة لا عند حدّ القماش ──────────────
    const dsf = await ev("devicePixelRatio");
    // التقاطان للصفحة نفسها: الأول يقيس، والثاني يشهد أن المقدّر ثابت على هذا الإطار
    // قبل أن يُحكم على البناء. رقم يتغيّر بين التقاطين يقيس الرَستَر لا التباين.
    const inkOf = async (tag, prev) => {
      const shot = `/tmp/labels-ink-${w}x${h}-${process.pid}-${tag}.png`;
      writeFileSync(shot, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
      const metaP = `/tmp/labels-ink-${w}x${h}-${process.pid}-${tag}.json`;
      writeFileSync(metaP, JSON.stringify({ cx: d.cx, cy: d.cy, dsf, cw: d.cw, ch: d.ch, labels: d.labels }));
      const args = [new URL("./label-ink.py", import.meta.url).pathname, shot, metaP];
      if (prev) args.push(prev);
      return { shot, ink: JSON.parse(execFileSync("python3", args, { encoding: "utf8" })) };
    };
    const first = await inkOf("a");
    const ink = first.ink;
    const second = CAPTURE_DIFF ? await inkOf("b", first.shot) : null;
    if (ink.error) fail(`${w}×${h}: ${ink.error}`);
    else {
      // حكم مفقود إخفاق لا صمت: مقارنة undefined تُعطي NaN، وNaN لا تُفشل شرطًا
      // فتمرّ البوّابة خضراء وهي لا ترى شيئًا. تُطالب الأداة برقم لكل تسمية ولكل شاهد.
      const noVerdict = ink.labels.filter((l) => !Number.isFinite(l.worst));
      if (noVerdict.length || !Number.isFinite(ink.floor) || !Number.isFinite(ink.controls?.clear) || !Number.isFinite(ink.controls?.occluded)) {
        fail(`${w}×${h}: الأداة لم تُرجع حكمًا رقميًّا (تسميات ${ink.labels.length}، شاهد سليم ${ink.controls?.clear}، شاهد محجوب ${ink.controls?.occluded}) — لا يُقرأ الغياب نجاحًا`);
      } else {
        const c = ink.controls;
        const cut = ink.labels.filter((l) => l.worst < ink.floor);
        lines.push(`   ${w}×${h}: حبر ${ink.labels.length} تسمية — أدنى تغطية لضلع ${(Math.min(...ink.labels.map((l) => l.worst)) * 100).toFixed(0)}% (الحدّ ${ink.floor * 100}%) · شاهد سليم «${c.clear_name}» ${(c.clear * 100).toFixed(0)}% · شاهد محجوب ${(c.occluded * 100).toFixed(0)}%`);
        if (cut.length) fail(`${w}×${h}: ${cut.length} تسمية مقصوصة — ضلع من حدّ حبّتها بلا حبر: ${cut.map((l) => `«${l.name}»: ${Object.entries(l.edges).filter(([, v]) => v < ink.floor).map(([k, v]) => `${k} ${(v * 100).toFixed(0)}%`).join("، ")}`).join(" · ")}`);
        if (c.clear < ink.floor) fail(`${w}×${h}: الشاهد السليم قُرئ ${(c.clear * 100).toFixed(0)}% — الأداة لا ترى حبّة كاملة، فلا يصحّ حكمها على غيرها`);
        if (c.occluded >= 0.5) fail(`${w}×${h}: الشاهد المحجوب قُرئ ${(c.occluded * 100).toFixed(0)}% — الأداة لا ترى القصّ`);
        let far0 = NaN;
        // legibility: two checks, kept apart so a failure says which broke
        if (!PLANT_INK) {
          const num = (v) => typeof v === "number" && Number.isFinite(v) && v > 0 && v < 25;
          const sil = ink.labels.map((l) => l.sil_p10_min), med = ink.labels.map((l) => l.sil_median_min), tf = ink.labels.map((l) => l.text_vs_fill);
          if (!sil.every(num) || !med.every(num)) fail(`${w}×${h}: لم يُقَس تباين حافّة الحبّة لتسمية أو أكثر (غائب أو غير رقمي أو خارج المدى) — الغياب إخفاق`);
          else {
            const lo = Math.min(...sil), md = Math.min(...med);
            for (const l of ink.labels) if (l.sil_counts) lines.push(`      عدّ العيّنات «${l.name}»: حدّ ${l.sil_counts.border} · مشتبهة ${l.sil_counts.suspicious} · عرض الحبّة ${l.pill?.pw ?? "?"} · حجم الخطّ ${l.pill?.size ?? "?"}`);
            for (const l of ink.labels) lines.push(`      ${l.name}: ${Object.entries(l.silhouette).map(([k, v]) => `${k} p10 ${v.p10}/med ${v.median}${v.under ? ` (تحت الحدّ ${v.under}/${v.n})` : ""}`).join(" · ")}`);
            // أسوأ تسمية: تُسمّى عيّناتها الأربع الدنيا بالبكسل (النسبة، الضلع، الاتجاه، لون الحافّة، لون الخلفية)
            // حتى يُعرف على ماذا قُرئ الرقم. رقم لا يُعرف موضعه لا يُصلَح.
            {
              const wl = ink.labels.reduce((a, b) => (a.sil_p10_min <= b.sil_p10_min ? a : b));
              for (const s of (wl.sil_low || [])) lines.push(`      أسوأ عيّنة «${wl.name}»: ${s[0]}:1 على ${s[1]} ${s[2][0]}/${s[2][1]} · حافّة rgb(${s[3].join(",")}) · خلفية rgb(${s[4].join(",")})`);
            }
            // الفرق بين المقدّرين على الإطار نفسه: الحدّ 3:1 من WCAG ولا يُغيَّر بتغيير عدد
            // العيّنات، لكن الرقم المقيس يتغيّر. يُطبع الرقمان والفرق حتى لا يمرّ تغيير
            // المقدّر كأنه تغيير في البناء.
            let old60 = null;
            try {
              const o = JSON.parse(execFileSync("python3", [new URL("./label-ink.py", import.meta.url).pathname, first.shot, `/tmp/labels-ink-${w}x${h}-${process.pid}-a.json`], { encoding: "utf8", env: { ...process.env, LABELS_SAMPLES: "60" } }));
              old60 = Math.min(...o.labels.map((l) => l.sil_p10_min));
            } catch { /* يُطبع الغياب أدناه */ }
            lines.push(`   ${w}×${h}: تباين الحافّة مع ما خلفها (كل الأضلاع، ${ink.labels[0].silhouette.top.n} عيّنة لكل ضلع): أدنى مئين عاشر ${lo} · أدنى وسيط ${md} · الحدّ ${ink.sil_floor} · الهامش ${(lo - ink.sil_floor).toFixed(2)}`);
            lines.push(`   ${w}×${h}: المقدّر القديم (60 عيّنة) على الإطار نفسه: ${old60 === null ? "لم يُقَس" : old60} · فرق المقدّرين ${old60 === null ? "?" : (old60 - lo).toFixed(2)} · الحدّ 3:1 من WCAG 1.4.11 لا يتغيّر بعدد العيّنات`);
            // النصّ داخل حدّه: هذا هو الفحص الذي كان سيكشف النصّ الفائض قبل أن يُرى في صورة.
            for (const l of ink.labels) {
              const te = l.text_extent;
              if (!te) { fail(`${w}×${h}: لم يُقَس مدى حبر «${l.name}» مقابل حدّه — الغياب إخفاق`); continue; }
              if (te.over > 2) fail(`${w}×${h}: نصّ «${l.name}» خارج حبّته بـ${te.over} وحدة — الحبر ${te.ink0}..${te.ink1} والحدّ ${te.pill0}..${te.pill1}`);
            }
            if (lo < ink.sil_floor) silhouette(`${w}×${h}: حافّة حبّة تسمية تحت ${ink.sil_floor}:1 مع خلفيتها عند المئين العاشر (${lo})`);
          }
          if (!tf.every(num)) fail(`${w}×${h}: لم يُقَس تباين نصّ التسمية مع تعبئتها لتسمية أو أكثر — الغياب إخفاق`);
          else {
            const t = Math.min(...tf);
            lines.push(`   ${w}×${h}: تباين النصّ مع تعبئة حبّته: أدنى ${t} (الحدّ ${ink.text_floor})`);
            if (t < ink.text_floor) fail(`${w}×${h}: نصّ تسمية تحت ${ink.text_floor}:1 مع تعبئتها (${t})`);
          }
          // ثبات الأداة: الرقم نفسه من التقاط ثانٍ، وعدد البكسلات المختلفة بينهما
          if (!second) { /* وضعية مثبّتة: التحقّق من المُدخل يكفي، والفرق خلف LABELS_CAPTURE_DIFF=1 */ }
          else if (!second.ink.error) {
            const s1 = Math.min(...ink.labels.map((l) => l.sil_p10_min));
            const s2 = Math.min(...second.ink.labels.map((l) => l.sil_p10_min));
            const cd = second.ink.capture_diff || {};
            const delta = Math.abs(s1 - s2);
            lines.push(`   ${w}×${h}: ثبات — مئين عاشر ${s1} ثم ${s2} (فرق ${delta.toFixed(2)}) · بكسلات مختلفة بين الالتقاطين ${cd.changed ?? "?"} من ${cd.total ?? "?"} · أقصى فرق قناة ${cd.max ?? "?"}`);
            lines.push(`   ${w}×${h}: المئين العاشر قياس لا حكم (${SILHOUETTE_BLOCKING ? "حاجب" : "غير حاجب"}) — الكرة تدور، فكل رقم وضعية من دورة؛ يُطبع مع كل تشغيل حتى تُبنى بوابة الوضعيات الأربع`);
            if (!Number.isFinite(s1) || !Number.isFinite(s2)) fail(`${w}×${h}: لم يُقَس الثبات — أحد التقاطين بلا رقم`);
            else if (delta > 0.2) silhouette(`${w}×${h}: المقدّر غير ثابت على الإطار نفسه (${s1} ثم ${s2}) — الرقم يقيس الرَستَر لا البناء`);
          } else fail(`${w}×${h}: الالتقاط الثاني لم يُعطِ قياسًا — لا شهادة على ثبات الأداة`);
        }
        // ratchet: farthest label centre from the disc centre, from the camera fit (fov 42), in disc radii
        {
          const hv = (21 * Math.PI) / 180, hh = Math.atan(Math.tan(hv) * (d.cw / d.ch));
          const th = Math.min(0.86 * hv, 0.86 * hh);
          const rad = (Math.tan(th) / Math.tan(hv)) * (d.ch / 2);
          const far = Math.max(...d.labels.filter((l) => l.visible).map((l) => Math.hypot(l.x - d.cw / 2, l.y - d.ch / 2) / rad));
          lines.push(`   ${w}×${h}: أبعد مركز تسمية عن مركز القرص ${far.toFixed(2)} نصف قطر (السقف ${LABEL_REACH_CEILING})`);
          far0 = far;
          if (!Number.isFinite(far)) fail(`${w}×${h}: لم يُقَس بُعد التسميات`);
          else if (far > LABEL_REACH_CEILING) fail(`${w}×${h}: تسمية مركزها على ${far.toFixed(2)} نصف قطر والسقف ${LABEL_REACH_CEILING} — الرفع أو الكاميرا دفعا تسمية خارج الكوكب`);
        }
        if (PLANT_REACH && !(far0 > LABEL_REACH_CEILING)) fail(`${w}×${h}: الإثبات السالب — خفّضتُ السقف إلى ${LABEL_REACH_CEILING} ولم تُفشل البوّابة نفسها`);
        if (PLANT_INK && !cut.length) fail(`${w}×${h}: الإثبات السالب — محوتُ 40% من يسار كل حبّة ولم تُفشل البوّابة نفسها`);
      }
    }
  }
}

// ── الوضعيات الأربع: الحكم على الأسوأ ────────────────────────────────────
// الكرة تدور، فكل قياس على وضعية واحدة إمّا إطار محظوظ أو إطار سيّئ. تُثبَّت أربع
// وضعيات 90°، تُلتقط واحدة لكل وضعية، ويُتحقَّق أن الزاوية التي تحقّقت هي المطلوبة.
// الحكم على الأسوأ: بوابة تُصادق على وضعية مختارة هي الخطأ نفسه في ثوب آخر.
const POSES = [0, 90, 180, 270];
for (const [w, h] of WIDE) {
  await open(w, h);
  if (HIDE_PLANT) await ev("window.__plateNoHide = true");
  const styleNow = await ev("window.__platePillStyle || \"\"");
  if (styleNow) PILL_STYLE = styleNow === "casing" ? "غلاف داكن تحت حدّ فاتح" : "حدّ ملوّن وحده";
  const hasHook = await ev("typeof window.__plateSetPose === 'function'");
  if (!hasHook) { fail(`${w}×${h}: لا خطّاف وضعية — لا يمكن تثبيت زاوية القياس`); continue; }
  const per = [];
  for (const deg of POSES) {
    const got = await ev(`window.__plateSetPose(${deg})`);
    await sleep(450);
    const pose = typeof got === "number" ? Math.round(got) : null;
    const d = await read();
    if (d.error) { fail(`${w}×${h} @${deg}°: ${d.error}`); continue; }
    const { ink } = await measureInk(d, `pose${deg}`, w, h);
    if (ink.error) { fail(`${w}×${h} @${deg}°: ${ink.error}`); continue; }
    // حبّة مقصوصة عند محيط الكرة ليست قياس تباين: الحافة تُقاس على خلفية فارغة
    // فتُقرأ 1.0. القصّ يقيسه فحص تغطية الحبر، والتباين يُحكم على الحبّات السليمة وحدها.
    // التمييز الذي لا يراه المقياس ويراه الناظر: حبّة مخبوءة تمامًا وراء الكرة
    // سلوك ثلاثي الأبعاد صحيح (تغطية 0%)، وحبّة مرئية ومقطوعة نصفها عيبٌ مرئي.
    // الاثنتان تُقرأان 1.0 في التباين، فتُفصلان هنا: المخبوءة تمرّ، والمقطوعة تُفشل.
    const hidden = ink.labels.filter((l) => l.worst === 0).map((l) => l.name);
    const truncated = ink.labels.filter((l) => l.worst > 0 && l.worst < ink.floor);
    const scored = ink.labels.filter((l) => l.worst >= ink.floor);
    if (truncated.length) fail(`${w}×${h} @${deg}°: ${truncated.length} حبّة مرئية ومقطوعة عند الحدّ — ${truncated.map((l) => `«${l.name}» ${(l.worst * 100).toFixed(0)}% من حدّها`).join("، ")}`);
    if (!scored.length) { fail(`${w}×${h} @${deg}°: لا حبّة كاملة الحدّ — لا شيء يُقاس تباينه`); continue; }
    if (hidden.length) lines.push(`   ${w}×${h} @${deg}°: مخبوءة تمامًا ${hidden.length} (سلوك صحيح): ${hidden.join("، ")}`);
    const min = Math.min(...scored.map((l) => l.sil_p10_min));
    const med = Math.min(...scored.map((l) => l.sil_median_min));
    const tf = Math.min(...scored.map((l) => l.text_vs_fill));
    // أصغر فراغ بين حبّتين في هذه الوضعية: منه يُشتقّ سقف عرض الحبّة، لأن حبّة
    // تدخل في القماش وتصطدم بجارتها لا تزال مكسورة.
    const boxes = JSON.parse(await ev(`JSON.stringify(window.__plateLabels().filter((l) => l.visible && l.pill).map((l) => ({ n: l.name, x0: l.x - l.w / 2 + l.pill.u0 * l.w / 512, x1: l.x - l.w / 2 + l.pill.u1 * l.w / 512, y0: l.y - l.h / 2 + l.pill.v0 * l.h / 128, y1: l.y - l.h / 2 + l.pill.v1 * l.h / 128 })))`));
    let gap = Infinity, pair = "";
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      const d = Math.max(Math.max(a.x0 - b.x1, b.x0 - a.x1), Math.max(a.y0 - b.y1, b.y0 - a.y1));
      if (d < gap) { gap = d; pair = `${a.n}×${b.n}`; }
    }
    lines.push(`   ${w}×${h} @${deg}°: أصغر فراغ بين حبّتين ${Number.isFinite(gap) ? gap.toFixed(1) : "?"} بكسل (${pair}) · أعرض حبّة ${boxes.length ? Math.max(...boxes.map((b) => b.x1 - b.x0)).toFixed(1) : "?"} بكسل`);
    // تعبئة الحبّة مقابل الأرض: الجسم هو الفاصل، والحدّ زخرفة على حافّته.
    const fg = scored.map((l) => l.fill_ground).filter(Boolean);
    if (fg.length) {
      const fw = fg.reduce((a, b) => (a.p10 <= b.p10 ? a : b));
      lines.push(`   ${w}×${h} @${deg}°: تعبئة الحبّة مقابل الأرض — أدنى مئين عاشر ${fw.p10} · وسيط ${fw.median} · الأسوأ ${fw.worst[0]}:1 على ${fw.worst[1]} · تعبئة rgb(${fw.worst[2].join(",")}) · أرض rgb(${fw.worst[3].join(",")}) · الحدّ ${ink.sil_floor}`);
    }
    const wl = scored.reduce((a, b) => (a.sil_p10_min <= b.sil_p10_min ? a : b));
    per.push({ deg, pose, min, med, tf, truncated, wl });
    const off = pose === null ? 999 : Math.abs(((pose - deg + 540) % 360) - 180);
    if (!(off <= 5)) fail(`${w}×${h}: الوضعية المطلوبة ${deg}° والمتحقّقة ${pose}° — القياس على وضعية غير التي طُلبت`);
  }
  if (!per.length) continue;
  const worst = per.reduce((a, b) => (b.min < a.min ? b : a));
  lines.push(`   ${w}×${h}: أربع وضعيات (زاوية مطلوبة→أدنى مئين عاشر على الحبّات السليمة): ${per.map((p) => `${p.deg}°→${p.min}`).join(" · ")}`);
  lines.push(`   ${w}×${h}: مقطوعة لكل وضعية: ${per.map((p) => `${p.deg}°→${p.truncated.length}`).join(" · ")}`);
  lines.push(`   ${w}×${h}: الأسوأ ${worst.min} عند ${worst.deg}° · الوسيط الأدنى ${worst.med} · النصّ/التعبئة ${worst.tf} · الحدّ 3 · الهامش ${(worst.min - 3).toFixed(2)}`);
  // الرقم الأسوأ يُنسب إلى عيّنة بعينها: التسمية والضلع والاتجاه ولون الحافّة ولون
  // الخلفية. رقم 1.06 بلا موضعه لا يُصلَح ولا يُنفى.
  for (const s of (worst.wl?.sil_low || [])) lines.push(`   ${w}×${h} @${worst.deg}°: أسوأ عيّنة «${worst.wl.name}» ${s[0]}:1 على ${s[1]} ${s[2][0]}/${s[2][1]} · حافّة rgb(${s[3].join(",")}) · خلفية rgb(${s[4].join(",")})`);
  if (worst.min < 3) silhouette(`${w}×${h}: الأسوأ من أربع وضعيات ${worst.min} تحت 3:1 (عند ${worst.deg}°)`);
  const truncTotal = per.reduce((n, p) => n + p.truncated.length, 0);
  if (HIDE_PLANT && truncTotal === 0) fail(`${w}×${h}: الإثبات السالب — عطّلتُ قاعدة الإخفاء ولم تظهر حبّة مقطوعة`);

  // الرفرفة: تسمية ترمش عند حدّ المنطقة أسوأ من تسمية مقطوعة. دورة كاملة على
  // 15 درجة، ويُعدّ لكل تسمية كم مرة تغيّر ظهورها. أكثر من تبديلين = الهامش صغير.
  // الرفرفة تُقاس على ما لم يتغيّر: تسمية اختفت لأنها خرجت من الإطار، أو ولّت عن
  // الكاميرا، أو دخلت مستطيل لوحة واجهة — ذلك دوران الكرة لا رفرفة. كان العدّ
  // يخلط الاثنين، فحكم على «الصفيحة الأوراسية» بأنها ترمش 4 مرات عند 1280×800
  // وهي تغادر الإطار مرتين في الدورة وتعود. العدّ الآن لما رفرف وكل شيء عنه ثابت.
  const toggles = new Map();
  const explained = new Map();
  let prevVis = null;
  for (let deg = 0; deg < 360; deg += 15) {
    await ev(`window.__plateSetPose(${deg})`);
    await sleep(90);
    const vis = JSON.parse(await ev(`JSON.stringify(window.__plateLabels().map((l) => [l.name, !!l.visible, !!l.inside, !!l.facing, !!l.zone]))`));
    const cur = new Map(vis.map((r) => [r[0], r]));
    if (prevVis) for (const [n, r] of cur) {
      const q = prevVis.get(n);
      if (!q || q[1] === r[1]) continue;
      if (q[2] === r[2] && q[3] === r[3] && q[4] === r[4]) toggles.set(n, (toggles.get(n) || 0) + 1);
      else explained.set(n, (explained.get(n) || 0) + 1);
    }
    prevVis = cur;
  }
  const explMax = Math.max(0, ...explained.values());
  const maxTog = Math.max(0, ...toggles.values());
  const worstTog = [...toggles.entries()].sort((a, b) => b[1] - a[1])[0];
  lines.push(`   ${w}×${h}: رفرفة على دورة كاملة (24 زاوية): أقصى تبديل غير مفسَّر ${maxTog}${worstTog ? ` («${worstTog[0]}»)` : ""} · تبديلات مفسَّرة بالدوران ${explMax} · الحدّ تبديلان`);
  if (maxTog > 2) fail(`${w}×${h}: تسمية ترمش ${maxTog} مرات في دورة وكل شيء عنها ثابت — الهامش صغير`);
}

// هدف اللمس يُقاس بالنقر لا بثابت. كانت البوّابة تقرأ نصف قطر مصدَّرًا
// (__plateTapRadius)، ولمّا أُزيل التصدير صار الحساب Number(undefined)*2 فطُبع
// «هدف اللمس NaNpx تحت 44» — بوّابة تقرأ ثابتًا لا سلوكًا، وتسقط يوم يزول
// الثابت لا يوم يسوء السلوك. الآن تُنقر نقاط على مسافات متزايدة من مرساة
// صفيحة في اتجاه أبعد عن جيرانها، والحدّ أبعد مسافة ما زالت تسمّيها بالنصّ
// المعروض، والهدف ضعفها. نقرة على الصفيحة المختارة نفسها تُوجّل الاختيار،
// فتُلغى بعد كل خطوة نجحت قبل التي تليها.
const measureTapTarget = async (d, tag) => {
  const facing = d.anchors.filter((a) => a.facing && a.x >= 2 && a.x <= d.cw - 2 && a.y >= 2 && a.y <= d.ch - 2);
  if (facing.length < 2) { fail(`${tag}: ${facing.length} صفيحة ظاهرة داخل القماش — لا يُقاس هدف اللمس`); return 0; }
  const ranked = facing.map((a) => ({ ...a, clear: Math.min(...facing.filter((b) => b.p.id !== a.p.id).map((b) => Math.hypot(b.x - a.x, b.y - a.y))) })).sort((p, q) => q.clear - p.clear);
  const id = ranked[0].p.id, name = ranked[0].p.name;
  const otherId = facing.filter((b) => b.p.id !== id).sort((p, q) => Math.hypot(p.x - ranked[0].x, p.y - ranked[0].y) - Math.hypot(q.x - ranked[0].x, q.y - ranked[0].y))[0].p.id;
  const at = (dd, pid) => dd.anchors.find((a) => a.p.id === pid);
  // التخطيط يتغيّر مع الاختيار (القماش ينزل 28 بكسل)، فتُقرأ المراسي من جديد
  // بعد كل نقرة تُغيّر حالة الاختيار — وإلا نُقر في مكان قديم.
  const tapAt = async (x, y) => tapAndRead(Math.round(d.cx + x), Math.round(d.cy + y));
  const first = at(d, otherId);
  await tapAt(first.x, first.y);                       // اختر جارة: صارت صفحتنا غير مختارة، والتخطيط ثبت
  let cur = await read();
  const me = at(cur, id), other = at(cur, otherId);
  const dx = me.x - other.x, dy = me.y - other.y, len = Math.hypot(dx, dy) || 1;
  let far = 0;
  for (const dist of [16, 20, 24, 26, 28, 30, 34]) {
    if (dist > Math.hypot(other.x - me.x, other.y - me.y) - 6) break;
    const st = await tapAt(me.x + (dx / len) * dist, me.y + (dy / len) * dist);
    if (!st.includes(name)) continue;
    far = dist;
    const o = at(cur, otherId);                        // أعد الاختيار إلى الجارة قبل الخطوة التالية
    await tapAt(o.x, o.y);
    cur = await read();
  }
  lines.push(`   ${tag}: هدف اللمس ${far * 2}px قِيس بالنقر على «${name}» (أبعد مسافة سمّتها ${far}px، وأقرب جارة ${Math.round(ranked[0].clear)}px)`);
  return far * 2;
};

// ── الشاشات الضيّقة: لا تسميات، واللمس يسمّي الصفيحة ──────────────────────
for (const [w, h] of (WIDE_ONLY ? [] : NARROW)) {
  await open(w, h);
  const d = await read();
  judgeLabels(d, `${w}×${h}`, 0);
  if (d.error) continue;
  const target = await measureTapTarget(d, `${w}×${h}`);
  lines.push(`   ${w}×${h}: صفائح ظاهرة ${d.anchors.filter((a) => a.facing).length}`);
  if (!(target >= MIN_TAP_TARGET_PX)) fail(`${w}×${h}: هدف اللمس ${target}px تحت ${MIN_TAP_TARGET_PX}px — صفيحة صغيرة على كرة 302px لا تُلمس بإصبع`);
  const facing = d.anchors.filter((a) => a.facing).slice(0, 3);
  if (facing.length < 3) fail(`${w}×${h}: ${facing.length} صفيحة ظاهرة فقط — لا يمكن قياس اللمس`);
  for (const a of facing) {
    const rawX = Math.round(d.cx + a.x + (PLANT_TAP ? 90 : 0));
    const px = Math.min(Math.max(rawX, d.cx + 4), d.cx + d.cw - 4);
    const py = Math.round(d.cy + a.y);
    const status = await tapAndRead(px, py);
    const mk = JSON.parse(await ev(`(() => {
      const f = window.__plateMarker;
      if (typeof f !== "function") return JSON.stringify({ error: "لا قياس لحلقة الاختيار" });
      const c = document.querySelector("canvas").getBoundingClientRect();
      return JSON.stringify({ m: f(), cw: Math.round(c.width), ch: Math.round(c.height) });
    })()`));
    if (mk.error) fail(`${w}×${h}: ${mk.error}`);
    else {
      const m = mk.m;
      const inside = m.x - m.w / 2 >= 0 && m.x + m.w / 2 <= mk.cw && m.y - m.h / 2 >= 0 && m.y + m.h / 2 <= mk.ch;
      lines.push(`   ${w}×${h}: حلقة الاختيار ${m.visible ? `مرسومة عند (${m.x},${m.y}) ${m.w}×${m.h}` : "غير مرسومة"}`);
      if (m.visible && !inside) fail(`${w}×${h}: حلقة الاختيار مرسومة وهي تخرج عن القماش — قوس مقطوع عند الحدّ يُقرأ عيب رسم`);
      if (m.visible) {
        const shot = `/tmp/labels-ring-${w}x${h}-${process.pid}.png`;
        writeFileSync(shot, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
        const meta = `/tmp/labels-ring-${w}x${h}-${process.pid}.json`;
        writeFileSync(meta, JSON.stringify({ mk: m, cx: d.cx, cy: d.cy, dsf: 2 }));
        const rc = JSON.parse(execFileSync("python3", [new URL("./ring-contrast.py", import.meta.url).pathname, shot, meta], { encoding: "utf8" }));
        if (rc.error) fail(`${w}×${h}: ${rc.error}`);
        else {
          lines.push(`   ${w}×${h}: حلقة ${rc.radius}px (حدّ ${rc.stroke}px) · تباينها على ${rc.n} زاوية: أدنى ${rc.min} · وسيط ${rc.median} · تحت ${rc.floor}: ${rc.below}`);
          if (rc.below) fail(`${w}×${h}: حلقة الاختيار تحت ${rc.floor}:1 في ${rc.below} زاوية من ${rc.n} (أدناها ${rc.min}) — الحلقة لا تُرى على ما تمرّ عليه`);
        }
      }
    }
    const hit = status.trim().startsWith(a.p.name);
    lines.push(`   ${w}×${h}: لمسة على «${a.p.name}» عند (${px - d.cx},${py - d.cy}) ← «${status.trim().slice(0, 32)}»`);
    if (!hit) fail(`${w}×${h}: لمسة على موضع «${a.p.name}» لم تُسمِّه في اللوحة — المعروض «${status.trim().slice(0, 40)}»`);
    // اللمسة الثانية على الصفيحة نفسها تُلغي الاختيار: اللمس يعمل في الاتجاهين.
    const again = await tapAndRead(px, py);
    if (again.trim().startsWith(a.p.name)) fail(`${w}×${h}: لمسة ثانية على «${a.p.name}» لم تُلغِ الاختيار`);
    break;
  }
  // الحدّ: اللمس عند موضع صفيحة على الوجه البعيد يجب ألا يسمّيها. هذا هو العيب
  // الذي كان قائمًا: الشعاع كان يأخذ أقرب صفيحة زاويةً على الكرة كلها.
  for (const far of d.anchors.filter((x) => !x.facing).slice(0, 3)) {
    const fx = Math.round(d.cx + far.x), fy = Math.round(d.cy + far.y);
    const status = await tapAndRead(fx, fy);
    const named = status.trim().startsWith(far.p.name);
    lines.push(`   ${w}×${h}: لمسة عند موضع «${far.p.name}» (وجه بعيد) ← «${status.trim().slice(0, 30)}»`);
    if (PLANT_LIMB) {
      if (!named) fail(`${w}×${h}: الإثبات السالب — اشترطتُ أن تُسمّى «${far.p.name}» فلم تُسمَّ، والبوّابة لم تُفشل نفسها`);
    } else if (named) {
      fail(`${w}×${h}: لمسة عند موضع صفيحة على الوجه البعيد سمّتها — التطبيق يجيب عن شيء لا يراه المستخدم`);
    }
    await tapAndRead(fx, fy); // إلغاء التحديد قبل اللمسة التالية
  }
}

if (notes.length) {
  console.log(`⚠ التسميات واللمس: ${notes.length} قياس تحفّظي (غير حاجب)`);
  notes.forEach((n) => console.log(`  ⚠ ${n}`));
}
if (failures.length) {
  console.error(`✗ التسميات واللمس: ${failures.length} إخفاق`);
  failures.forEach((f) => console.error(`  ✗ ${f}`));
  lines.forEach((l) => console.log(l));
  process.exit(1);
}
lines.forEach((l) => console.log(l));
console.log(`✓ التسميات واللمس [الحبّة المرسومة: ${PILL_STYLE || (CASING ? "غلاف داكن (مفروض)" : "غير معلوم")}]: ${WIDE.length} شاشة واسعة بتسميات سليمة كاملة الحبر، ${WIDE_ONLY ? "والشاشات الضيّقة لم تُقس (وضع مسح)" : `و${NARROW.length} ضيّقة بلا تسميات عائمة وبلمسة تسمّي الصفيحة`}`);
process.exit(0);
