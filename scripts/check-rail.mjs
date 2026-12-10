// بوّابة الشريط الجانبي: هل يبقى ما يحتاجه المعلم على الشاشة؟
//
// الشريط عمود ثابت فيه اثنا عشر قسمًا وسبعة أزرار أدوات. على 1440x900 يتّسع
// للجميع. وعلى 1366x768 — وهو الحاسب الشائع عند المعلمين — لا يتّسع: الحاوية
// تتمرّر وثلاثة أسماء أقسام تقع تحت حدّها. هذا مقبول كتنقّل (شريط تمرير ظاهر،
// وقسم مقطوع عند الحدّ يقول إن تحتَه المزيد) بشرط أن يكون مقصودًا لا عارضًا:
//  - أزرار الأدوات الستّة تبقى داخل الشاشة دائمًا. لو تمرّرت مع الأقسام لخسر
//    المعلم أدواته على حاسب 768، وهو أسوأ من خسارة قسم.
//  - عدد الأسماء تحت الحدّ رقم مسمّى ومقارن، لا سطر في سجلّ. تغيّره يعني أن
//    السعة تغيّرت، فيُقرأ ذلك ويُسجَّل صراحةً.
//
// ولا يُقاس هنا التباين ولا التخطيط؛ هذا يقيس السعة وحدها.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 5800 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9500 + Math.floor(Math.random() * 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// نبات: يعيد عيبًا معروفًا ليُثبت أن البوّابة تراه. لا يمسّ الحزمة فلا تتحرّك
// بصمة البناء.
//   RAIL_PLANT=tools   الحاوية تأخذ حدًّا أدنى وآخر زرّ يكبر، فتُدفع الأدوات خارج الشاشة
//   RAIL_PLANT=gap     الفاصل بين الأقسام أوسع فيزيد عدد الأسماء تحت الحدّ
const PLANT = process.env.RAIL_PLANT || "";

// أعداد مقيسة في 2026-12-07 على البناء 7032488a324f21bb. العدد هو عدد أسماء
// الأقسام التي تقع تحت حدّ حاوية التمرير عند ذلك المقاس. على 1440 صفر، وعلى
// 768 ثلاثة (الموسوعة، الكوارث، السلامة).
const FOLD_BASELINE = { "1440x900": 0, "1366x768": 3, "1280x800": 2 };
// عدد الأقسام في الشريط. لم يكن أحد يعدّه: القسم يُضاف إلى مصفوفة التنقّل فيزيد
// الشريط صفًّا، ولا بوّابة تقول إن العدد تغيّر — تُقاس الأسماء تحت الحدّ فقط،
// وقسمٌ يُضاف في الوسط يزيح غيره فيبقى العدد تحت الحدّ كما هو. قِيس على
// 2026-12-10: اثنا عشر قسمًا وسبعة أزرار أدوات — و«خمسة عشر» كان عدًّا بالعين
// من لقطة عدّت الأزرار كلها؛ أول قياس عدّها اثني عشر.
const SECTIONS = 12;
const SIZES = [
  { w: 1440, h: 900, label: "1440x900" },
  { w: 1366, h: 768, label: "1366x768" },
  // 1280x800: المقاس الذي كان بلا قياس. قِيس أوّل مرة: الحاوية 400 والمحتوى 481،
  // أي أن الشريط يمرّر أصلًا واسمان تحت الحدّ — لا 16px فراغًا كما قيل بالعين
  // من لقطة قاست صندوق الشريط لا حاوية أقسامه. صار هنا خطّ أساس، ونباته يضيف
  // القسم الثالث عشر فيُقرأ أثر الإضافة بالأرقام.
  { w: 1280, h: 800, label: "1280x800" },
];

const failures = [];
const lines = [];
const fail = (m) => failures.push(m);

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-rail-${process.pid}`, "about:blank"], { stdio: "ignore" });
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

const MEASURE = `(() => {
  const nav = document.querySelector('nav[aria-label="أقسام جيولاب"]');
  if (!nav) return JSON.stringify({ missing: true });
  const cs = getComputedStyle(nav);
  if (cs.display === 'none') return JSON.stringify({ hidden: true });
  const items = nav.querySelector('.flex-1');
  const buttons = [...nav.querySelectorAll(':scope > button')];
  const ir = items.getBoundingClientRect();
  const labels = [...items.querySelectorAll('span')].map((s) => {
    const b = s.getBoundingClientRect();
    return { t: s.innerText.trim(), below: b.bottom > ir.bottom + 1 || b.top < ir.top - 1,
      truncX: s.scrollWidth > s.clientWidth + 1 };
  });
  return JSON.stringify({
    navW: Math.round(nav.getBoundingClientRect().width),
    itemsClient: items.clientHeight, itemsScroll: items.scrollHeight,
    scrolls: items.scrollHeight > items.clientHeight + 1,
    sections: items.querySelectorAll('button').length,
    foldLabels: labels.filter((l) => l.below).map((l) => l.t),
    truncated: labels.filter((l) => l.truncX).map((l) => l.t),
    buttons: buttons.map((b) => { const r = b.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height) }; }),
    innerH: innerHeight,
  });
})()`;

const PLANT_CSS = PLANT === "tools"
  ? 'nav[aria-label="أقسام جيولاب"] > .flex-1{min-height:500px !important} nav[aria-label="أقسام جيولاب"] > button:last-child{height:200px !important; flex:none !important}'
  : PLANT === "gap"
    ? 'nav[aria-label="أقسام جيولاب"] > .flex-1{gap:10px !important}'
    : "";

await send("Page.navigate", { url: BASE + "#/quake" });
// الجاهزية: العنصر موجود وقياسان متتاليان متطابقان. نوم ثابت ليس جاهزية.
let m = null;
for (let i = 0; i < 40; i++) {
  await sleep(400);
  if (PLANT_CSS) await ev(`(() => { let st = document.getElementById('rail-plant'); if (!st) { st = document.createElement('style'); st.id = 'rail-plant'; document.head.append(st); } st.textContent = ${JSON.stringify(PLANT_CSS)}; return 1; })()`);
  const a = await ev(MEASURE);
  await sleep(350);
  const b = await ev(MEASURE);
  if (a && a === b && !JSON.parse(a).missing) { m = JSON.parse(a); break; }
}
if (!m) { console.error("✗ الشريط لم يستقرّ على قياسين متطابقين — لم يُقس"); process.exit(1); }
if (m.hidden) { console.error("✗ الشريط مخفيّ عند هذا المقاس — لا شيء يُقاس"); process.exit(1); }

for (const size of SIZES) {
  await send("Emulation.setDeviceMetricsOverride", { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: false });
  let got = null;
  for (let i = 0; i < 30; i++) {
    await sleep(400);
    if (PLANT_CSS) await ev(`(() => { let st = document.getElementById('rail-plant'); if (!st) { st = document.createElement('style'); st.id = 'rail-plant'; document.head.append(st); } st.textContent = ${JSON.stringify(PLANT_CSS)}; return 1; })()`);
    const a = await ev(MEASURE);
    await sleep(350);
    const b = await ev(MEASURE);
    if (a && a === b && !JSON.parse(a).missing) { got = JSON.parse(a); break; }
  }
  if (!got) { fail(`${size.label}: الشريط لم يستقرّ — لم يُقس`); continue; }
  const vh = got.innerH;

  // 1) كل زرّ أداة داخل الشاشة، أعلى وأسفل.
  const outside = got.buttons.filter((b) => b.top < 0 || b.bottom > vh + 1);
  if (outside.length) {
    fail(`${size.label}: ${outside.length} من ${got.buttons.length} زرّ أداة خارج الشاشة (${outside.map((b) => `${b.top}–${b.bottom} من ${vh}`).join("، ")}) — التمرير يجب أن يأخذ الأقسام لا الأدوات`);
  }

  // 2) عدد الأسماء تحت حدّ الحاوية: رقم مسمّى ومقارن، لا سطر في سجلّ.
  const base = FOLD_BASELINE[size.label];
  if (base === undefined) fail(`${size.label}: لا خطّ أساس لعدد الأسماء تحت الحدّ — المقيس ${got.foldLabels.length}؛ سجّله صراحةً`);
  else if (got.foldLabels.length !== base) {
    fail(`${size.label}: ${got.foldLabels.length} اسمًا تحت حدّ الشريط والخطّ ${base} — «${got.foldLabels.join("، ") || "لا شيء"}» (حاوية ${got.itemsClient}، محتوى ${got.itemsScroll})`);
  }

  // 3) اسم مقطوع أفقيًّا داخل زرّه لا يُرى ولا يُمرَّر إليه.
  if (got.truncated.length) fail(`${size.label}: ${got.truncated.length} اسمًا مقطوع أفقيًّا داخل زرّه — «${got.truncated.join("، ")}»`);

  // 4) عدد الأقسام: رقم مقارن. قسمٌ يُضاف يغيّر سعة الشريط، وتغيير السعة قرار
  //    لا حادث: يُقرأ هنا ويُسجَّل صراحةً، لا يُكتشف بعد أسبوع على شاشة معلم.
  if (got.sections !== SECTIONS) {
    fail(`${size.label}: ${got.sections} قسمًا في الشريط والمسجَّل ${SECTIONS} — قسم أُضيف أو حُذف (حاوية ${got.itemsClient}، محتوى ${got.itemsScroll}، يمرّر ${got.scrolls})`);
  }
  // السعة تُطبع بجزأيها لا بمشتقّها: عند 1280x800 الحاوية 400 والمحتوى 481 —
  // الشريط يمرّر أصلًا وثمانية أسماء تحت الحدّ، وهذا قيس ولم يُفترض. الفرق بين
  // محتوى يكبر وحاوية تصغر رقمان مختلفان، فلا يُطبع مجموعهما.
  if (size.w === 1280) {
    const before = { scroll: got.itemsScroll, fold: got.foldLabels.length, sections: got.sections };
    await ev(`(() => { const items = document.querySelector('nav[aria-label="أقسام جيولاب"] .flex-1'); const first = items.querySelector('button'); if (!first) return 0; const c = first.cloneNode(true); c.id = 'rail-plant-item'; const sp = c.querySelector('span'); if (sp) sp.textContent = 'قسم ثالث عشر'; items.append(c); return 1; })()`);
    let after = null;
    for (let i = 0; i < 20; i++) {
      await sleep(200);
      const a = await ev(MEASURE); await sleep(200); const b = await ev(MEASURE);
      if (a && a === b) { after = JSON.parse(a); break; }
    }
    await ev(`document.getElementById('rail-plant-item')?.remove()`);
    if (!after) fail(`${size.label}: القياس بعد إضافة القسم الثالث عشر لم يستقرّ — لم يُقس النبات`);
    else {
      console.log(`PLANT rail-thirteen: أقسام ${before.sections} ← ${after.sections}، محتوى الحاوية ${before.scroll} ← ${after.itemsScroll} (أثر ${after.itemsScroll - before.scroll})، تحت الحدّ ${before.fold} ← ${after.foldLabels.length}`);
      if (after.sections !== before.sections + 1 || after.itemsScroll <= before.scroll) {
        fail(`${size.label}: النبات لم يُحدث أثره — قسم ثالث عشر أُضيف فلم يزد المحتوى (${before.scroll} ← ${after.itemsScroll}) ولا عدد الأقسام (${before.sections} ← ${after.sections})`);
      }
    }
  }

  lines.push(`✓ ${size.label}: ${got.buttons.length} زرّ أداة كلها داخل ${vh}، و${got.sections} قسمًا، و${got.foldLabels.length} اسمًا تحت حدّ الشريط (الخطّ ${base ?? "—"})، وحاوية ${got.itemsClient} ومحتوى ${got.itemsScroll} (يمرّر ${got.scrolls})`);
}

if (PLANT) lines.push(`  (نبات ${PLANT} شغّال)`);

if (failures.length) {
  console.error(`✗ الشريط: ${failures.length} إخفاق`);
  for (const f of failures) console.error(`  ✗ ${f}`);
  process.exit(1);
}
console.log(lines.join("\n"));
console.log(`✓ الشريط الجانبي: أدوات المعلم تبقى على الشاشة عند كل مقاس، وعدد الأقسام تحت الحدّ رقم مسجَّل`);
process.exit(0);
