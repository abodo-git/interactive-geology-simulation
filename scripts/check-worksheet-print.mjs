// بوّابة طباعة ورقة العمل: ورقة الطالب ومعها مفتاح الإجابة.
//
// لماذا: هذه الورقة تُطبع وتُوزَّع على طلاب، ولم تكن مقيسة بشيء. ثلاث خرائط
// ممكنة كلها صامتة: سؤال بلا سطر إجابة، ومفتاح يشير إلى حرف غير الذي يقع عليه
// الجواب في ورقة الطالب، وخطّ ينزل تحت الأرضية حتى تُحشر الورقة في صفحة.
//
// ما تقيسه، وكيف:
//  - السؤال والجواب يُقرآن من الورقة المرسومة نفسها (innerText في وسائط الطباعة)،
//    والحرف الصحيح يُقارن بنصّ الخيار الصحيح من بنك الأسئلة: لا يُعاد ترتيب
//    الخيارات هنا، فيُقارَن ما رُسم بما يقوله البنك.
//  - عدد الصفحات من PDF مطبوع فعلاً، ويُقارن بعدد القطع الذي تصممه الورقة
//    (8 أسئلة في الصفحة، 12 في صفحة المفتاح) — فسؤال فائض في قطعة يعني صفحة زائدة.
//  - أرضية حجم الخط 11px، كبقية أوراق الطباعة.
//
// الإثبات: WORKSHEET_PRINT_PLANT=size يُصغّر خطّ الورقة، و=page يُطيل سؤالاً
// فوق الصفحة، و=key يقلب حرفًا في المفتاح. الثلاثة يجب أن تُقرأ إخفاقًا.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { quiz } from "../src/data/content.ts";
import { CAT } from "../src/data/copy.ts";

const PORT_WEB = 5900 + Math.floor(Math.random() * 90), PORT = 9700 + Math.floor(Math.random() * 200);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PAGE_W = 794, PAGE_H = 1123;
const MIN_PRINT_FS = 11;
const PER_PAGE = 8, PER_KEY_PAGE = 12;
const LETTERS = ["أ", "ب", "ج", "د"];
const PLANT = process.env.WORKSHEET_PRINT_PLANT || "";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const failures = [], lines = [];
// الأوراق المقيسة تُجمع لسطر النجاح: عددها، صفحاتها، وأصغر خطّ فيها.
let sheetCount = 0, pagesMeasured = 0, worstSheetFs = Infinity;

// فئات الوحدات كما يعلنها بنك الأسئلة نفسه؛ الورقة تُبنى من التصفية نفسها
const MODULE_CAT = {
  layers: CAT.layers, quake: CAT.quake, volcano: CAT.volcano, plates: CAT.plates,
  rock: CAT.rock, waves: CAT.waves, time: CAT.time, history: CAT.history, safety: CAT.safety,
};
const questionsFor = (p) => quiz.filter((q) => q.cat === MODULE_CAT[p]);
const modulesWithQuestions = () => Object.keys(MODULE_CAT).filter((p) => questionsFor(p).length > 0);
const mixedQuestions = (mods, per) => mods.flatMap((p) => questionsFor(p).slice(0, Math.max(1, per)));

// نصّ السؤال ← الجواب الصحيح كما يقوله بنك الأسئلة، لا كما رتّبته الورقة
const correctByText = new Map();
for (const q of quiz) if (!correctByText.has(q.q)) correctByText.set(q.q, q.opts[q.a]);

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم"); process.exit(1); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-wsprint-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => { try { closeTree(server); closeTree(proc); } catch { /* انتهى */ } process.exit(c); };
let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح المتصفح"); done(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => {
  const r = await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) console.error("✗ خطأ في الصفحة: " + (r.result.exceptionDetails.exception?.description || "").split(String.fromCharCode(10))[0]);
  return r.result?.result?.value;
};
await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: PAGE_W, height: PAGE_H, deviceScaleFactor: 1, mobile: false });

const openSheet = async (hash) => {
  await send("Page.navigate", { url: `${BASE}${hash}` }); await sleep(2000);
  await send("Emulation.setEmulatedMedia", { media: "print" }); await sleep(400);
  if (PLANT === "size") await ev(`(()=>{const st=document.createElement('style');st.textContent='.worksheet p,.worksheet span{font-size:8px !important}';document.head.appendChild(st);return 1})()`);
  if (PLANT === "page") await ev(`(()=>{const st=document.createElement('style');st.textContent='.worksheet ol>li:first-child{padding-top:1000px !important}';document.head.appendChild(st);return 1})()`);
  if (PLANT === "key") await ev(`(()=>{const b=[...document.querySelectorAll('section ol>li span')].filter(s=>/^[أبجد]$/.test(s.innerText.trim()));const s=b[0];if(s)s.textContent=s.textContent.trim()==='أ'?'ب':'أ';return b.length})()`);
  return ev(`(() => {
    const sheet = document.querySelector('.worksheet');
    if (!sheet) return { mounted: false };
    const isKey = (li) => !!li.closest('section');
    const student = [...sheet.querySelectorAll('ol > li')].filter((li) => !isKey(li));
    const keyLis = [...sheet.querySelectorAll('section ol > li')];
    const qs = student.map((li) => {
      const qp = li.querySelector('div.flex > p');
      const qText = qp ? (qp.firstChild?.textContent || '').trim() : '';
      // الحرف والخيار ملتصقان في النصّ المرسوم (الشارة دائرة، والفراغ هامش لا حرف):
      // الحرف أول محرف، وبقيّة السطر هي الخيار.
      const opts = [...li.querySelectorAll('div.ws-cols > p')].map((p) => {
        const t = (p.innerText || '').trim();
        return { letter: t.slice(0, 1), text: t.slice(1).trim() };
      });
      return { q: qText, opts, hasAnswerLine: (li.innerText || '').includes('الإجابة:') };
    });
    const keys = keyLis.map((li) => {
      const spans = [...li.querySelectorAll('span')];
      const letter = spans.length > 1 ? (spans[1].innerText || '').trim() : '';
      // سطور المدخل: الرقم، الحرف، ثم التفسير — بلا تعبيرات نمطية في نصّ يُرسَل إلى الصفحة
      const parts = (li.innerText || '').split(String.fromCharCode(10)).map((x) => x.trim()).filter(Boolean);
      const whyLen = parts.slice(2).join(' ').length;
      return { letter, whyLen };
    });
    const leafFs = [...sheet.querySelectorAll('*')]
      .filter((el) => el.children.length === 0 && (el.textContent || '').trim())
      .map((el) => parseFloat(getComputedStyle(el).fontSize))
      .filter((n) => Number.isFinite(n));
    const toolbar = sheet.querySelector('.no-print');
    return {
      mounted: true,
      text: sheet.innerText,
      questions: qs, keys,
      minFs: leafFs.length ? Math.min(...leafFs) : NaN,
      toolbarHidden: toolbar ? getComputedStyle(toolbar).display === 'none' : true,
      liveControls: [...sheet.querySelectorAll('a,button')].filter((x) => (x.checkVisibility ? x.checkVisibility({ visibilityProperty: true }) : x.getClientRects().length > 0)).length,
      overX: document.documentElement.scrollWidth - ${PAGE_W},
    };
  })()`);
};

const pdfPages = async () => {
  const pdf = await send("Page.printToPDF", { printBackground: true, paperWidth: 8.27, paperHeight: 11.69, marginTop: 0.47, marginBottom: 0.47, marginLeft: 0.47, marginRight: 0.47 });
  const buf = Buffer.from(pdf.result.data, "base64");
  return (buf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
};

const checkSheet = async (label, hash, expected, wantKey) => {
  const r = await openSheet(hash);
  if (!r || !r.mounted) { failures.push(`${label}: الورقة لم تُركَّب من ${hash}`); return; }
  if (!r.toolbarHidden) failures.push(`${label}: شريط الأدوات يُطبع مع الورقة`);
  if (r.liveControls > 0) failures.push(`${label}: ${r.liveControls} زرًّا أو رابطًا يُطبع في الورقة`);
  if (r.overX > 0) failures.push(`${label}: فيض عرضي ${r.overX}px`);
  if (!(r.minFs >= MIN_PRINT_FS)) failures.push(`${label}: أصغر خطّ ${Number.isFinite(r.minFs) ? r.minFs + "px" : "لم يُقرأ"} والأرضية ${MIN_PRINT_FS}px`);
  if (r.questions.length !== expected.length) failures.push(`${label}: ${r.questions.length} سؤالاً مرسومًا والمتوقّع ${expected.length}`);

  // سؤال بسؤال: أربعة خيارات، سطر إجابة، والخيار الصحيح من البنك موجود مرة واحدة
  const correctLetter = [];
  r.questions.forEach((q, i) => {
    const tag = `${label} س${i + 1}`;
    if (q.opts.length !== 4) failures.push(`${tag}: ${q.opts.length} خيارًا مرسومًا بدل 4`);
    if (!q.hasAnswerLine) failures.push(`${tag}: بلا سطر «الإجابة:»`);
    const correct = correctByText.get(q.q);
    if (correct === undefined) { failures.push(`${tag}: نصّ السؤال لا يطابق أي سؤال في البنك — «${q.q.slice(0, 40)}»`); return; }
    const hits = q.opts.filter((o) => o.text === correct);
    if (hits.length !== 1) failures.push(`${tag}: الخيار الصحيح «${correct.slice(0, 40)}» ظاهر ${hits.length} مرات في الورقة`);
    else correctLetter[i] = hits[0].letter;
  });

  const pages = await pdfPages();
  const sheetPages = Math.ceil(expected.length / PER_PAGE);
  const keyPages = Math.max(1, Math.ceil(expected.length / PER_KEY_PAGE));
  // ورقة الطالب وحدها: عدد الصفحات محدَّد — قطعة من 8 أسئلة يجب أن تسع صفحة.
  // ومعها المفتاح: المفتاح يبدأ صفحة جديدة ويُسمح له بصفحاته المحسوبة، لا أكثر.
  const lo = sheetPages, hi = wantKey ? sheetPages + keyPages : sheetPages;
  if (pages < lo || pages > hi) failures.push(`${label}: ${pages} صفحة في PDF والمسموح ${lo === hi ? lo : `${lo}–${hi}`} (${expected.length} سؤالًا، ${PER_PAGE} في الصفحة${wantKey ? `، والمفتاح ${PER_KEY_PAGE} في صفحته` : ""})`);

  if (wantKey) {
    if (r.keys.length !== expected.length) failures.push(`${label}: المفتاح فيه ${r.keys.length} مدخلًا والمتوقّع ${expected.length}`);
    r.keys.forEach((k, i) => {
      const tag = `${label} مفتاح س${i + 1}`;
      if (!LETTERS.includes(k.letter)) failures.push(`${tag}: الحرف «${k.letter}» ليس من أ/ب/ج/د`);
      if (k.whyLen < 5) failures.push(`${tag}: مدخل المفتاح بلا تفسير مرسوم`);
      if (correctLetter[i] && k.letter !== correctLetter[i]) failures.push(`${tag}: المفتاح يشير إلى «${k.letter}» والجواب الصحيح مرسوم عند «${correctLetter[i]}»`);
    });
  }
  lines.push(`${label}: ${expected.length} سؤالًا · ${pages} صفحة · أصغر خطّ ${Number.isFinite(r.minFs) ? r.minFs + "px" : "—"}${wantKey ? ` · مفتاح ${r.keys.length}` : ""}`);
  sheetCount++; pagesMeasured += pages;
  if (Number.isFinite(r.minFs)) worstSheetFs = Math.min(worstSheetFs, r.minFs);
  return r.text;
};

// كل وحدة لها أسئلة، ثم ورقة مختلطة واحدة
const ONLY = process.env.WS_ONLY || "";
const modules = modulesWithQuestions().filter((p) => !ONLY || p === ONLY);
for (const p of modules) {
  const expected = questionsFor(p);
  await checkSheet(`ورقة ${p}`, `#/worksheet/${p}`, expected, false);
  await checkSheet(`مفتاح ${p}`, `#/worksheet/${p}/key`, expected, true);
}
// المختلطة تُقاس بوحدتين دائماً، حتى لو حُدّدت وحدة واحدة بـ WS_ONLY
const mixMods = modulesWithQuestions().slice(0, 2);
const mixExpected = mixedQuestions(mixMods, 4);
await checkSheet("ورقة مختلطة", `#/worksheet/mix/key?m=${mixMods.join(",")}&n=4`, mixExpected, true);

// الرابط يعيد الورقة نفسها: الورقة نفسها مرّتين بنصّ واحد
const a = await openSheet(`#/worksheet/${modules[0]}/key`);
const b = await openSheet(`#/worksheet/${modules[0]}/key`);
if (a && b && a.text !== b.text) failures.push(`${modules[0]}: الرابط نفسه أعاد ورقة مختلفة في المرّة الثانية`);

console.log(lines.join("\n"));
if (failures.length) { for (const f of failures) console.error("✗ " + f); done(1); }
console.log(`✓ طباعة ورقة العمل: ${sheetCount} ورقة (${modules.length} وحدة + مختلطة) في ${pagesMeasured} صفحة، أصغر خطّ ${Number.isFinite(worstSheetFs) ? worstSheetFs + "px" : "لم يُقرأ"} (الأرضية ${MIN_PRINT_FS}px)، والحرف في المفتاح هو موضع الجواب في الورقة`);
done(0);
