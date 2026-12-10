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
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { quiz } from "../src/data/content.ts";
import { teachingNotes } from "../src/data/teaching.ts";
import { ALL, CAT } from "../src/data/copy.ts";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PAGE_W = 794, PAGE_H = 1123, MARGIN = 45;
const USABLE = PAGE_H - MARGIN * 2;
const PLANT = process.env.SUMMARY_PRINT_PLANT === "1";
const PLANT_COUNT = process.env.SUMMARY_PRINT_PLANT_COUNT === "1";
// نبات الوصل: كل رابط يحمل الفهرس صفرًا، فتفتح الخطة على الأول لا على خطأ الصفّ — يجب أن يُقرأ إخفاقًا.
const PLANT_LINK = process.env.SUMMARY_PRINT_PLANT_LINK === "1";
// نبات عدم التركيب: يُنزع اسم اللوحة في كل دورة، فلا تُركَّب أبدًا — يجب أن يُقرأ
// إخفاقًا، ويجب أن تحمل الرسالة ما وُجد في الصفحة لحظة الانقضاء.
const PLANT_NOMOUNT = process.env.SUMMARY_PRINT_PLANT_NOMOUNT === "1";
// نبات الحالة الفارغة: ينزع زرّ البدء، فيجب أن يُقرأ إخفاقًا — لأنّ الفحص يقيس
// الفعل لا الجملة.
const EMPTY_PLANT = process.env.SUMMARY_EMPTY_PLANT === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [];
// أرضية حجم الخط في الورقة: 11px. تُقاس كل عناصر النصّ المرسومة؛ ما تحت
// الأرضية يُفشل. «صفحة واحدة» ليست كافية إذا حُمّلت بتصغير الخط حتى تمرّ.
const MIN_PRINT_FS = 11;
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
const done = (c) => { try { closeTree(server); closeTree(proc); } catch { /* انتهى */ } process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح المتصفح"); done(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
// أخطاء الصفحة تُجمع لحظة وقوعها: رسالة «لم يُركَّب بعد 45 ث» بلا سببٍ مسمّى
// لا تقول ما انتظرته، وهي الحالة نفسها التي جعلت check-sim بلا فائدة قبل أن
// يسمّي استثناءه. فما يُسمّى هنا: استثناء غير ملتقط، خطأ طرفية، خطأ في سجلّ
// المتصفح — ويُطبع معه ما وُجد في الصفحة فعلًا عند الانقضاء.
const pageErrors = [];
ws.onmessage = (m) => {
  const o = JSON.parse(m.data);
  if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); return; }
  if (o.method === "Runtime.exceptionThrown") {
    const d = o.params.exceptionDetails || {};
    pageErrors.push(`استثناء: ${String(d.exception?.description || d.text || "").split("\n")[0].slice(0, 180)}`);
  } else if (o.method === "Runtime.consoleAPICalled" && (o.params.type === "error" || o.params.type === "warning")) {
    pageErrors.push(`طرفية ${o.params.type}: ${(o.params.args || []).map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 180)}`);
  } else if (o.method === "Log.entryAdded" && o.params.entry?.level === "error") {
    pageErrors.push(`سجلّ: ${String(o.params.entry.text).slice(0, 180)}`);
  }
};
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
await send("Page.enable"); await send("Runtime.enable"); await send("Log.enable");
await send("Emulation.setDeviceMetricsOverride", { width: PAGE_W, height: PAGE_H, deviceScaleFactor: 1, mobile: false });

// الزرع على الأصل نفسه: صفحة أولًا، ثم sessionStorage، ثم الوجهة.
await send("Page.navigate", { url: BASE });
await sleep(1200);
const seeded = await ev(`(() => { try { sessionStorage.setItem('geo_quiz_run', ${JSON.stringify(JSON.stringify(worst))}); return sessionStorage.getItem('geo_quiz_run') ? 1 : 0; } catch (e) { return 0; } })()`);
if (seeded !== 1) { console.error("✗ لم تُزرع المحاولة في sessionStorage"); done(1); }

// سجلّ من داخل الصفحة قبل الوجهة: كل تغيّر في الرابط، وكل ظهور/غياب للوحة،
// بزمنه. السطر الواحد من التاريخ يجيب ما لا تجيبه عشرون إعادة: في 2026-12-10
// أعاد التطبيق كتابة #/summary إلى #/home لأن الملخص لم يكن في قائمة الروابط
// المحفوظة، فقُرئ الرابط دليلًا بلا تاريخ. هذا يعطيه تاريخًا.
await ev(`(() => {
  window.__sumTap = [];
  const t0 = performance.now();
  const push = (kind, v) => window.__sumTap.push(Math.round(performance.now() - t0) + "ms " + kind + (v ? " " + v : ""));
  window.addEventListener("hashchange", () => push("hash→", location.hash));
  let last = !!document.querySelector('.summary-panel');
  push(last ? "panel+" : "panel-", location.hash);
  new MutationObserver(() => {
    const now = !!document.querySelector('.summary-panel');
    if (now !== last) { last = now; push(now ? "panel+" : "panel-", location.hash); }
  }).observe(document.documentElement, { childList: true, subtree: true });
  return 1;
})()`);

await send("Page.navigate", { url: `${BASE}#/summary` });
// الانتظار شرطيّ لا مؤقّت: 40 دورة × 300 مللي = 12 ث كانت تكفي محليًا وتنقضي
// على آلة CI محمّلة قبل أن يُركَّب الملخص (أخفق 98254af بـ«لم يُركَّب» في 14 ث).
// الشرط لم يُخفَّف (لا بدّ أن يُركَّب ويستقرّ)، والسقف رُفع إلى 45 ث، وزمن
// التركيب يُطبع في سطر النجاح حتى تُرى البطء بدل أن يمرّ صامتًا.
let r = null, prev = -1;
const t0 = Date.now();
let mountMs = null;
let tries = 0;
for (let i = 0; i < 150; i++) {
  tries = i + 1;
  await sleep(300);
  if (PLANT_NOMOUNT) await ev(`(() => { const a = document.querySelector('.summary-panel'); if (a) a.className = 'x'; return 1; })()`);
  await send("Emulation.setEmulatedMedia", { media: "print" });
  if (PLANT) await ev(`(() => { let st = document.getElementById('sum-plant'); if (!st) { st = document.createElement('style'); st.id = 'sum-plant'; document.head.append(st); } st.textContent = '.summary-panel section:first-of-type{padding-top:1100px !important}'; return 1; })()`);
  if (PLANT_LINK) await ev(`(() => { for (const a of document.querySelectorAll('.summary-panel a[href*="?m="]')) a.setAttribute('href', (a.getAttribute('href') || '').replace(/\\?m=\\d+/, '?m=0')); return 1; })()`);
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
      links: [...a.querySelectorAll('a')].map((x) => x.getAttribute('href') || ''),
      contentH: f && l ? Math.round(l.bottom - f.top) : 0,
      padY: f && l ? Math.round(f.top - ab.top) + Math.round(ab.bottom - l.bottom) : 0,
    };
  })()`);
  if (r && r.mounted && mountMs === null) mountMs = Date.now() - t0;
  if (r && r.mounted && r.contentH === prev) break;
  prev = r && r.mounted ? r.contentH : -1;
}

if (!r || !r.mounted) {
  const probe = await ev(`(() => {
    const root = document.getElementById('root');
    const body = document.body ? (document.body.innerText || "") : "";
    return {
      hash: location.hash, ready: document.readyState,
      panel: !!document.querySelector('.summary-panel'),
      rootKids: root ? root.children.length : -1,
      bodyLen: body.trim().length,
      head: body.trim().slice(0, 110).replace(/\s+/g, " "),
      script: (document.querySelector('script[type="module"]')?.getAttribute("src") || document.querySelector('script[src]')?.getAttribute("src") || "—"),
    };
  })()`);
  console.error(`✗ ملخص المحاولات لم يُركَّب من #/summary بعد ${Math.round((Date.now() - t0) / 1000)} ث (${tries} محاولة × 300 مللي) — ما وُجد في الصفحة وقتها: hash=${probe?.hash} ready=${probe?.ready} · .summary-panel ${probe?.panel ? "موجود" : "غائب"} · أبناء #root=${probe?.rootKids} · طول نصّ الصفحة=${probe?.bodyLen} · الوحدة=${probe?.script} · أوّل النصّ: «${probe?.head || "لا نصّ"}»`);
  const tap = await ev("JSON.stringify(window.__sumTap || [])");
  let tapList = [];
  try { tapList = JSON.parse(tap || "[]"); } catch { tapList = []; }
  console.error(`  تاريخ الرابط واللوحة (${tapList.length} حدثًا): ${tapList.length ? tapList.slice(0, 14).join(" · ") : "لا حدث واحد — لا تغيّر رابط ولا ظهرت لوحة"}`);
  if (pageErrors.length) console.error(`  أخطاء الصفحة (${pageErrors.length}): ${pageErrors.slice(0, 6).join(" · ")}${pageErrors.length > 6 ? ` … و${pageErrors.length - 6} غيرها` : ""}`);
  else console.error("  أخطاء الصفحة: لا استثناء ولا خطأ طرفية ولا سجلّ حتى لحظة الانقضاء — أي أن الصفحة لم تُبلّغ عن عطب، بل لم تُركّب");
  done(1);
}
// سطر الجاهزية يُطبع في كل تشغيل، ناجحًا أو فاشلًا: التشغيل الأخضر يحمل رقمه
// أيضًا، وإلا صار الرقم يُرى فقط في التشغيل الذي أخفق.
lines.push(`⏱ الملخص: ركّب في ${mountMs}ms · ${tries} محاولة من 150 · استقرّ عند ${r.contentH}px`);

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

// الوصل بالخطة: كل وحدة فيها خطأ منشور يجب أن تحمل رابط خطة الحصة على فهرس
// خطئها، وأن تكون الخطة نفسها تطبع الجملة نفسها التي طبعت هنا. الرابط وحده لا
// يثبت أن الورقتين متصلتان؛ الجملة في الورقتين تثبت.
const planLinks = [...new Set((r.links || []).filter((h) => h.startsWith("#/plan/")))]
  .map((h) => ({ href: h, m: h.match(/^#\/plan\/([a-z]+)\?m=(\d+)$/) }))
  .filter((x) => x.m);
const fallbacks = r.chips.length - planLinks.length;
lines.push(`روابط الخطة: ${planLinks.length} · وحدات بلا خطأ منشور (بلا رابط): ${fallbacks}`);
if (planLinks.length === 0) failures.push("لا رابط خطة حصة في الورقة — الملخص لا يوصل بالخطة");
for (const { href, m } of planLinks) {
  const page = m[1], idx = Number(m[2]);
  const note = teachingNotes.find((n) => n.page === page);
  const want = note?.misconceptions[idx];
  if (!want) { failures.push(`رابط ${href}: لا خطأ بهذا الفهرس في البيانات`); continue; }
  await send("Page.navigate", { url: `${BASE}${href}` });
  let t = null;
  for (let i = 0; i < 30; i++) {
    await sleep(300);
    await send("Emulation.setEmulatedMedia", { media: "print" });
    t = await ev(`(() => { const a = document.querySelector('.note-panel'); return a ? { mounted: true, text: a.innerText, opening: (a.querySelector('section p')?.innerText || '').trim() } : { mounted: false }; })()`);
    if (t && t.mounted && t.opening) break;
  }
  if (!t || !t.mounted) { failures.push(`خطة ${href}: لم تُركَّب`); continue; }
  if (!t.text.includes(want.says)) failures.push(`خطة ${href}: لا تطبع «${want.says.slice(0, 40)}» التي طبعها الملخص`);
  if (t.opening !== want.q) failures.push(`خطة ${href}: سؤال الافتتاح ليس خطأ الفهرس ${idx}`);
}

const mf = await minPrintFont();
if (!(mf >= MIN_PRINT_FS)) failures.push(`أصغر خطّ في الورقة ${Number.isFinite(mf) ? mf + "px" : "لم يُقرأ"} والأرضية ${MIN_PRINT_FS}px`);
else lines.push(`أصغر خطّ في الورقة ${mf}px (الأرضية ${MIN_PRINT_FS}px)`);
const pdf = await send("Page.printToPDF", { printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.47, marginBottom: 0.47, marginLeft: 0.47, marginRight: 0.47 });
const buf = Buffer.from(pdf.result?.data ?? "", "base64");
if (!buf.length) { console.error("✗ لم يُنتج الطباعة PDF"); done(1); }
writeFileSync(`/tmp/summary-print-${process.pid}.pdf`, buf);
console.log(`PDF: /tmp/summary-print-${process.pid}.pdf`);
const pages = (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
if (pages !== 1) failures.push(`${pages} صفحات في PDF والورقة المطلوبة صفحة واحدة — المحتوى ${r.contentH}px والحشو ${r.padY}px من ${USABLE}px`);
lines.push(`المحتوى ${r.contentH}px + الحشو ${r.padY}px = ${r.contentH + r.padY}px من ${USABLE}px · ${pages} صفحة في PDF`);

// زرّ الطباعة: موجود على الشاشة، ولا يُطبع. الورقة نفسها لا تحمل زرًّا.
await send("Page.navigate", { url: `${BASE}#/summary` });
await sleep(1200);
await send("Emulation.setEmulatedMedia", { media: "screen" });
const btns = await ev(`(() => {
  const a = document.querySelector('.summary-panel');
  if (!a) return { mounted: false };
  const vis = [...a.querySelectorAll('button')].filter((b) => getComputedStyle(b).display !== 'none' && b.getBoundingClientRect().width > 0);
  return { mounted: true, n: vis.length, labels: vis.map((b) => (b.innerText || b.getAttribute('aria-label') || '').trim()) };
})()`);
if (!btns || !btns.mounted) failures.push("الملخص لم يُركَّب بعد التنقل لإعادة فحص الأزرار");
else if (!btns.labels.some((l) => l.includes("طباعة"))) failures.push(`لا زرّ طباعة على الشاشة (${JSON.stringify(btns.labels)})`);

// المحاولة الثانية: الصفّ أخطأ في الخطأ الثاني لا الأول — هنا يفترق m=0 عن m=1،
// وهي الحالة الوحيدة التي تُظهر هل الرابط يحمل الخطأ الذي أخطأ فيه الصفّ أم الأول
// فقط. في المحاولة الأسوأ كل سؤال خاطئ، فأول خطأ منشور في الوحدة هو أيضًا أول
// سؤال خاطئ فيها، ولا تفرقة. هذه المحاولة تصنع الفرق.
const firstIdx = new Set(teachingNotes.flatMap((n) => (n.misconceptions[0] ? [n.misconceptions[0].q] : [])));
const secondSeed = {
  v: 1, cat: ALL, idx: 0, picked: null, streak: 0, done: true,
  items: quiz.map((q) => ({ q: q.q, o: q.opts.map((_, i) => i) })),
  answers: quiz.map((q, i) => ({ i, p: firstIdx.has(q.q) ? q.a : (q.a + 1) % q.opts.length })),
};
await send("Page.navigate", { url: BASE });
await sleep(900);
await ev(`(() => { sessionStorage.setItem('geo_quiz_run', ${JSON.stringify(JSON.stringify(secondSeed))}); return 1; })()`);
await send("Page.navigate", { url: `${BASE}#/summary` });
let s2 = null;
for (let i = 0; i < 30; i++) {
  await sleep(300);
  await send("Emulation.setEmulatedMedia", { media: "print" });
  if (PLANT_LINK) await ev(`(() => { for (const a of document.querySelectorAll('.summary-panel a[href*="?m="]')) a.setAttribute('href', (a.getAttribute('href') || '').replace(/\\?m=\\d+/, '?m=0')); return 1; })()`);
  s2 = await ev(`(() => {
    const a = document.querySelector('.summary-panel');
    if (!a) return { mounted: false };
    return {
      mounted: true,
      chips: [...a.querySelectorAll('section')].map((s) => (s.querySelector('span')?.innerText || '').trim()),
      links: [...a.querySelectorAll('a')].map((x) => x.getAttribute('href') || '').filter((h) => h.startsWith('#/plan/')),
      text: a.innerText,
    };
  })()`);
  if (s2 && s2.mounted && s2.links.length) break;
}
if (!s2 || !s2.mounted) failures.push("المحاولة الثانية: الملخص لم يُركَّب");
else {
  const expected = [];
  for (const n of teachingNotes) {
    const label = CAT[n.page] ?? n.page;
    const rows = secondSeed.answers.filter((a) => quiz[a.i].cat === label && a.p !== quiz[a.i].a);
    const mapped = rows.map((a) => n.misconceptions.findIndex((w) => w.q === quiz[a.i].q)).filter((x) => x >= 0);
    if (mapped.length) expected.push({ page: n.page, label, mis: Math.min(...mapped) });
  }
  const got = s2.links.map((h) => { const m = h.match(/^#\/plan\/([a-z]+)\?m=(\d+)$/); return m ? { page: m[1], mis: Number(m[2]) } : null; }).filter(Boolean);
  if (got.length !== expected.length) failures.push(`المحاولة الثانية: ${got.length} رابطًا والبيانات تعطي ${expected.length} وحدة`);
  for (const e of expected) {
    const g = got.find((x) => x.page === e.page);
    if (!g) { failures.push(`المحاولة الثانية: لا رابط لخطة ${e.page}`); continue; }
    if (g.mis !== e.mis) failures.push(`المحاولة الثانية: خطة ${e.page} على الخطأ ${g.mis} والصفّ أخطأ في ${e.mis}`);
  }
  const deep = expected.find((e) => e.mis >= 1);
  if (!deep) failures.push("المحاولة الثانية: لا وحدة يقع خطؤها في فهرس ≥ 1 — لا تفرقة تُقاس");
  else {
    await send("Page.navigate", { url: `${BASE}#/plan/${deep.page}?m=${deep.mis}` });
    let t2 = null;
    for (let i = 0; i < 30; i++) {
      await sleep(300);
      await send("Emulation.setEmulatedMedia", { media: "print" });
      t2 = await ev(`(() => { const a = document.querySelector('.note-panel'); return a ? { mounted: true, opening: (a.querySelector('section p')?.innerText || '').trim() } : { mounted: false }; })()`);
      if (t2 && t2.mounted && t2.opening) break;
    }
    const note = teachingNotes.find((n) => n.page === deep.page);
    if (!t2 || !t2.mounted) failures.push(`المحاولة الثانية: خطة ${deep.page} لم تُركَّب`);
    else if (t2.opening !== note.misconceptions[deep.mis].q) failures.push(`المحاولة الثانية: خطة ${deep.page} تفتح على سؤال غير خطأ الصفّ`);
  }
  lines.push(`المحاولة الثانية (الصفّ أخطأ في الخطأ الثاني): ${got.length} رابطًا، و${expected.filter((e) => e.mis >= 1).length} منها على فهرس ≥ 1`);
}

// ── الحالة الفارغة: الملخص بلا محاولة ────────────────────────────────────
// العطب وُجد بالقراءة على الموقع الحيّ عند 360x780: لوحة تملأ الشاشة، سطر واحد
// يقول «ابدأ الاختبار، ثم عُد إلى هنا» ولا زرّ يبدأه، وزرّ طباعة يطبع ورقة بيضاء.
// فالحالة الفارغة كانت طريقًا مسدودًا: تسمّي الفعل ولا تعطيه. هذا يقيس الفعل:
// زرّ يذهب إلى الاختبار ويُقرأ السؤال بعده، ولا زرّ طباعة حين لا شيء يُطبع.
await send("Emulation.setEmulatedMedia", { media: "screen" });
await ev("(() => { try { sessionStorage.removeItem('geo_quiz_run'); return 1; } catch { return 0; } })()");
await send("Page.navigate", { url: `${BASE}#/summary` });
let empty = null;
for (let i = 0; i < 60; i++) {
  await sleep(250);
  empty = await ev(`(() => { const a = document.querySelector('.summary-panel'); return a ? { mounted: true, text: (a.innerText || '').trim().slice(0, 90) } : { mounted: false }; })()`);
  if (empty?.mounted) break;
}
if (!empty || !empty.mounted) failures.push("الحالة الفارغة: الملخص لم يُركَّب من #/summary بلا محاولة");
else {
  if (EMPTY_PLANT) await ev(`(() => { const a = document.querySelector('.summary-panel a[href="#/quiz"]'); if (a) a.remove(); return 1; })()`);
  const st = await ev(`(() => {
    const a = document.querySelector('.summary-panel');
    const link = [...a.querySelectorAll('a')].find((x) => /ابدأ الاختبار/.test((x.innerText || '').trim()));
    const print = [...a.querySelectorAll('button')].find((x) => /طباعة/.test((x.innerText || '').trim()));
    return { href: link ? (link.getAttribute('href') || '') : null, print: !!print, text: (a.innerText || '').trim().slice(0, 90) };
  })()`);
  if (!st || st.href === null) failures.push(`الحالة الفارغة: لا زرّ يبدأ الاختبار — الجملة تسمّي الفعل ولا تعطيه («${st?.text || ""}»)`);
  else if (!/#\/quiz$/.test(st.href)) failures.push(`الحالة الفارغة: زرّ البدء يشير إلى «${st.href}» لا إلى الاختبار`);
  if (st && st.print) failures.push("الحالة الفارغة: زرّ الطباعة موجود ولا شيء يُطبع — ورقة بيضاء");
  if (st && st.href) {
    await ev(`(() => { const a = document.querySelector('.summary-panel'); const x = [...a.querySelectorAll('a')].find((y) => /ابدأ الاختبار/.test((y.innerText || '').trim())); if (x) x.click(); return 1; })()`);
    let q = null;
    for (let i = 0; i < 60; i++) { await sleep(250); q = await ev(`(() => ({ hash: location.hash, q: (document.body.innerText || "").includes("سؤال 1 من"), panel: !!document.querySelector('.summary-panel'), head: (() => { const t = document.body.innerText || ""; const i = t.indexOf("سؤال"); return i < 0 ? "لا كلمة سؤال" : t.slice(i, i + 24); })() }))()`); if (q.hash.startsWith("#/quiz") && q.q) break; }
    if (!q || !q.hash.startsWith("#/quiz")) failures.push(`الحالة الفارغة: الزرّ لم ينقل إلى الاختبار (الرابط الآن ${q?.hash ?? "—"})`);
    else if (!q.q) failures.push(`الحالة الفارغة: الانتقال إلى الاختبار بلا سؤال مرسوم — ما في الصفحة: «${q.head}»`);
    else if (q.panel) failures.push("الحالة الفارغة: اللوحة بقيت مفتوحة بعد الانتقال إلى الاختبار");
  }
  lines.push(`الحالة الفارغة: «ابدأ الاختبار» ${st?.href ? `→ ${st.href}` : "غائب"} · زرّ الطباعة ${st?.print ? "موجود" : "غائب"} · النقل إلى الاختبار ${st?.href ? "مقيس" : "لم يُقس"}`);
}
if (EMPTY_PLANT) console.log("  (نبات: زرّ البدء منزوع)");

console.log(lines.join("\n"));
if (PLANT) console.log("  (نبات: أول وحدة فوق صفحة)");
if (PLANT_COUNT) console.log("  (نبات: وحدة تعلن عددًا أقل)");
if (PLANT_LINK) console.log("  (نبات: الرابط بلا فهرس خطأ)");
if (failures.length) { for (const f of failures) console.error("✗ " + f); done(1); }
console.log(`✓ ملخص المحاولات: أسوأ محاولة (${quiz.length} سؤالًا كلها خاطئة) في ${pages} صفحة A4، المحتوى ${r.contentH + r.padY}px من ${USABLE}px، والحساب يجمع · ركّب في ${mountMs} مللي`);
done(0);
