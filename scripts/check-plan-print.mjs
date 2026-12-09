// بوّابة طباعة خطة الحصة: صفحة A4 واحدة لكل وحدة، والورقة هي الخطة وحدها.
//
// الخطة تركيب من نصوص موجودة ومُتحقَّق منها في ملاحظة الوحدة: سؤال الخطأ الشائع
// بنصّه من بنك الاختبار، والحركة الصفّية، وسؤال التحقّق، وثلاثة أسئلة من بنك
// الوحدة. البوّابة تتحقّق أن كل نصّ منها يظهر في الورقة، وأن كل وحدة صفحة واحدة.
//
// والحكم على عدد الصفحات من PDF نفسه: قياس panel.scrollHeight على لوحة محكومة
// الارتفاع يساوي clientHeight دائمًا، فأعلن «صفحة واحدة» وPDF صفحتان في فهرس
// الأخطاء قبل هذه. الورقة التي تُطبع هي المرجع.
//
// وتُجمع أزمنة الفترات من الورقة المرسومة وتُقارن بمجموع الترويسة: ترويسة
// تقول 45 وفترات تجمع 40 عيب لا تراه عين ولا تُظهره لقطة، ولا تقيسه أي بوّابة
// أخرى هنا. كل بوّابات هذه الصفحة كانت خضراء والورقة خاطئة، لأن أزمنتها لم
// تُجمع. والعدد يُقرأ من النصّ المرسوم لا من ثابت في الشيفرة.
//
// الإثبات: PLAN_PRINT_PLANT=1 يُطيل القسم الأول فوق صفحة، ويجب أن يُقرأ إخفاقًا.
//          PLAN_PRINT_PLANT_TIME=1 يغيّر زمن فترة واحدة، فيجب أن يُفشل الجمع.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { teachingNotes } from "../src/data/teaching.ts";
import { planFor } from "../src/data/plan.ts";
import { quiz } from "../src/data/content.ts";
import { CAT } from "../src/data/copy.ts";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PAGE_W = 794, PAGE_H = 1123, MARGIN = 45;
const USABLE = PAGE_H - MARGIN * 2;
const PLANT = process.env.PLAN_PRINT_PLANT === "1";
const PLANT_TIME = process.env.PLAN_PRINT_PLANT_TIME === "1";
// نبات الوصل: الخطة تتجاهل الخطأ المسمّى وتفتح على الأول، فيجب أن يُقرأ إخفاقًا.
const PLANT_MIS = process.env.PLAN_PRINT_PLANT_MIS === "1";
// نبات التوزيع النسبي: الفترات تُضبط بالنسبة لا بالقاعدة، فتُقتطع الحركة.
const PLANT_PERIOD = process.env.PLAN_PRINT_PLANT_PERIOD === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
// أرضية حجم الخط في الورقة: 11px. تُقاس كل عناصر النصّ المرسومة؛ ما تحت
// الأرضية يُفشل. «صفحة واحدة» ليست كافية إذا حُمّلت بتصغير الخط حتى تمرّ.
const MIN_PRINT_FS = 11;
const lines = [];
// الحصص المقيسة وصفحاتها تُجمع لتُقرأ في سطر النجاح بدل تشغيل ثانٍ لقراءتها.
const periodsDone = [];
let planPages = 0;

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-planprint-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch { /* انتهى */ } process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح المتصفح"); done(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;

// أصغر خطّ مرسوم في اللوحة المطبوعة. تُقاس أوراق الشجرة كلها، فالنصّ الموروث
// من أب لا يُفلت: القيمة المحسوبة على العنصر الورقي هي ما يُطبع.
const minPrintFont = async () => {
  const fs = await ev(`(() => {
    const a = document.querySelector('.note-panel');
    if (!a) return [];
    return [...a.querySelectorAll('*')]
      .filter((el) => el.children.length === 0 && (el.textContent || '').trim())
      .map((el) => parseFloat(getComputedStyle(el).fontSize))
      .filter((n) => Number.isFinite(n));
  })()`);
  return Array.isArray(fs) && fs.length ? Math.min(...fs) : NaN;
};
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: PAGE_W, height: PAGE_H, deviceScaleFactor: 1, mobile: false });

for (const note of teachingNotes) {
  await send("Page.navigate", { url: `${BASE}#/plan/${note.page}` });
  let r = null, prev = -1;
  for (let i = 0; i < 40; i++) {
    await sleep(300);
    await send("Emulation.setEmulatedMedia", { media: "print" });
    if (PLANT_TIME) await ev(`(() => { let st = document.getElementById('plan-time-plant'); if (!st) { st = document.createElement('style'); st.id = 'plan-time-plant'; document.head.append(st); } st.textContent = ''; const secs = document.querySelectorAll('.note-panel section'); if (secs.length >= 4) { const sp = secs[3].querySelector('span'); if (sp) sp.textContent = '15 دقيقة'; } return 1; })()`);
    if (PLANT) await ev(`(() => { let st = document.getElementById('plan-plant'); if (!st) { st = document.createElement('style'); st.id = 'plan-plant'; document.head.append(st); } st.textContent = '.note-panel section:first-of-type{padding-top:1100px !important}'; return 1; })()`);
    r = await ev(`(() => {
      const a = document.querySelector('.note-panel');
      if (!a) return { mounted: false };
      const cs = getComputedStyle(a);
      const main = document.querySelector('main');
      const bd = document.querySelector('.note-backdrop');
      const live = [...a.querySelectorAll('a,button')].filter((x) => getComputedStyle(x).display !== 'none').length;
      const k = [...a.children];
      const ab = a.getBoundingClientRect();
      const f = k[0]?.getBoundingClientRect(), l = k[k.length - 1]?.getBoundingClientRect();
      return {
        mounted: true, pos: cs.position, bg: cs.backgroundColor,
        overX: a.scrollWidth - a.clientWidth,
        mainHidden: main ? getComputedStyle(main).display === 'none' : false,
        backdropHidden: bd ? getComputedStyle(bd).display === 'none' : false,
        live, text: a.innerText, sections: a.querySelectorAll('section').length,
        items: a.querySelectorAll('ol')[0]?.querySelectorAll('li').length ?? 0,
        keys: a.querySelectorAll('ol')[1]?.querySelectorAll('li').length ?? 0,
        // أزمنة الفترات ومجموع الترويسة كما يُرسمان، لا كما في الشيفرة.
        chips: [...a.querySelectorAll('section')].slice(0, 4).map((x) => (x.querySelector('span')?.innerText || '').trim()),
        header: (a.querySelector('h2')?.parentElement?.innerText || '').trim(),
        contentH: f && l ? Math.round(l.bottom - f.top) : 0,
        padY: f && l ? Math.round(f.top - ab.top) + Math.round(ab.bottom - l.bottom) : 0,
      };
    })()`);
    if (r && r.mounted && r.contentH === prev) break;
    prev = r && r.mounted ? r.contentH : -1;
  }
  if (!r || !r.mounted) { failures.push(`${note.page}: الخطة لم تُركَّب من #/plan/${note.page}`); continue; }

  // النصوص كلها من البيانات: الحركة، وسؤال التحقّق، وسؤال الخطأ الشائع، وأسئلة البطاقة.
  const bank = quiz.filter((q) => q.cat === CAT[note.page]);
  const picks = planFor(note.page).picks;
  // سؤال الافتتاح لا يعود في بطاقة الخروج.
  if (picks.some((q) => q.q === note.misconceptions[0].q)) failures.push(`${note.page}: سؤال الافتتاح مكرر في بطاقة الخروج`);
  // بطاقة الخروج لا تحمل سؤالين عن الفكرة نفسها (سؤالا المجال المغناطيسي).
  const tk = (x) => new Set(x.replace(/[^\u0621-\u064A\s]/g, " ").split(/\s+/).filter((w) => w.length > 2));
  const ov = (a, b) => { let n = 0; for (const w of a) if (b.has(w)) n++; return n / Math.max(1, Math.min(a.size, b.size)); };
  for (let i = 0; i < picks.length; i++) for (let j = i + 1; j < picks.length; j++) {
    if (ov(tk(picks[i].q), tk(picks[j].q)) > 0.4) failures.push(`${note.page}: سؤالان في البطاقة عن الفكرة نفسها — «${picks[i].q.slice(0, 30)}» و«${picks[j].q.slice(0, 30)}»`);
  }
  const needed = [
    ["الحركة", note.move],
    ["سؤال التحقّق", note.check],
    ["سؤال الخطأ الشائع", note.misconceptions[0].q],
    ["قول الطالب", note.misconceptions[0].says],
    ...picks.map((q, i) => [`سؤال البطاقة ${i + 1}`, q.q]),
    ...picks.map((q, i) => [`جواب المفتاح ${i + 1}`, q.opts[q.a]]),
    ...picks.map((q, i) => [`شرح المفتاح ${i + 1}`, q.why]),
  ];
  for (const [what, text] of needed) if (!r.text.includes(text)) failures.push(`${note.page}: ${what} لا يظهر في الورقة — «${String(text).slice(0, 40)}»`);
  if (r.items !== picks.length) failures.push(`${note.page}: ${r.items} سؤالًا في البطاقة والبيانات تعطي ${picks.length}`);
  // الجمع: الفترات الأربع مقابل مجموع الترويسة.
  const times = r.chips.map((c) => { const m = c.match(/(\d+)/); return m ? +m[1] : NaN; });
  const headerTotal = (() => { const m = r.header.match(/(\d+)\s*دقيقة/); return m ? +m[1] : NaN; })();
  if (times.length !== 4 || times.some((t) => !Number.isFinite(t) || t <= 0)) {
    failures.push(`${note.page}: أزمنة الفترات لم تُقرأ من الورقة (${JSON.stringify(r.chips)}) — لا جمع بلا أزمنة`);
  } else if (!Number.isFinite(headerTotal)) {
    failures.push(`${note.page}: مجموع الترويسة لم يُقرأ من الورقة («${r.header.slice(0, 40)}»)`);
  } else {
    const sum = times.reduce((x, y) => x + y, 0);
    if (sum !== headerTotal) failures.push(`${note.page}: الفترات تجمع ${sum} دقيقة (${times.join(" + ")}) والترويسة تقول ${headerTotal} — فرق ${headerTotal - sum}`);
    else lines.push(`${note.page}: الجمع ${times.join(" + ")} = ${sum} = الترويسة ${headerTotal}`);
  }
  if (r.sections !== 5) failures.push(`${note.page}: ${r.sections} أقسام والخطة خمسة (أربع فترات ومفتاح البطاقة)`);
  if (r.keys !== picks.length) failures.push(`${note.page}: ${r.keys} مفتاحًا والبطاقة ${picks.length} أسئلة`);
  if (r.pos !== "static") failures.push(`${note.page}: اللوحة ما زالت ${r.pos} في الطباعة`);
  if (!/^rgb\(255, 255, 255\)$/.test(r.bg)) failures.push(`${note.page}: خلفية اللوحة ${r.bg} لا بيضاء`);
  if (!r.mainHidden) failures.push(`${note.page}: الصفحة تحت الخطة تُطبع معها`);
  if (!r.backdropHidden) failures.push(`${note.page}: الستارة تُطبع`);
  if (r.live > 0) failures.push(`${note.page}: ${r.live} زرًّا أو رابطًا يُطبع في الورقة`);
  if (r.overX > 0) failures.push(`${note.page}: فيض عرضي ${r.overX}px`);
  if (r.contentH + r.padY > USABLE) failures.push(`${note.page}: المحتوى ${r.contentH}px + الحشو ${r.padY}px فوق ${USABLE}px متاحة على A4`);

  const mf = await minPrintFont();
  if (!(mf >= MIN_PRINT_FS)) failures.push(`${note.page}: أصغر خطّ في الورقة ${Number.isFinite(mf) ? mf + "px" : "لم يُقرأ"} والأرضية ${MIN_PRINT_FS}px`);
  const pdf = await send("Page.printToPDF", { printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.47, marginBottom: 0.47, marginLeft: 0.47, marginRight: 0.47 });
  const buf = Buffer.from(pdf.result?.data ?? "", "base64");
  if (!buf.length) { failures.push(`${note.page}: لم يُنتج الطباعة PDF`); continue; }
  writeFileSync(`/tmp/plan-${note.page}-${process.pid}.pdf`, buf);
  const pages = (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
  if (pages !== 1) failures.push(`${note.page}: ${pages} صفحات في PDF والورقة المطلوبة صفحة واحدة — المحتوى ${r.contentH}px والحشو ${r.padY}px من ${USABLE}px`);
  lines.push(`${note.page}: ${r.items} أسئلة بطاقة و${r.keys} مفتاحًا · محتوى ${r.contentH}px + حشو ${r.padY}px = ${r.contentH + r.padY}px من ${USABLE} · ${pages} صفحة في PDF`);
}

// الخطة تُفتح على خطأ بعينه لا على الأول دائمًا: ?m=1 في وحدة فيها خطآن يجب أن
// يجعل سؤال الافتتاح هو الخطأ الثاني، وأن يظهر ما يقوله الطالب فيه. هذا ما يربط
// ورقة «ما أخطأ فيه الصفّ» بالخطة التي تُدرَّس غدًا، لا مجرّد رابط بينهما.
const targeted = teachingNotes.filter((n) => n.misconceptions.length >= 2);
for (const note of targeted) {
  const want = note.misconceptions[1], other = note.misconceptions[0];
  await send("Page.navigate", { url: `${BASE}#/plan/${note.page}?m=1` });
  let t = null, prevT = -1;
  for (let i = 0; i < 40; i++) {
    await sleep(300);
    await send("Emulation.setEmulatedMedia", { media: "print" });
    if (PLANT_MIS) await ev(`(() => { const a = document.querySelector('.note-panel'); const p = a && a.querySelector('section p'); if (p) p.textContent = ${JSON.stringify(note.misconceptions[0].q)}; return 1; })()`);
    t = await ev(`(() => {
      const a = document.querySelector('.note-panel');
      if (!a) return { mounted: false };
      const secs = [...a.querySelectorAll('section')];
      const k = [...a.children];
      const ab = a.getBoundingClientRect();
      const f = k[0]?.getBoundingClientRect(), l = k[k.length - 1]?.getBoundingClientRect();
      return {
        mounted: true, text: a.innerText, sections: secs.length,
        opening: (secs[0]?.querySelector('p')?.innerText || '').trim(),
        contentH: f && l ? Math.round(l.bottom - f.top) : 0,
        padY: f && l ? Math.round(f.top - ab.top) + Math.round(ab.bottom - l.bottom) : 0,
      };
    })()`);
    if (t && t.mounted && t.contentH === prevT) break;
    prevT = t && t.mounted ? t.contentH : -1;
  }
  if (!t || !t.mounted) { failures.push(`${note.page}?m=1: الخطة لم تُركَّب`); continue; }
  if (t.opening !== want.q) failures.push(`${note.page}?m=1: سؤال الافتتاح «${t.opening.slice(0, 40)}» ليس الخطأ الثاني «${want.q.slice(0, 40)}»`);
  if (!t.text.includes(want.says)) failures.push(`${note.page}?m=1: ما يقوله الطالب في الخطأ الثاني لا يظهر`);
  if (t.text.includes(other.says) && other.says !== want.says) failures.push(`${note.page}?m=1: الخطة ما زالت تعرض الخطأ الأول`);
  if (!t.text.includes("الخطأ المختار من ملخص المحاولات")) failures.push(`${note.page}?m=1: لا شيء يقول إن الخطأ مختار`);
  if (t.sections !== 5) failures.push(`${note.page}?m=1: ${t.sections} أقسام والخطة خمسة`);
  const tpdf = await send("Page.printToPDF", { printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.47, marginBottom: 0.47, marginLeft: 0.47, marginRight: 0.47 });
  const tbuf = Buffer.from(tpdf.result?.data ?? "", "base64");
  const tpages = (tbuf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
  if (tpages !== 1) failures.push(`${note.page}?m=1: ${tpages} صفحات في PDF والخطة صفحة واحدة`);
  lines.push(`${note.page}?m=1: افتتاح على الخطأ الثاني · محتوى ${t.contentH}px · ${tpages} صفحة`);
}

// طول الحصة: القاعدة مكتوبة في planTimes، والبوّابة تقرأ الفترات من الورقة
// وتجمعها. التوزيع النسبي يقتطع من الحركة، فتُفحص الحركة نفسها: 20 عند 45،
// 20 عند 40 (لا تُموَّل الحصة القصيرة منها)، و25 عند 50.
for (const period of [40, 45, 50]) {
  await send("Page.navigate", { url: `${BASE}#/plan/layers?p=${period}` });
  let q = null, prevQ = -1;
  for (let i = 0; i < 40; i++) {
    await sleep(300);
    await send("Emulation.setEmulatedMedia", { media: "print" });
    if (PLANT_PERIOD) await ev(`(() => { const sp = [...document.querySelectorAll('.note-panel section')].slice(0,4).map((x) => x.querySelector('span')); const prop = [4,18,9,9]; sp.forEach((el, i) => { if (el) el.textContent = prop[i] + (i === 1 ? ' دقيقة' : ' دقائق'); }); return 1; })()`);
    q = await ev(`(() => {
      const a = document.querySelector('.note-panel');
      if (!a) return { mounted: false };
      const secs = [...a.querySelectorAll('section')];
      const k = [...a.children];
      const ab = a.getBoundingClientRect();
      const f = k[0]?.getBoundingClientRect(), l = k[k.length - 1]?.getBoundingClientRect();
      return {
        mounted: true,
        chips: secs.slice(0, 4).map((x) => (x.querySelector('span')?.innerText || '').trim()),
        header: (a.querySelector('h2')?.parentElement?.innerText || '').trim(),
        contentH: f && l ? Math.round(l.bottom - f.top) : 0,
        padY: f && l ? Math.round(f.top - ab.top) + Math.round(ab.bottom - l.bottom) : 0,
      };
    })()`);
    if (q && q.mounted && q.contentH === prevQ) break;
    prevQ = q && q.mounted ? q.contentH : -1;
  }
  if (!q || !q.mounted) { failures.push(`حصة ${period}: الخطة لم تُركَّب`); continue; }
  const ts = q.chips.map((c) => { const m = c.match(/(\d+)/); return m ? +m[1] : NaN; });
  const head = (() => { const m = q.header.match(/(\d+)\s*دقيقة/); return m ? +m[1] : NaN; })();
  if (ts.length !== 4 || ts.some((x) => !Number.isFinite(x))) { failures.push(`حصة ${period}: الفترات لم تُقرأ (${JSON.stringify(q.chips)})`); continue; }
  const total = ts.reduce((a, b) => a + b, 0);
  if (total !== period) failures.push(`حصة ${period}: الفترات تجمع ${total} (${ts.join(" + ")})`);
  if (head !== period) failures.push(`حصة ${period}: الترويسة تقول ${head}`);
  const wantMove = period === 50 ? 25 : 20;
  if (ts[1] !== wantMove) failures.push(`حصة ${period}: الحركة ${ts[1]} دقيقة والحدّ ${wantMove} — الحصة القصيرة تُموَّل من الحركة`);
  if (period === 40 && ts[0] !== 3) failures.push(`حصة 40: الافتتاح ${ts[0]} والحدّ الأدنى 3`);
  const ppdf = await send("Page.printToPDF", { printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.47, marginBottom: 0.47, marginLeft: 0.47, marginRight: 0.47 });
  const pbuf = Buffer.from(ppdf.result?.data ?? "", "base64");
  const ppages = (pbuf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
  if (ppages !== 1) failures.push(`حصة ${period}: ${ppages} صفحات في PDF`);
  lines.push(`حصة ${period}: ${ts.join(" + ")} = ${total} · الحركة ${ts[1]} · ${ppages} صفحة`);
  periodsDone.push(period); planPages += ppages;
}

// الاختيار ثم الطباعة: الورقة والرابط شيء واحد في الاتجاهين.
// ما فوق يفتح الرابط ويقرأ الورقة، أي الرابط يقود الورقة. وهنا العكس: المعلم
// ينقر «حصة 50 دقيقة» ثم يطبع. فإن غيّر الزرّ اللوحة وترك الرابط على 45، طبعت
// الورقة 50 والرابط يقول 45 — وهو العطب الذي كان في لوحة الخطة.
// الحكم: مجموع الفترات المرسومة = الطول الذي في الرابط، لا غيره.
await send("Page.navigate", { url: `${BASE}#/plan/layers` });
for (let i = 0; i < 40; i++) { await sleep(300); if (await ev(`!!document.querySelector('.note-panel')`)) break; }
let chipDone = false;
const chipOk = await ev(`(() => { const b = [...document.querySelectorAll('button[aria-label^="حصة"]')].find((x) => x.textContent.trim() === '50'); if (!b) return false; b.click(); return true; })()`);
if (!chipOk) failures.push("الاختيار ثم الطباعة: زرّ «حصة 50 دقيقة» غير موجود");
await sleep(700);
await send("Emulation.setEmulatedMedia", { media: "print" });
const picked = await ev(`(() => {
  const a = document.querySelector('.note-panel');
  if (!a) return { mounted: false };
  const secs = [...a.querySelectorAll('section')];
  return {
    mounted: true,
    chips: secs.slice(0, 4).map((x) => (x.querySelector('span')?.innerText || '').trim()),
    header: (a.querySelector('h2')?.parentElement?.innerText || '').trim(),
    hash: location.hash,
  };
})()`);
if (!picked || !picked.mounted) failures.push("الاختيار ثم الطباعة: الخطة لم تُركَّب بعد النقر");
else {
  const inUrl = (() => { const m = String(picked.hash).match(/[?&]p=([0-9]+)/); return m ? +m[1] : 45; })();
  const cells = picked.chips.map((c) => +String(c).replace(/[^0-9]/g, "")).filter((n) => Number.isFinite(n));
  const drawnTotal = cells.reduce((s, n) => s + n, 0);
  const drawnHead = (() => { const m = String(picked.header).match(/([0-9]+)\s*دقيقة/); return m ? +m[1] : NaN; })();
  if (cells.length !== 4) failures.push(`الاختيار ثم الطباعة: الفترات لم تُقرأ (${JSON.stringify(picked.chips)})`);
  if (drawnTotal !== inUrl) failures.push(`الاختيار ثم الطباعة: الورقة تجمع ${drawnTotal} دقيقة والرابط «${picked.hash}» يقول ${inUrl} — الورقة والرابط اختلفا`);
  if (drawnHead !== inUrl) failures.push(`الاختيار ثم الطباعة: ترويسة الورقة تقول ${drawnHead} والرابط «${picked.hash}» يقول ${inUrl}`);
  const cpdf = await send("Page.printToPDF", { printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.47, marginBottom: 0.47, marginLeft: 0.47, marginRight: 0.47 });
  const cpages = (Buffer.from(cpdf.result?.data ?? "", "base64").toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
  if (cpages !== 1) failures.push(`الاختيار ثم الطباعة: ${cpages} صفحات في PDF والخطة صفحة واحدة`);
  if (drawnTotal === inUrl && drawnHead === inUrl && cpages === 1) { chipDone = true; lines.push(`الاختيار ثم الطباعة: الزرّ 50 ← «${picked.hash}» · ${cells.join(" + ")} = ${drawnTotal} · ${cpages} صفحة`); }
}

console.log(lines.join("\n"));
if (PLANT) console.log("  (نبات شغّال)");
if (PLANT_MIS) console.log("  (نبات: الخطة تتجاهل الخطأ المسمّى وتفتح على الأول)");
if (PLANT_PERIOD) console.log("  (نبات: توزيع نسبي يقتطع من الحركة)");
if (failures.length) { for (const f of failures) console.error("✗ " + f); done(1); }
console.log(`✓ طباعة خطة الحصة: ${periodsDone.length} حصة (${periodsDone.join(" و")} دقيقة) في ${planPages} صفحة A4، كل حصة ورقة واحدة، والورقة هي الخطة وحدها` +
  (chipDone ? `، وحصة 50 المختارة من الزرّ تُطبع 50 على ورقة واحدة ورابطها يحملها (${periodsDone.length + 1} ورقة مقيسة)` : ""));
done(0);
