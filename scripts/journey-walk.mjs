// Journey walk: real clicks through the quiz and back. Thresholds are fixed before measuring:
//   tap -> changed text: <= 300 ms; result survives leaving the page and coming back.
// Output: per step the measured time and the before/after text, then a verdict per check.
// Also walked: the glossary filter narrows to cards that carry the term, the disasters kind
// filter narrows to one kind and the map view draws the world map, the safety mode switch
// replaces the content and marks the chosen mode, and a home search opens a page that shows
// the searched term. WALK_PAGE_PLANT=1 makes the disasters case click «الكل»: it must fail.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { quiz, earthLayers, glossary, disasters } from "../src/data/content.ts";
import { ALL, CAT } from "../src/data/copy.ts"; // the app's own question data: the walk never keeps a copy of the answers
import { NAV } from "../src/nav.ts";
const RIGHT = new Map(quiz.map((q) => [q.q, q.opts[q.a]]));
if (RIGHT.size !== quiz.length) { console.error("✗ duplicate question text: the walk keys answers by it"); process.exit(1); }
const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const LIMIT_MS = 300;
// حدّ أوّل تفاعل على صفحة باردة: يُطبع كل تشغيل، ويُمسك التعليق لا البطء.
// وهذا الحدّ ليس ميزانية أداء: طلبُ أوّل نقرة أسرع يحتاج رقمًا آخر بدليله،
// وتخفيضُ حدّ التعليق لتبدو النسخة سريعة هو ما يحوّل البوّابة إلى ضجيج.
const COLD_MS = 1500;
const CLEAR_PLANT = process.env.WALK_CLEAR_PLANT === "1"; // proof: with the stored run cleared before Back the walk must fail
const STALE_PLANT = process.env.WALK_STALE_PLANT === "1";
const PAGE_PLANT = process.env.WALK_PAGE_PLANT === "1"; // proof: the disasters filter case clicks «الكل» and must fail // proof: a leftover glossary search must fail the search case
// المصطلح يُؤخذ من بيانات التطبيق، ويُشترط ألا يبدأ به اسم قسم حتى تكون نتيجة البحث الأولى مصطلحًا
const TERM = glossary.map((g) => g.t).find((t) => !NAV.some((n) => n.label.startsWith(t))) ?? glossary[0].t;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [], lines = [];
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-walk-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch {} process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch {} if (!page) await sleep(250); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
const txt = `(document.querySelector('main, #root')||document.body).innerText`;
// click the element whose text/aria matches, return time (ms) until the page text differs
const tap = async (finder) => {
  const rect = await ev(`(()=>{const e=${finder};if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  if (!rect) return { ok: false };
  const before = await ev(txt);
  await ev(`window.__t0=performance.now();window.__chg=null;(function p(){ if((${txt})!==${JSON.stringify(before)}){window.__chg=performance.now();return;} requestAnimationFrame(p)})()`);
  await send("Input.dispatchMouseEvent", { type: "mousePressed", x: rect.x, y: rect.y, button: "left", clickCount: 1 });
  await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: rect.x, y: rect.y, button: "left", clickCount: 1 });
  for (let i = 0; i < 40; i++) { await sleep(25); const c = await ev("window.__chg"); if (c) return { ok: true, ms: Math.round(c - (await ev("window.__t0"))) , before, after: await ev(txt) }; }
  return { ok: true, ms: null, before, after: await ev(txt) };
};
const sub = async () => (await ev(`(${txt}).match(/سؤال \\d+ من \\d+/)?.[0]`)) || null;
// نفس WALK_VIEWS يحكم رحلة الاختبار أيضًا: الرحلة كاملةً تتجاوز مهلة النداء الواحد،
// فتُشغَّل مقاسًا مقاسًا بدل أن تُختصر. الافتراضي المقاسان كلاهما.
const QUIZ_VIEWS = (process.env.WALK_VIEWS || "360,1280").split(",").map((w) => (w === "360" ? [360, 780, true] : [1280, 800, false]));
for (const [w, h, mobile] of process.env.WALK_ONLY === "sim" ? [] : QUIZ_VIEWS) {
  await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile });
  await send("Page.navigate", { url: BASE + "#/quiz" }); await sleep(2500);
  await ev("localStorage.clear();sessionStorage.clear()"); await send("Page.navigate", { url: BASE + "#/quiz" }); await send("Page.reload"); await sleep(2500);
  const tag = `${w}x${h}`;
  const s0 = await sub(); lines.push(`${tag}: start ${s0}`);
  if (!s0) { failures.push(`${tag}: quiz question header not found`); continue; }
  for (let q = 0; q < 3; q++) {
    const a = await tap(`[...document.querySelectorAll('button')].find(b=>b.parentElement.className.includes('space-y-2.5'))`);
    // أوّل نقرة في صفحة باردة تقيس شيئًا آخر: أوّل تفاعل يدفع ثمن JIT وأوّل رسم
    // لبطاقة الإجابة. قِيس على CI: 584 و697 مللي في تشغيلين، و63 و12 في غيرهما،
    // والنقرة الثانية 6–27 دائمًا. فحدّ الـ300 يخصّ التفاعل الدافئ (النقرة الثانية
    // وما بعدها)، وأوّل نقرة تُطبع رقمًا باردًا بحدّها الخاص 1500 مللي: حدّ تعليق
    // يمسك انحدارًا حقيقيًا، ولا يحاكم برودة الجهاز.
    const cold = q === 0;
    lines.push(cold
      ? `${tag}: answer 1 (cold) -> ${a.ms}ms (cold bound ${COLD_MS})`
      : `${tag}: answer ${q + 1} -> ${a.ms}ms (limit ${LIMIT_MS})`);
    if (!a.ok || a.ms === null || a.ms > (cold ? COLD_MS : LIMIT_MS)) failures.push(`${tag}: answer ${q + 1} response ${a.ms}ms against ${cold ? `the cold bound ${COLD_MS}ms` : `the limit ${LIMIT_MS}ms`}${cold ? " (first answer after a fresh load)" : ""}`);
    const n = await tap(`[...document.querySelectorAll('button')].find(b=>/السؤال التالي|عرض النتيجة/.test(b.innerText))`);
    lines.push(`${tag}: next ${q + 1} -> ${n.ms}ms`);
    if (!n.ok || n.ms === null || n.ms > LIMIT_MS) failures.push(`${tag}: next ${q + 1} response ${n.ms}ms`);
    await sleep(700);
  }
  const before = await sub();
  // leave via the question's own simulator link, then come back with browser Back
  const link = await tap(`[...document.querySelectorAll('a')].find(a=>/جرّب المحاكاة/.test(a.innerText))`);
  await sleep(1500);
  const where = await ev("location.hash");
  if (CLEAR_PLANT) await ev("sessionStorage.clear()");
  await ev("history.back()"); await sleep(2000);
  const after = await sub();
  lines.push(`${tag}: before leaving ${before} | went to ${where} | after Back ${after}`);
  if (before !== after) failures.push(`${tag}: quiz progress lost on leaving and returning (${before} -> ${after})`);
  // review state: finish a short category run, leave, come back, the result screen must still show the same score
  await ev("sessionStorage.clear()"); await send("Page.navigate", { url: BASE + "#/quiz" }); await send("Page.reload"); await sleep(2500);
  await tap(`[...document.querySelectorAll('button')].filter(b=>/طبقات\\d/.test(b.innerText.replace(/\\s/g,'')))[0]`);
  let guard = 0;
  while (!(await ev(`(${txt}).includes('النتيجة النهائية')`)) && guard++ < 20) {
    await tap(`[...document.querySelectorAll('button')].find(b=>b.parentElement.className.includes('space-y-2.5'))`);
    await tap(`[...document.querySelectorAll('button')].find(b=>/السؤال التالي|عرض النتيجة/.test(b.innerText))`);
  }
  const scoreOf = async () => (await ev(`(${txt}).match(/أجبت بشكل صحيح على \\d+ من \\d+/)?.[0]`)) || null;
  const rb = await scoreOf();
  await send("Page.navigate", { url: BASE + "#/volcano" }); await sleep(1200);
  if (CLEAR_PLANT) await ev("sessionStorage.clear()");
  await ev("history.back()"); await sleep(2000);
  const ra = await scoreOf();
  lines.push(`${tag}: review before leaving [${rb}] | after Back [${ra}]`);
  if (!rb) failures.push(`${tag}: could not reach the result screen to test review state`);
  else if (rb !== ra) failures.push(`${tag}: result screen lost on leaving and returning ([${rb}] -> [${ra}])`);
  // perfect run: every answer taken from the app's own data, then leave and come back on the 100% screen
  await ev("sessionStorage.clear()"); await send("Page.navigate", { url: BASE + "#/quiz" }); await send("Page.reload"); await sleep(2500);
  await tap(`[...document.querySelectorAll('button')].filter(b=>/طبقات\\d/.test(b.innerText.replace(/\\s/g,'')))[0]`);
  guard = 0;
  while (!(await ev(`(${txt}).includes('النتيجة النهائية')`)) && guard++ < 20) {
    const qt = await ev(`document.querySelector('h2.font-display.text-lg, h2.font-display.md\\\\:text-xl')?.innerText`);
    const right = RIGHT.get(qt);
    if (!right) { failures.push(`${tag}: perfect run: question text not found in app data (${qt})`); break; }
    await tap(`[...document.querySelectorAll('button')].find(b=>b.parentElement.className.includes('space-y-2.5') && b.getAttribute('aria-label')===${JSON.stringify(right)})`);
    await tap(`[...document.querySelectorAll('button')].find(b=>/السؤال التالي|عرض النتيجة/.test(b.innerText))`);
  }
  const pb = await scoreOf(), pctB = await ev(`(${txt}).match(/\\d+%/)?.[0]`), bestB = await ev("localStorage.getItem('geo_quiz_best')");
  await send("Page.navigate", { url: BASE + "#/glossary" }); await sleep(1200);
  if (CLEAR_PLANT) await ev("sessionStorage.clear()");
  await ev("history.back()"); await sleep(2000);
  const pa = await scoreOf(), pctA = await ev(`(${txt}).match(/\\d+%/)?.[0]`);
  lines.push(`${tag}: perfect run before [${pb} ${pctB}] best stored ${bestB} | after Back [${pa} ${pctA}]`);
  if (!/على (\d+) من \1$/.test(pb || "") || pctB !== "100%") failures.push(`${tag}: perfect run did not score 100% (${pb} ${pctB})`);
  else if (pb !== pa || pctA !== "100%") failures.push(`${tag}: perfect-score screen lost on leaving and returning ([${pb} ${pctB}] -> [${pa} ${pctA}])`);
  if (bestB !== "100") failures.push(`${tag}: best score not written after a perfect run (${bestB})`);
  // stale or foreign payload must be dropped, not restored: wrong version and garbage both start fresh
  for (const bad of [JSON.stringify({ v: 99, cat: "x", items: [], idx: 0 }), "{not json"]) {
    await ev(`sessionStorage.setItem('geo_quiz_run', ${JSON.stringify(bad)})`); await send("Page.reload"); await sleep(2000);
    const fresh = await sub();
    lines.push(`${tag}: bad payload -> ${fresh}`);
    if (fresh !== "سؤال 1 من 83") failures.push(`${tag}: unusable stored run was not dropped (${fresh})`);
  }
}

// Simulator state: do the pages keep what the user did when they leave and come back?
// Each case does a real interaction, reads the page text, leaves via the hash, presses Back, reads again.
// WALK_CLEAR_PLANT=1 clears sessionStorage and the URL's query before Back: the page must then differ from the "after" text.
const setSlider = (i, frac) => `(()=>{const el=document.querySelectorAll('.anim-page input[type=range]')[${i}];const lo=+el.min,hi=+el.max,st=+el.step||1;let v=lo+(hi-lo)*${frac};v=Math.round(v/st)*st;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,String(v));el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));return true})()`;
const firstChanging = async () => {
  const n = await ev(`document.querySelectorAll('.anim-page button').length`);
  for (let i = 0; i < n; i++) {
    const t = await tap(`document.querySelectorAll('.anim-page button')[${i}]`);
    if (t.ok && t.ms !== null && t.ms <= 2000) return { i, ms: t.ms };
  }
  return null;
};
const simCases = [
  { name: "plates", page: "plates", act: async () => {
      let L = [];
      // narrow screens draw no floating labels (visible=false) but the touch still names the plate under the finger:
      // tap the globe where the plate's label anchor projects
      const narrow = VIEW.w < 640;
      for (let i = 0; i < 40 && !L.length; i++) { await sleep(500); L = JSON.parse(await ev("JSON.stringify(window.__plateLabels?.()||[])")).filter((l) => l.facing && l.inside && (narrow || l.visible)); }
      if (!L.length) return null;
      const cv = await ev("(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return {x:r.x,y:r.y}})()");
      await send("Input.dispatchMouseEvent", { type: "mousePressed", x: cv.x + L[0].x, y: cv.y + L[0].y, button: "left", clickCount: 1 });
      await send("Input.dispatchMouseEvent", { type: "mouseReleased", x: cv.x + L[0].x, y: cv.y + L[0].y, button: "left", clickCount: 1 });
      await sleep(800); return L[0].name; },
    read: `[...document.querySelectorAll('h3')].map(e=>e.innerText).join(' / ')` },
  { name: "layers (selected layer)", page: "layers", act: async () => { await sleep(2500); const t = await tap(`[...document.querySelectorAll('.anim-page button')].find(b=>b.innerText.includes(${JSON.stringify(earthLayers[1].name)}) && b.parentElement.className.includes('flex-wrap'))`); return t.ok && t.ms !== null ? "ok" : null; } },
  { name: "layers (interior lab sliders)", page: "layers", act: async () => { await sleep(2500); await ev(setSlider(0, 0.8)); await ev(setSlider(1, 0.3)); await sleep(400); return "ok"; } },
  { name: "layers (explode slider)", page: "layers", act: async () => { await sleep(2500); await ev(setSlider(2, 0.7)); await sleep(400); return "ok"; } },
  { name: "time (selected unit)", page: "time", act: async () => { const t = await tap(`document.querySelectorAll('.anim-page button[title*="—"]')[1]`); return t.ok && t.ms !== null ? "ok" : null; } },
  { name: "time (zoom)", page: "time", act: async () => { const t = await tap(`[...document.querySelectorAll('.anim-page button')].find(b=>/تكبير دهر/.test(b.innerText))`); return t.ok && t.ms !== null ? "ok" : null; } },
  { name: "rock", page: "rock", act: async () => { const f = await firstChanging(); return f ? "ok" : null; } },
  { name: "volcano", page: "volcano", act: async () => { await sleep(1500); await ev(setSlider(0, 0.9)); await ev(setSlider(1, 0.2)); await sleep(400); return "ok"; } },
  { name: "quake", page: "quake", act: async () => { await sleep(1500); await ev(setSlider(0, 0.8)); await ev(setSlider(1, 0.5)); await sleep(400); return "ok"; } },
  { name: "waves", page: "waves", act: async () => { await sleep(1000); await ev(setSlider(0, 0.4)); await ev(setSlider(1, 0.7)); await sleep(400); return "ok"; } },
];
const VIEWS = (process.env.WALK_VIEWS || "1280,360").split(",").map((w) => (w === "360" ? { w: 360, h: 780, mobile: true } : { w: 1280, h: 800, mobile: false }));
let VIEW = VIEWS[0];
for (const vw of VIEWS) {
VIEW = vw;
await send("Emulation.setDeviceMetricsOverride", { width: vw.w, height: vw.h, deviceScaleFactor: 1, mobile: vw.mobile });
for (const c of simCases.filter((x) => !process.env.WALK_CASE || process.env.WALK_CASE.split(",").some((k) => x.name.includes(k)))) {
  await send("Page.navigate", { url: BASE + "#/glossary" }); await sleep(1500); await ev("sessionStorage.clear()"); await send("Page.navigate", { url: "about:blank" }); await sleep(400); await send("Page.navigate", { url: BASE + `#/${c.page}` }); await sleep(3000);
  const read = c.read || `(document.querySelector('.anim-page')||document.body).innerText`;
  const fresh = await ev(read);
  const did = await c.act();
  const changed = await ev(read);
  if (!did || changed === fresh) { failures.push(`sim ${c.name} @${vw.w}: the interaction did not change the page, so the case proves nothing`); continue; }
  await send("Page.navigate", { url: BASE + "#/glossary" }); await sleep(1200);
  if (CLEAR_PLANT) { await ev("sessionStorage.clear()"); }
  await ev("history.back()"); await sleep(3500);
  if (CLEAR_PLANT) { /* the query stays in the history entry: strip it as a hand-edited URL would */ await ev(`(()=>{const h=location.hash,q=h.indexOf('?');if(q>0)history.replaceState(null,'',h.slice(0,q));return 1})()`); await send("Page.reload"); await sleep(3000); }
  const back = await ev(read);
  const ok = back === changed;
  lines.push(`sim ${c.name} @${vw.w}: kept after Back: ${ok}`);
  if (!ok) failures.push(`sim ${c.name} @${vw.w}: state lost on leaving and returning`);
}
// ── البحث الشامل ← الموسوعة: صفحة تُفتح بفلتر لم يطلبه أحد ────────────────
// البحث يخزّن المصطلح لصفحة لم تُركَّب بعد. فإن كانت الموسوعة مفتوحة، طبّقها
// مستمعها ويبقى المخزَّن، فتعود الموسوعة في أول زيارة تالية مفلترةً ببحث قديم.
{
  const tag = `${vw.w}`;
  // تسخين بعد تبديل المقاس: أوّل تفاعل في مقاس جديد يدفع كلفة رسم لا تخصّ التطبيق
  // (قيس 328ms على 360 بعد تمرير 1280، و47–59ms على 360 وحده). الرقم المقاس يجب
  // أن يكون تفاعل التطبيق، لا أوّل إطار بعد تبديل المقاس.
  await send("Page.navigate", { url: BASE + "#/glossary" }); await sleep(2500);
  await send("Page.navigate", { url: BASE + "#/volcano" }); await sleep(1500);
  await send("Page.navigate", { url: BASE + "#/glossary" }); await sleep(2500);
  const all = await ev("document.querySelectorAll('article').length");
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "k", modifiers: 2, code: "KeyK" });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "k", modifiers: 2, code: "KeyK" });
  await sleep(500);
  const opened = await ev(`!!document.querySelector('[aria-label="ابحث في المنصة"]')`);
  if (!opened) failures.push(`${tag}: البحث الشامل لم يُفتح بـ Ctrl+K — الحالة لا تُقاس`);
  else {
    await send("Input.insertText", { text: TERM });
    await sleep(500);
    await ev(`window.__t0=performance.now();window.__chg=null;(function p(){const i=document.querySelector('input[placeholder*="ابحث عن مصطلح"]');if(i&&i.value){window.__chg=performance.now();return;}requestAnimationFrame(p)})()`);
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter" });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter" });
    let ms = null;
    for (let i = 0; i < 24 && ms === null; i++) { await sleep(25); const c = await ev("window.__chg"); if (c) ms = Math.round(c - (await ev("window.__t0"))); }
    const q1 = await ev(`document.querySelector('input[placeholder*="ابحث عن مصطلح"]')?.value || ""`);
    lines.push(`${tag}: بحث «${TERM}» ← الموسوعة على «${q1}» في ${ms}ms (الحدّ ${LIMIT_MS})`);
    if (q1 !== TERM) failures.push(`${tag}: البحث لم يفتح المصطلح (المعروض «${q1}»)`);
    if (ms === null || ms > LIMIT_MS) failures.push(`${tag}: فلتر الموسوعة بعد البحث ${ms}ms — الحدّ ${LIMIT_MS}`);
    if (STALE_PLANT) await ev(`sessionStorage.setItem('geo_glossary_q', ${JSON.stringify(TERM)})`);
    // المغادرة بمسار يغيّر الصفحة فعلًا: "#/" لا يطابق مسارًا فيبقى التطبيق على حاله،
    // وحالة المكوّن تبقى معه — فلا تُقاس إعادة التركيب أبدًا.
    await send("Page.navigate", { url: BASE + "#/volcano" }); await sleep(1800);
    const left = await ev("document.querySelector('main')?.dataset.page");
    if (left === "glossary") failures.push(`${tag}: الصفحة لم تُغادر (data-page=${left}) — الحالة لا تُقاس`);
    await send("Page.navigate", { url: BASE + "#/glossary" }); await sleep(2500);
    const q2 = await ev(`document.querySelector('input[placeholder*="ابحث عن مصطلح"]')?.value || ""`);
    const cards = await ev("document.querySelectorAll('article').length");
    lines.push(`${tag}: زيارة تالية — الحقل «${q2}» · ${cards} بطاقة (الكل ${all})`);
    if (q2 !== "" || cards !== all) failures.push(`${tag}: الموسوعة عادت مفلترة ببحث قديم («${q2}»، ${cards} من ${all})`);
  }
}
// ── الموسوعة والكوارث والسلامة وبحث الرئيسية ────────────────────────────────
// كل زرّ يدّعي مخرَجًا: الفلتر يُصفّي فعلًا، والخريطة تُرسم، ومفتاح السلامة يبدّل
// المحتوى، وبحث الرئيسية يفتح صفحة تحمل الكلمة. والزمن من الضغط إلى تغيّر النص
// ≤ 300ms كما في بقية الرحلة. لا يُقاس شيء على صفحة لم تُركَّب: كل حالة تنتظر
// ظهور عنصرها وتُفشل نفسها إن لم يوجد.
{
  const tag = `${vw.w}`;
  const pageText = `(document.querySelector('.anim-page')||document.querySelector('main')||document.body).innerText`;
  // فعل يُقاس: يُسجَّل وقت البدء، ثم يُنتظر تغيّر القيمة المقروءة نفسها
  const timed = async (act, read) => {
    const before = await ev(read);
    await ev(`window.__t0=performance.now();window.__chg=null;(function p(){ if((${read})!==${JSON.stringify(before)}){window.__chg=performance.now();return;} requestAnimationFrame(p)})()`);
    const did = await ev(act);
    if (did === false) return { before, after: before, ms: null, missing: true };
    for (let i = 0; i < 40; i++) { await sleep(25); const c = await ev("window.__chg"); if (c) return { before, after: await ev(read), ms: Math.round(c - (await ev("window.__t0"))) }; }
    return { before, after: await ev(read), ms: null };
  };
  const cards = `document.querySelectorAll('article').length`;
  // علامات الاتجاه والمحاذاة غير المرئية تختلف بين innerText والمصدر: تُطبَّع قبل المقارنة
  const norm = (t) => (t || "").replace(/[\u200b-\u200f\u202a-\u202e]/g, "").replace(/\s+/g, " ").trim();

  // 1) الموسوعة: كتابة مصطلح تُصفّي البطاقات، وكل بطاقة باقية تحمل الكلمة
  await send("Page.navigate", { url: BASE + "#/glossary" }); await sleep(2500);
  const allCards2 = await ev(cards);
  const g = await timed(`(()=>{const i=document.querySelector('input[placeholder*="ابحث عن مصطلح"]');if(!i)return false;const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,${JSON.stringify(TERM)});i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`, cards);
  const carries = await ev(`[...document.querySelectorAll('article')].every(a=>a.innerText.includes(${JSON.stringify(TERM)}))`);
  lines.push(`${tag}: glossary filter «${TERM}» ${allCards2} -> ${g.after} cards in ${g.ms}ms, every card carries it: ${carries}`);
  if (g.missing || g.ms === null || g.ms > LIMIT_MS) failures.push(`${tag}: glossary filter ${g.ms}ms (limit ${LIMIT_MS})`);
  if (!(g.after > 0 && g.after < allCards2)) failures.push(`${tag}: glossary filter did not narrow the list (${allCards2} -> ${g.after})`);
  if (!carries) failures.push(`${tag}: a visible glossary card does not carry the searched term`);

  // 2) الكوارث: مفتاح النوع يُصفّي إلى نوع واحد، ومفتاح الخريطة يرسم خريطة العالم
  await send("Page.navigate", { url: BASE + "#/history" }); await sleep(2500);
  const names = JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('article h3')].map(h=>h.innerText))`));
  const volcanoNames = disasters.filter((d) => d.kind === "volcano").map((d) => d.name);
  const h = await timed(`(()=>{const want=${JSON.stringify(CAT.volcano)};const plant=${PAGE_PLANT};const b=[...document.querySelectorAll('.anim-page button')].find(x=>{const t=x.innerText.replace(/[\u200b-\u200f\u202a-\u202e]/g,'').trim();return plant?t.startsWith(${JSON.stringify(ALL)}):t.startsWith(want)});if(!b)return false;b.click();return true})()`, `JSON.stringify([...document.querySelectorAll('article h3')].map(h=>h.innerText))`);
  const shown = JSON.parse(h.after);
  lines.push(`${tag}: history filter «${CAT.volcano}» ${names.length} -> ${shown.length} cards in ${h.ms}ms`);
  if (h.missing || h.ms === null || h.ms > LIMIT_MS) failures.push(`${tag}: history kind filter ${h.ms}ms (limit ${LIMIT_MS})`);
  if (!shown.length || !shown.every((n) => volcanoNames.some((v) => norm(v) === norm(n)))) failures.push(`${tag}: history filter shows non-volcano cards (${JSON.stringify(shown.slice(0, 3))})`);
  const worldCount = `document.querySelectorAll('img[alt="خريطة العالم"]').length`;
  const mv = await timed(`(()=>{const b=[...document.querySelectorAll('.anim-page button')].find(x=>/خريطة/.test(x.innerText));if(!b)return false;b.click();return true})()`, worldCount);
  lines.push(`${tag}: history map view in ${mv.ms}ms, map image present: ${(await ev(worldCount)) > 0}`);
  if (mv.missing || mv.ms === null || mv.ms > LIMIT_MS) failures.push(`${tag}: history map view ${mv.ms}ms (limit ${LIMIT_MS})`);
  if (!((await ev(worldCount)) > 0)) failures.push(`${tag}: map view drew no world map`);

  // 3) السلامة: مفتاح البراكين يبدّل المحتوى فعلًا، لا يلوّن الزرّ وحده
  await send("Page.navigate", { url: BASE + "#/safety" }); await sleep(2500);
  const before3 = await ev(pageText);
  const sv = await timed(`(()=>{const b=[...document.querySelectorAll('.anim-page button')].find(x=>/البراكين والثوران/.test(x.innerText));if(!b)return false;b.click();return true})()`, pageText);
  const after3 = await ev(pageText);
  const onBtn = await ev(`[...document.querySelectorAll('.anim-page button')].filter(x=>/البراكين والثوران/.test(x.innerText)).some(b=>b.className.includes('on'))`);
  lines.push(`${tag}: safety volcano mode in ${sv.ms}ms, text changed: ${after3 !== before3}, button marked on: ${onBtn}, ${before3.length} -> ${after3.length} chars`);
  if (sv.missing || sv.ms === null || sv.ms > LIMIT_MS) failures.push(`${tag}: safety mode switch ${sv.ms}ms (limit ${LIMIT_MS})`);
  if (after3 === before3) failures.push(`${tag}: safety mode switch changed nothing on the page`);
  if (!onBtn) failures.push(`${tag}: safety mode switch did not mark the chosen mode`);

  // 4) بحث الرئيسية: Ctrl+K من الرئيسية، كتابة مصطلح، أوّل نتيجة تفتح صفحة تحمله
  await send("Page.navigate", { url: BASE + "#/home" }); await sleep(2500);
  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "k", modifiers: 2, code: "KeyK" });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "k", modifiers: 2, code: "KeyK" });
  await sleep(600);
  const box = await ev(`!!document.querySelector('[aria-label="ابحث في المنصة"]')`);
  if (!box) failures.push(`${tag}: home search did not open with Ctrl+K`);
  else {
    await ev(`(()=>{const i=document.querySelector('[aria-label="ابحث في المنصة"]');const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(i,${JSON.stringify(TERM)});i.dispatchEvent(new Event('input',{bubbles:true}));return true})()`);
    await sleep(500);
    const firstResult = await ev(`[...document.querySelectorAll('[role="dialog"] button')].filter(x=>x.innerText.includes(${JSON.stringify(TERM)})).length`);
    const hs = await timed(`(()=>{const b=[...document.querySelectorAll('[role="dialog"] button')].find(x=>x.innerText.includes(${JSON.stringify(TERM)}));if(!b)return false;b.click();return true})()`, pageText);
    const hash = await ev("location.hash");
    const shows = await ev(`(${pageText}).includes(${JSON.stringify(TERM)})`);
    lines.push(`${tag}: home search «${TERM}» -> ${hash} in ${hs.ms}ms, ${firstResult} matching results, page shows the term: ${shows}`);
    if (!firstResult) failures.push(`${tag}: home search returned no result for «${TERM}»`);
    if (hs.missing || hs.ms === null || hs.ms > LIMIT_MS) failures.push(`${tag}: home search open ${hs.ms}ms (limit ${LIMIT_MS})`);
    if (!shows) failures.push(`${tag}: the page opened from home search does not show «${TERM}» (${hash})`);
  }

  // 5) العرض على الشاشة: مسافة تكشف، والسهم الأيمن ينتقل — والانتقال يعمل بلا كشف
  await send("Page.navigate", { url: BASE + "#/present" }); await sleep(2200);
  const mountedP = await ev(`!!document.querySelector('.present-body') && typeof window.__presentSet === 'function'`);
  if (!mountedP) failures.push(`${tag}: presentation route did not mount`);
  else {
    const p0 = await ev(`document.querySelector('.present-q').innerText`);
    const t0 = Date.now();
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: " ", code: "Space", windowsVirtualKeyCode: 32 });
    let rev = 0;
    for (let i = 0; i < 30 && !rev; i++) { await sleep(10); rev = await ev(`document.querySelectorAll('.present-why').length`); }
    const revealMs = Date.now() - t0;
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
    await sleep(250);
    const p1 = await ev(`document.querySelector('.present-q').innerText`);
    const revAfter = await ev(`document.querySelectorAll('.present-why').length`);
    await send("Input.dispatchKeyEvent", { type: "keyDown", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
    await send("Input.dispatchKeyEvent", { type: "keyUp", key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 });
    await sleep(250);
    const p2 = await ev(`document.querySelector('.present-q').innerText`);
    const rev2 = await ev(`document.querySelectorAll('.present-why').length`);
    lines.push(`${tag}: presentation — space revealed in ${revealMs}ms, right advanced ${p1 !== p0}, reveal cleared ${revAfter === 0}, advance without reveal ${p2 !== p1} with reveal closed ${rev2 === 0}`);
    if (!rev) failures.push(`${tag}: space did not reveal the answer`);
    if (revealMs > LIMIT_MS) failures.push(`${tag}: reveal took ${revealMs}ms (limit ${LIMIT_MS})`);
    if (p1 === p0) failures.push(`${tag}: right arrow did not advance after reveal`);
    if (revAfter !== 0) failures.push(`${tag}: advance did not clear the reveal`);
    if (p2 === p1) failures.push(`${tag}: right arrow did not advance without a reveal`);
    if (rev2 !== 0) failures.push(`${tag}: advancing without a reveal showed the answer`);
  }

  // 6) الورقة المختلطة: الرابط يعيد الورقة نفسها، والمفتاح يُفتح من /key
  await send("Page.navigate", { url: "about:blank" }); await sleep(200);
  await send("Page.navigate", { url: BASE + "#/worksheet/mix?m=layers,volcano&n=4" }); await sleep(2600);
  const mix = await ev(`(()=>{const w=document.querySelector('.worksheet');const t=w?w.innerText:'';
    return { n: (t.match(/أسئلة|سؤالاً|سؤالان|سؤال/g)||[]).length ? t : '',
      count: document.querySelectorAll('.worksheet ol > li').length,
      cats: [...new Set([...w.querySelectorAll('section h2, section h3')].map(h=>h.innerText))].length,
      hash: location.hash };})()`);
  const qText = await ev(`JSON.stringify([...document.querySelectorAll('.worksheet section h2')].map(h=>h.innerText))`);
  await send("Page.reload", {}); await sleep(2600);
  const qText2 = await ev(`JSON.stringify([...document.querySelectorAll('.worksheet section h2')].map(h=>h.innerText))`);
  await send("Page.navigate", { url: BASE + "#/worksheet/mix/key?m=layers,volcano&n=4" }); await sleep(2400);
  const keyOn = await ev(`document.querySelector('.worksheet').innerText.includes('مفتاح الإجابة')`);
  lines.push(`${tag}: mixed sheet — ${mix.count} questions, ${mix.cats} sections, same questions after reload ${qText === qText2}, key from /key ${keyOn}`);
  if (mix.count !== 8) failures.push(`${tag}: mixed sheet built ${mix.count} questions, expected 8 (4 from each of two modules)`);
  if (qText !== qText2) failures.push(`${tag}: the mixed sheet link does not reproduce the same questions`);
  if (!keyOn) failures.push(`${tag}: /key on the mixed sheet did not show the answer key`);
}
}
for (const l of lines) console.log("  " + l);
if (failures.length) { console.log("✗ journey: " + failures.length + " finding(s)"); failures.forEach((f) => console.log("  ✗ " + f)); done(1); }
console.log("✓ journey: no findings"); done(0);
