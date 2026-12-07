// بوّابة طباعة ملخص المحاولات: صفحة A4 واحدة في أسوأ محاولة، والحساب صحيح.
//
// أسوأ محاولة هي المحاولة التي تُخطئ في كل سؤال — 83 سؤالًا، كل وحدة فيها
// أخطاء، وكل خطأ شائع منشور يظهر. وهي المدخل الوحيد الذي يمكن أن يكسر الصفحة،
// فمحاولة جيدة خضراء لا تقول شيئًا. لذلك تُزرع هذه المحاولة في sessionStorage
// قبل الفتح، وتُقرأ النتيجة من الورقة المرسومة.
//
// الحكم على عدد الصفحات من PDF نفسه لا من scrollHeight: اللوحة المحكومة
// الارتفاع يعطي scrollHeight = clientHeight دائمًا، وهذا أعلن «صفحة واحدة»
// لورقة من صفحتين قبل اليوم.
//
// والحساب يُقرأ من الورقة: «صحيح + أخطأ = المحاولة» و«مجموع أخطاء الوحدات =
// الأخطاء المعلنة». عدد لا يجمع لا تراه عين ولا تُظهره لقطة.
//
// الإثبات: SUMMARY_PRINT_PLANT=1 يُطيل أول وحدة فوق صفحة، ويجب أن يُقرأ إخفاقًا.
//          SUMMARY_PRINT_PLANT_COUNT=1 يجعل وحدة تعلن خطأً واحدًا أقل، فيجب أن يُفشل الجمع.
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { quiz } from "../src/data/content.ts";
import { teachingNotes } from "../src/data/teaching.ts";
import { ALL } from "../src/data/copy.ts";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PAGE_W = 794, PAGE_H = 1123, MARGIN = 45;
const USABLE = PAGE_H - MARGIN * 2;
const PLANT = process.env.SUMMARY_PRINT_PLANT === "1";
const PLANT_COUNT = process.env.SUMMARY_PRINT_PLANT_COUNT === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
const lines = [];

// المحاولة الأسوأ: كل سؤال، كل جواب خاطئ، بترتيب الخيارات كما هو.
const items = quiz.map((q) => ({ q: q.q, o: q.opts.map((_, i) => i) }));
const answers = quiz.map((q, i) => ({ i, p: (q.a + 1) % q.opts.length }));
const worst = { v: 1, cat: ALL, idx: 0, picked: null, streak: 0, done: true, items, answers };
const catCount = new Set(quiz.map((q) => q.cat)).size;
const saysCount = new Set(teachingNotes.flatMap((n) => n.misconceptions.map((w) => w.says))).size;

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-sumprint-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { server.kill("SIGKILL"); proc.kill("SIGKILL"); } catch { /* انتهى */ } process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح المتصفح"); done(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: PAGE_W, height: PAGE_H, deviceScaleFactor: 1, mobile: false });

// الزرع على الأصل نفسه: صفحة أولًا، ثم sessionStorage، ثم الوجهة.
await send("Page.navigate", { url: BASE });
await sleep(1200);
const seeded = await ev(`(() => { try { sessionStorage.setItem('geo_quiz_run', ${JSON.stringify(JSON.stringify(worst))}); return sessionStorage.getItem('geo_quiz_run') ? 1 : 0; } catch (e) { return 0; } })()`);
if (seeded !== 1) { console.error("✗ لم تُزرع المحاولة في sessionStorage"); done(1); }

await send("Page.navigate", { url: `${BASE}#/summary` });
let r = null, prev = -1;
for (let i = 0; i < 40; i++) {
  await sleep(300);
  await send("Emulation.setEmulatedMedia", { media: "print" });
  if (PLANT) await ev(`(() => { let st = document.getElementById('sum-plant'); if (!st) { st = document.createElement('style'); st.id = 'sum-plant'; document.head.append(st); } st.textContent = '.summary-panel section:first-of-type{padding-top:1100px !important}'; return 1; })()`);
  if (PLANT_COUNT) await ev(`(() => { const b = document.querySelector('.summary-panel section span'); if (b) b.textContent = b.textContent.replace(/في\\s*(\\d+)/, (m, n) => 'في ' + Math.max(0, +n - 1)); return 1; })()`);
  r = await ev(`(() => {
    const a = document.querySelector('.summary-panel');
    if (!a) return { mounted: false };
    const cs = getComputedStyle(a);
    const main = document.querySelector('main');
    const bd = document.querySelector('.note-backdrop');
    const detail = a.querySelector('.summary-detail');
    const live = [...a.querySelectorAll('a,button')].filter((x) => getComputedStyle(x).display !== 'none').length;
    const secs = [...a.querySelectorAll('section')];
    const k = [...a.children];
    const ab = a.getBoundingClientRect();
    const f = k[0]?.getBoundingClientRect(), l = k[k.length - 1]?.getBoundingClientRect();
    return {
      mounted: true, pos: cs.position, bg: cs.backgroundColor,
      overX: a.scrollWidth - a.clientWidth,
      mainHidden: main ? getComputedStyle(main).display === 'none' : false,
      backdropHidden: bd ? getComputedStyle(bd).display === 'none' : false,
      live,
      text: a.innerText,
      detailShown: detail ? getComputedStyle(detail).display !== 'none' : false,
      sections: secs.length,
      // «أخطأت في N من M» لكل وحدة، كما تُرسم.
      chips: secs.map((s) => (s.querySelector('span')?.innerText || '').trim()),
      header: (a.querySelector('p')?.innerText || '').trim(),
      says: secs.reduce((n, s) => n + s.querySelectorAll('li').length, 0),
      contentH: f && l ? Math.round(l.bottom - f.top) : 0,
      padY: f && l ? Math.round(f.top - ab.top) + Math.round(ab.bottom - l.bottom) : 0,
    };
  })()`);
  if (r && r.mounted && r.contentH === prev) break;
  prev = r && r.mounted ? r.contentH : -1;
}

if (!r || !r.mounted) { console.error("✗ ملخص المحاولات لم يُركَّب من #/summary"); done(1); }

// الترويسة: صحيح + أخطأ = المحاولة، والأرقام من الورقة.
const hCorrect = (r.header.match(/صحيح على\s*(\d+)\s*من\s*(\d+)/) || []).slice(1).map(Number);
const hMissed = Number((r.header.match(/أخطأت في\s*(\d+)\s*\./) || [])[1]);
if (hCorrect.length !== 2) failures.push(`الترويسة لم تُقرأ من الورقة («${r.header.slice(0, 60)}»)`);
if (hMissed === undefined) failures.push(`عدد الأخطاء في الترويسة لم يُقرأ («${r.header.slice(0, 60)}»)`);

// الوحدات: كل وحدة تقول «أخطأت في N من M».
const mods = r.chips.map((c) => { const m = c.match(/في\s*(\d+)\s*من\s*(\d+)/); return m ? { missed: +m[1], total: +m[2] } : null; });
if (mods.some((m) => !m)) failures.push(`بطاقة وحدة لم تُقرأ (${JSON.stringify(r.chips)})`);
if (mods.length !== catCount) failures.push(`${mods.length} وحدة على الورقة والبنك فيه ${catCount} وحدات`);
if (r.sections !== mods.length) failures.push(`${r.sections} أقسام و${mods.length} بطاقات`);
if (r.says !== saysCount) failures.push(`${r.says} سطر «يقول الطالب» والبيانات فيها ${saysCount} خطأً شائعًا منشورًا`);

if (hCorrect.length === 2 && hMissed !== undefined && mods.every(Boolean)) {
  const [correct, total] = hCorrect;
  const sumMissed = mods.reduce((n, m) => n + m.missed, 0);
  const sumTotal = mods.reduce((n, m) => n + m.total, 0);
  if (correct + hMissed !== total) failures.push(`الترويسة: ${correct} + ${hMissed} = ${correct + hMissed} لا ${total}`);
  if (sumMissed !== hMissed) failures.push(`مجموع أخطاء الوحدات ${sumMissed} والترويسة تقول ${hMissed}`);
  if (sumTotal !== total) failures.push(`مجموع أسئلة الوحدات ${sumTotal} والمحاولة ${total}`);
  if (correct !== 0) failures.push(`المحاولة المزروعة كلها خاطئة والورقة تقول ${correct} صحيحة`);
  lines.push(`الحساب: ${correct} + ${hMissed} = ${total} · الوحدات ${mods.length} · مجموع الأخطاء ${sumMissed} · «يقول الطالب» ${r.says}`);
}

// الخصوصية: السطر يُطبع، ويقول ما يفعله لا اسم الميكانيزم.
const privacy = "تبقى في هذه الصفحة، وتذهب حين تغلقها";
if (!r.text.includes(privacy)) failures.push("سطر الخصوصية لا يُطبع في الورقة");
if (/sessionStorage|localStorage|جلسة المتصفح|تخزين مؤقت/i.test(r.text)) failures.push("الورقة تشرح الميكانيزم بدل أن تقول ما يحدث");

// الورقة وحدها: لا تفصيل سؤالًا سؤالًا، ولا زرّ، ولا الصفحة تحتها.
if (r.detailShown) failures.push("تفصيل الأسئلة يُطبع (يجب أن يبقى على الشاشة)");
if (r.live > 0) failures.push(`${r.live} زرًّا أو رابطًا يُطبع في الورقة`);
if (r.pos !== "static") failures.push(`اللوحة ما زالت ${r.pos} في الطباعة`);
if (!/^rgb\(255, 255, 255\)$/.test(r.bg)) failures.push(`خلفية اللوحة ${r.bg} لا بيضاء`);
if (!r.mainHidden) failures.push("الصفحة تحت الملخص تُطبع معه");
if (!r.backdropHidden) failures.push("الستارة تُطبع");
if (r.overX > 0) failures.push(`فيض عرضي ${r.overX}px`);
if (r.contentH + r.padY > USABLE) failures.push(`المحتوى ${r.contentH}px + الحشو ${r.padY}px فوق ${USABLE}px متاحة على A4`);

const pdf = await send("Page.printToPDF", { printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.47, marginBottom: 0.47, marginLeft: 0.47, marginRight: 0.47 });
const buf = Buffer.from(pdf.result?.data ?? "", "base64");
if (!buf.length) { console.error("✗ لم يُنتج الطباعة PDF"); done(1); }
writeFileSync(`/tmp/summary-print-${process.pid}.pdf`, buf);
console.log(`PDF: /tmp/summary-print-${process.pid}.pdf`);
const pages = (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
if (pages !== 1) failures.push(`${pages} صفحات في PDF والورقة المطلوبة صفحة واحدة — المحتوى ${r.contentH}px والحشو ${r.padY}px من ${USABLE}px`);
lines.push(`المحتوى ${r.contentH}px + الحشو ${r.padY}px = ${r.contentH + r.padY}px من ${USABLE}px · ${pages} صفحة في PDF`);

console.log(lines.join("\n"));
if (PLANT) console.log("  (نبات: أول وحدة فوق صفحة)");
if (PLANT_COUNT) console.log("  (نبات: وحدة تعلن عددًا أقل)");
if (failures.length) { for (const f of failures) console.error("✗ " + f); done(1); }
console.log(`✓ ملخص المحاولات: أسوأ محاولة (${quiz.length} سؤالًا كلها خاطئة) على ورقة A4 واحدة، والحساب يجمع`);
done(0);
