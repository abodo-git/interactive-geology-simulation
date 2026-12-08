// بحث المنصة: الترتيب والسقف والتلميح واسم الحقل.
//
// السبب: «زلزال» كان يعيد تسع كوارث وحدها، فلا يظهر قسم «الزلازل» — الكلمة التي
// سُمّي بها المحاكي كله — لأن «الزلازل» جمع تكسير لا يحوي «زلزال» حرفاً، ولأن اسم
// الحادثة يبدأ بالكلمة فيتقدّم على أي شيء آخر. البوّابة تقيس المرسوم: تفتح
// النافذة، تكتب في الحقل، وتقرأ صفوف النتائج كما تُرسم.
//
// الحالات: الترتيب (قسم الزلازل قبل أي كارثة)، السقف (لا نوع يأخذ أكثر من أربعة
// من تسعة)، التلميح (مفاتيح التنقل تتبع القائمة لا الاستعلام)، واسم الحقل في شجرة
// الوصول (الاسم والقيمة مفصولان، وإلا قُرئا جملة واحدة).
//
// النباتات: SEARCH_ORDER_PLANT=1 يزرع صفّ كارثة في الأعلى فيُفشل الترتيب،
// و SEARCH_CAP_PLANT=1 ينسخ صفّاً خمس مرات فيُفشل السقف. بلا نبات لا يُعرف أنّ
// الحكم يقيس شيئاً.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9700 + Math.floor(Math.random() * 150);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const W = 360, H = 780;
const LIMIT = 9, MAX_PER_KIND = 4;
const ORDER_PLANT = process.env.SEARCH_ORDER_PLANT === "1";
const CAP_PLANT = process.env.SEARCH_CAP_PLANT === "1";

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });
for (let i = 0; i < 200; i++) { try { if ((await fetch(BASE)).ok) break; } catch { /* لم يجهز */ } await sleep(300); }

const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome لفحص البحث"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-search-${process.pid}`, "about:blank"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(proc); } catch { /* انتهى */ } });
let page = null;
for (let i = 0; i < 200 && !page; i++) {
  try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* */ }
  if (!page) await sleep(250);
}
if (!page) { console.error("✗ لم يفتح Chrome منفذ التصحيح"); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const msg = JSON.parse(m.data); if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); } };
const send = (method, params = {}) => new Promise((res, rej) => {
  const mid = ++id;
  const timer = setTimeout(() => rej(new Error("CDP timeout: " + method)), 25000);
  pending.set(mid, (msg) => { clearTimeout(timer); res(msg); });
  ws.send(JSON.stringify({ id: mid, method, params }));
});
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;

await send("Page.enable"); await send("Runtime.enable"); await send("Accessibility.enable");
await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: true });
await send("Page.navigate", { url: `${BASE}?s=${Math.floor(Math.random() * 99999)}#/home` });
await sleep(3200);

const openSearch = async () => {
  const r = await evaluate(`(() => { const b = [...document.querySelectorAll('button[aria-label="البحث"]')].find((x) => x.getBoundingClientRect().width > 0); if (!b) return 'no-button'; b.click(); return 'clicked'; })()`);
  if (r !== "clicked") throw new Error("لم يُوجد زر البحث");
  await sleep(600);
  if (!(await evaluate(`!!document.querySelector('[role="dialog"]')`))) throw new Error("نافذة البحث لم تُفتح");
};
const type = async (text) => {
  await evaluate(`(() => {
    const i = document.querySelector('[role="dialog"] input');
    const set = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    i.focus(); set.call(i, ${JSON.stringify(text)}); i.dispatchEvent(new Event('input', { bubbles: true }));
    return 1;
  })()`);
  await sleep(500);
};
const readRows = async () => JSON.parse(await evaluate(`(() => {
  const d = document.querySelector('[role="dialog"]');
  const kinds = new Set(['قسم', 'مصطلح', 'كارثة']);
  const rows = [];
  d.querySelectorAll('button').forEach((b) => {
    const badge = b.querySelector('span');
    const title = b.querySelector('span > span');
    if (!badge || !title) return;
    const k = (badge.textContent || '').trim();
    if (!kinds.has(k)) return;
    rows.push({ kind: k, title: (title.textContent || '').trim() });
  });
  return JSON.stringify(rows);
})()`));
const readFooter = async () => (await evaluate(`(() => { const d = document.querySelector('[role="dialog"]'); const spans = [...d.querySelectorAll('div > span')]; const f = spans.find((s) => (s.textContent || '').includes('Esc')); return f ? (f.textContent || '').trim() : ''; })()`)) || "";

const failures = [];
const fail = (msg) => failures.push(msg);

await openSearch();

await type("زلزال");
const quake = await readRows();
if (ORDER_PLANT) {
  await evaluate(`(() => { const d = document.querySelector('[role="dialog"]'); const b = [...d.querySelectorAll('button')].find((x) => (x.textContent || '').includes('كارثة')); if (!b) return 0; const c = b.cloneNode(true); b.parentElement.insertBefore(c, b.parentElement.firstChild); return 1; })()`);
  await sleep(300);
}
const rowsAfterPlant = ORDER_PLANT ? await readRows() : quake;
const secIdx2 = rowsAfterPlant.findIndex((r) => r.kind === "قسم" && r.title === "الزلازل");
const firstQuake2 = rowsAfterPlant.findIndex((r) => r.kind === "كارثة");
if (secIdx2 < 0) fail(`«زلزال» لا يعيد قسم «الزلازل» — النتائج: ${rowsAfterPlant.map((r) => r.kind + ":" + r.title.slice(0, 18)).join(" | ")}`);
else if (firstQuake2 >= 0 && firstQuake2 < secIdx2) fail(`قسم «الزلازل» بعد كارثة في «زلزال» (موضع القسم ${secIdx2 + 1}، أوّل كارثة ${firstQuake2 + 1})`);

for (const query of ["زلزال", "بركان", "صخر", "كارثة", "صفيحة", "موجة"]) {
  await type(query);
  let rows = await readRows();
  if (CAP_PLANT && query === "زلزال") {
    await evaluate(`(() => { const d = document.querySelector('[role="dialog"]'); const b = [...d.querySelectorAll('button')].find((x) => (x.textContent || '').includes('كارثة')); if (!b) return 0; for (let i = 0; i < 5; i++) { const c = b.cloneNode(true); b.parentElement.appendChild(c); } return 1; })()`);
    await sleep(300);
    rows = await readRows();
  }
  const counts = rows.reduce((a, r) => { a[r.kind] = (a[r.kind] || 0) + 1; return a; }, {});
  for (const [k, n] of Object.entries(counts)) if (n > MAX_PER_KIND) fail(`«${query}»: نوع «${k}» أخذ ${n} من ${rows.length} (السقف ${MAX_PER_KIND})`);
  if (rows.length > LIMIT) fail(`«${query}»: القائمة ${rows.length} صفًّا (السقف ${LIMIT})`);
}

await type("ززز");
const emptyFooter = await readFooter();
const emptyRows = await readRows();
if (emptyRows.length !== 0) fail(`«ززز» أعادت ${emptyRows.length} صفًّا — لا يمكن قياس حالة الفراغ`);
if (emptyFooter.includes("للتنقل")) fail(`قائمة فارغة وتلميحها «${emptyFooter}» — يعد بمفاتيح تنقل إلى لا شيء`);
if (!emptyFooter.includes("Esc")) fail(`قائمة فارغة وتلميحها «${emptyFooter}» لا يذكر Esc`);
await type("زلزال");
const filledFooter = await readFooter();
if (!filledFooter.includes("للتنقل")) fail(`قائمة فيها نتائج وتلميحها «${filledFooter}» لا يذكر مفاتيح التنقل`);

await type("ماغما");
const doc = await send("DOM.getDocument", { depth: -1 });
const q = await send("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector: '[role="dialog"] input' });
const ax = await send("Accessibility.getPartialAXTree", { nodeId: q.result.nodeId, fetchRelatives: false });
const node = (ax.result.nodes || [])[0];
const axName = node?.name?.value ?? "";
const axValue = node?.value?.value ?? "";
if (!axName.includes("ابحث في المنصة")) fail(`اسم حقل البحث في شجرة الوصول «${axName}» لا يسمّي الفعل`);
if (axValue.trim() !== "ماغما") fail(`قيمة الحقل في شجرة الوصول «${axValue}» ليست ما كُتب`);
if (axName.includes("ماغما")) fail(`اسم الحقل يحمل القيمة المكتوبة («${axName}») — يُقرأ الاثنان جملة واحدة`);

// 5) كل قسم يُوجد بالكلمات التي يكتبها الطالب: اسمه، وجمعه، ومفرده، وكلمة شائعة
// له. الجدول هنا لا في nav.ts، حتى لا يُثبت الجدولُ نفسه: البوّابة تشترط أن يغطّي
// الجدول كل قسم في الموجّه، فقسم جديد بلا كلمات يفشل بدل أن يُشحن غير موجود.
const SECTION_FORMS = {
  home: ["الرئيسية", "البداية"],
  layers: ["طبقات الأرض", "طبقة", "طبقات"],
  volcano: ["البراكين", "بركان", "براكين"],
  quake: ["الزلازل", "زلزال", "زلازل"],
  plates: ["الصفائح", "صفيحة", "صفائح"],
  waves: ["الموجات", "موجة", "أمواج"],
  rock: ["الصخور", "صخرة", "صخور"],
  time: ["الزمن", "زمن", "عصور"],
  quiz: ["الاختبار", "اختبار", "أسئلة"],
  glossary: ["الموسوعة", "مصطلح", "قاموس"],
  history: ["الكوارث", "كارثة", "كوارث"],
  safety: ["السلامة", "سلامة", "إخلاء"],
};
const NAV_SRC = (await import("node:fs")).readFileSync("src/nav.ts", "utf8");
const ROUTER_IDS = [...NAV_SRC.matchAll(/\{\s*id:\s*"([a-z-]+)"/g)].map((m) => m[1]);
const LABEL_OF = {};
for (const m of NAV_SRC.matchAll(/\{\s*id:\s*"([a-z-]+)",\s*label:\s*([^,]+),/g)) {
  const raw = m[2].trim();
  const lit = raw.match(/^"([^"]*)"$/);
  const ref = raw.match(/^(CAT|SECTION)\.([A-Za-z]+)$/);
  const VOCAB = await import("../src/data/copy.ts");
  LABEL_OF[m[1]] = lit ? lit[1] : (ref && VOCAB[ref[1]] ? VOCAB[ref[1]][ref[2]] : null);
}
for (const rid of ROUTER_IDS) if (!SECTION_FORMS[rid]) fail(`الجدول لا يغطّي قسم «${rid}» — قسم جديد بلا كلمات بحث يُشحن غير موجود`);
for (const rid of Object.keys(SECTION_FORMS)) if (!ROUTER_IDS.includes(rid)) fail(`الجدول يذكر «${rid}» وليس في الموجّه`);
for (const [rid, forms] of Object.entries(SECTION_FORMS)) {
  const label = LABEL_OF[rid];
  for (const form of forms) {
    await type(form);
    const rows = await readRows();
    const hit = rows.find((r) => r.kind === "قسم" && r.title === label);
    if (!hit) fail(`«${form}» لا يصل إلى قسم «${label}» — النتائج: ${rows.slice(0, 4).map((r) => r.kind + ":" + r.title.slice(0, 14)).join(" | ") || "لا شيء"}`);
  }
}

if (failures.length) {
  console.error("✗ البحث:");
  for (const f of failures) console.error("  " + f);
  try { ws.close(); } catch { /* انتهى */ }
  process.exit(1);
}
console.log(`✓ البحث: «زلزال» يعيد قسم «الزلازل» في الموضع ${secIdx2 + 1} قبل أي كارثة (${rowsAfterPlant.length} صفًّا) · ستّة استعلامات لا يتجاوز فيها نوع ${MAX_PER_KIND} من ${LIMIT} · التلميح يتبع القائمة (فارغة: «${emptyFooter}») · حقل البحث اسمه «${axName}» وقيمته «${axValue}» مفصولان في شجرة الوصول`);
try { ws.close(); } catch { /* انتهى */ }
process.exit(0);
