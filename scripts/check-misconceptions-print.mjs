// بوّابة طباعة فهرس الأخطاء الشائعة: كل الأخطاء المنشورة في كل الوحدات على ورقة A4
// واحدة، والورقة هي الفهرس وحده.
//
// الشرط قبل القياس، كما في ورقة المراجعة وملاحظة المعلم: في وسائط الطباعة تصير
// اللوحة كتلة بيضاء عادية، وتُخفى الصفحة تحتها والستارة والأزرار والروابط.
// والحكم على عدد الصفحات من PDF نفسه لا من ارتفاع محسوب: القياس الأول كان
// panel.scrollHeight، وكان يساوي clientHeight دائمًا لأن اللوحة محكومة الارتفاع،
// فأعلن «صفحة واحدة» والـPDF صفحتان. الورقة التي تُطبع هي المرجع، فتُطبع وتُعدّ.
// ويُقاس أيضًا مجموع أطوال أبناء اللوحة مع حشوها، ليُعرف كم يفيض لا فقط أنه فاض.
//
// الإثبات: MIS_PRINT_PLANT=1 يُطيل القسم الأول فوق صفحة، ويجب أن يُقرأ إخفاقًا.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { teachingNotes } from "../src/data/teaching.ts";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PAGE_W = 794, PAGE_H = 1123, MARGIN = 45;
const USABLE = PAGE_H - MARGIN * 2;
const PLANT = process.env.MIS_PRINT_PLANT === "1";
// نبات الأرضية: تصغير الخطّ حتى تمرّ الصفحة يجب أن يُقرأ إخفاقًا.
const PLANT_SMALL = process.env.MIS_PRINT_PLANT_SMALL === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
// أرضية حجم الخط في الورقة: 11px. تُقاس كل عناصر النصّ المرسومة؛ ما تحت
// الأرضية يُفشل. «صفحة واحدة» ليست كافية إذا حُمّلت بتصغير الخط حتى تمرّ.
const MIN_PRINT_FS = 11;
const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-misprint-${process.pid}`, "about:blank"], { stdio: "ignore" });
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
await send("Emulation.setEmulatedMedia", { media: "print" });

await send("Page.navigate", { url: `${BASE}#/misconceptions` });
// الجاهزية: اللوحة موجودة وارتفاعها استقرّ على قياسين متطابقين.
let r = null, prev = -1;
for (let i = 0; i < 40; i++) {
  await sleep(350);
  await send("Emulation.setEmulatedMedia", { media: "print" });
  if (PLANT) await ev(`(() => { let st = document.getElementById('mis-plant'); if (!st) { st = document.createElement('style'); st.id = 'mis-plant'; document.head.append(st); } st.textContent = '.note-panel section:first-of-type{padding-top:1100px !important}'; return 1; })()`);
  r = await ev(`(() => {
    const a = document.querySelector('.note-panel');
    if (!a) return { mounted: false };
    const cs = getComputedStyle(a);
    const main = document.querySelector('main');
    const bd = document.querySelector('.note-backdrop');
    const live = [...a.querySelectorAll('a,button')].filter((x) => getComputedStyle(x).display !== 'none').length;
    return {
      mounted: true, pos: cs.position, bg: cs.backgroundColor, h: Math.ceil(a.scrollHeight),
      overX: a.scrollWidth - a.clientWidth,
      mainHidden: main ? getComputedStyle(main).display === 'none' : false,
      backdropHidden: bd ? getComputedStyle(bd).display === 'none' : false,
      live, rows: a.querySelectorAll('li').length, groups: a.querySelectorAll('section').length,
      text: a.innerText,
      // المحتوى من أعلى أول ابن إلى أسفل آخر ابن، والحشو ما فوقه وما تحته.
      ...(() => {
        const k = [...a.children];
        if (!k.length) return { contentH: 0, padY: 0 };
        const ab = a.getBoundingClientRect();
        const f = k[0].getBoundingClientRect(), l = k[k.length - 1].getBoundingClientRect();
        return { contentH: Math.round(l.bottom - f.top), padY: Math.round(f.top - ab.top) + Math.round(ab.bottom - l.bottom) };
      })(),
    };
  })()`);
  if (r && r.mounted && r.h === prev) break;
  prev = r && r.mounted ? r.h : -1;
}
if (!r || !r.mounted) { console.error("✗ الفهرس لم يُركَّب من #/misconceptions — لم يُقس"); done(1); }

const expected = teachingNotes.flatMap((n) => n.misconceptions.map((w) => w.says));
if (r.rows !== expected.length) failures.push(`${r.rows} صفًّا والبيانات فيها ${expected.length} خطأً`);
if (r.groups !== teachingNotes.length) failures.push(`${r.groups} مجموعة والبيانات فيها ${teachingNotes.length} وحدات`);
const missing = expected.filter((t) => !r.text.includes(t));
if (missing.length) failures.push(`${missing.length} خطأً من البيانات لا يظهر في الورقة: «${missing[0].slice(0, 30)}»`);
const dup = expected.filter((t) => r.text.split(t).length - 1 > 1);
if (dup.length) failures.push(`${dup.length} خطأً يظهر أكثر من مرة`);
if (r.pos !== "static") failures.push(`اللوحة ما زالت ${r.pos} في الطباعة`);
if (!/^rgb\(255, 255, 255\)$/.test(r.bg)) failures.push(`خلفية اللوحة ${r.bg} لا بيضاء`);
if (!r.mainHidden) failures.push("الصفحة تحت الفهرس تُطبع معه");
if (!r.backdropHidden) failures.push("الستارة تُطبع");
if (r.live > 0) failures.push(`${r.live} زرًّا أو رابطًا يُطبع في الورقة`);
if (r.overX > 0) failures.push(`فيض عرضي ${r.overX}px`);
// ارتفاع اللوحة المحسوب لا يُحكم به: هو clientHeight دائمًا. الحكم على PDF.
if (r.contentH + r.padY > USABLE) failures.push(`المحتوى ${r.contentH}px + الحشو ${r.padY}px = ${r.contentH + r.padY}px فوق ${USABLE}px متاحة على A4`);

// الحكم النهائي: اطبع الورقة كما يطبعها المعلم وعدّ صفحاتها.
if (PLANT_SMALL) await ev(`(() => { let st = document.getElementById('mis-small'); if (!st) { st = document.createElement('style'); st.id = 'mis-small'; document.head.append(st); } st.textContent = '.note-panel.mis-panel li{font-size:9px !important}'; return 1; })()`);
const mf = await minPrintFont();
if (!(mf >= MIN_PRINT_FS)) failures.push(`أصغر خطّ في الورقة ${Number.isFinite(mf) ? mf + "px" : "لم يُقرأ"} والأرضية ${MIN_PRINT_FS}px`);

const pdf = await send("Page.printToPDF", { printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.47, marginBottom: 0.47, marginLeft: 0.47, marginRight: 0.47 });
const buf = Buffer.from(pdf.result?.data ?? "", "base64");
if (!buf.length) failures.push("لم يُنتج الطباعة PDF — لم يُقس عدد الصفحات");
const pages = (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
writeFileSync(`/tmp/misconceptions-print-${process.pid}.pdf`, buf);
if (pages !== 1) failures.push(`${pages} صفحات في PDF والورقة المطلوبة صفحة واحدة — المحتوى ${r.contentH}px والحشو ${r.padY}px من ${USABLE}px متاحة`);
console.log(`الفهرس: ${r.rows} خطأً في ${r.groups} وحدات · محتوى ${r.contentH}px + حشو ${r.padY}px = ${r.contentH + r.padY}px من ${USABLE} · ${pages} صفحة في PDF · فيض ${r.overX}px${PLANT ? " · (نبات شغّال)" : ""}`);
if (failures.length) { for (const f of failures) console.error("✗ " + f); done(1); }
// الرسالة تُبنى من البيانات لا تُكتب بخط اليد: كتبت «واحد وعشرون خطأً في سبع
// وحدات» بعد أن صارت تسعًا وسبعة وعشرين، وهي رسالة تُقرأ كحقيقة.
console.log(`✓ طباعة الفهرس: ${teachingNotes.reduce((n, t) => n + t.misconceptions.length, 0)} خطأً في ${teachingNotes.length} وحدات، ورقة A4 واحدة، والورقة هي الفهرس وحده`);
done(0);
