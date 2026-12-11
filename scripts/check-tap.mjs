// أرضية أهداف اللمس عند 360: كل ما يُضغط بإصبع يجب أن يكون 44×44 على الأقل.
//
// ولماذا هذه البوّابة: مشية 360 على الحيّ (2026-12-10) وجدت ثلاثة أهداف حقيقية
// تحت الأرضية — زرّ 36×36 وقائمة ارتفاعها 24 وزرّ عرضه 32 — في تطبيق عربي
// يُفتح على الهاتف أولًا.
//
// وقراران هنا يقرّران هل تقيس البوّابة أم تمرّ فقط:
//
// 1) الجمهور. `a/button/select` وحدها لا تكفي: القائمة التي وُجدت لأجلها ليست
//    بالضرورة أيًّا منها. فالجمهور = الأشكال الدلالية + كل عنصر `cursor:pointer`
//    أو `tabindex>=0` ليس داخل عنصر تفاعلي مقيس ولا داخل أيقونة SVG. وكل ما
//    استُثني يُعدّ ويُسمّى بسببه (مخفي، معطّل، sr-only، داخل أيقونة، داخل عنصر
//    تفاعلي)، فيُقرأ الجمهور ولا يُفترض. عنصر تفاعلي يسقط من العدّ بصمت هو
//    «جمهور فارغ أخضر» بلبوس آخر.
// 2) الأرضية. تُقاس الصندوق الخام كما هو، بلا تقريب: 43.94 تحت 44 وتُسمّى
//    ‏43.94. لو قُرّبت لصار في الوثيقة 44 وفي المقارنة 43، وهذا فمٌ يقول شيئًا
//    ويعمل آخر. (والمقاسات اليوم 43.94 و43.34 — تحت الأرضية بكسور، وتُسمّى كما هي.)
//
// النبات: TAP_PLANT=1 يصغّر أوّل زرّ إلى 30×30 فيجب أن تُقرأ حمراء وتسمّيه.
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { treeKey } from "./lib/tree-key.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PORT_WEB = 5400 + Math.floor(Math.random() * 300);
const PORT = 9410 + Math.floor(Math.random() * 60);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const ROUTES = ["home", "layers", "volcano", "quake", "plates", "waves", "rock", "time", "quiz", "glossary", "history", "safety"];
const FLOOR = 44;
// تسامح التخطيط الكسري، معلن ومشتقّ لا رقمًا بلا أب:
//   • أكبر قصر كسري مرصود في عنصر مصمَّم على 44 هو 0.002px (43.998).
//   • وحيود التخطيط على هذا الصندوق يقسّم الثلث: عروض 301.986 و147.993 و136.994
//     و132.875 — أي أن الكسر يتراكم بخطوة نحو 0.3px لا 0.05.
//   • فالتسامح 0.05px = 1/20 بكسل: أكبر من أي حيود مرصود بمرتبتين، وأصغر من
//     خطوة الكسر نفسها، وأصغر من أن يمرّر تصميمًا على 43 (يُرسم 43.000 فيُفشل).
// وقبولُه بالتسامح المسطور شيء، وقبولُه بتقريب الصندوق إلى 44 شيء آخر: الأول
// يُقرأ، والثاني يجعل في الوثيقة 44 وفي المقارنة 43.
const TOL = 0.05;
// مسافة الأمان من حدّ شريط التنقّل: عنصر على الحدّ بالضبط يمرّ أو يسقط بحسب
// البكسل الذي يصادف مرور التخطيط، فيتقلّب العدّ. 8 بكسل أكبر من أي حيود
// كسري مرصود (0.3) وأصغر من أن يزحزح تصميمًا سليمًا، فما دونه يُسمّى بمسافته.
const CLEARANCE = 8;
let PLANT = process.env.TAP_PLANT || "";
// سبعة نباتات في تشغيل واحد: كل نبات كان يشغّل متصفّحًا كاملًا ويمرّ على 12
// مسارًا، 30 ثانية × 7 = 210 ث = 45% من كلفة إعادة الختم، والنبات يعيش على
// «home» وحده. هنا يُشغَّل كل نبات على صفحة جديدة، والشرط المسبق قبل كل واحد
// أن تكون الصفحة نظيفة بكل الأعداد — فنبات سابق لا يستطيع أن يمرّر نباتًا لاحقًا.
// والترتيب يُعطى من الخارج (TAP_PLANTS) كي يُجرَّب ترتيبان ويثبت أن أثرًا لا يبقى.
const BATCH = (process.env.TAP_PLANTS || "").split(",").map((x) => x.trim()).filter(Boolean);
// سجلّ النباتات: كل نبات يسجّل بصمة الشجرة التي أثبت نفسه عليها آخر مرّة.
// والتشغيل العادي يطبع كل نبات آخر إثبات له على شجرة أخرى — يُطبع ولا يمنع،
// لسبب أسطر NOT RUN نفسها: نبات لم يُشغَّل منذ تحرّك الكود سكربت باسم جميل،
// ويجب أن يُسمّى لا أن يُوثق به.
const LEDGER = new URL("../docs/plant-ledger.json", import.meta.url);
const TREE = treeKey(new URL("../", import.meta.url).pathname);
const readLedger = () => { try { return JSON.parse(readFileSync(LEDGER, "utf8")); } catch { return {}; } };
const recordPlant = (p) => {
  const l = readLedger();
  l[p] = { tree: TREE, at: new Date().toISOString() };
  try { writeFileSync(LEDGER, JSON.stringify(l, null, 2) + "\n"); } catch { /* لا سجلّ، ولا يمنع القياس */ }
};
let plantBroken = false;

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
const chrome = ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا كروم — لا قياس، وهذا ليس نجاحًا"); try { closeTree(server); } catch { /* */ } process.exit(2); }
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-tap-${process.pid}`, "about:blank"], { stdio: "ignore" });
const done = (c) => {
  // النبات الذي بلغ حكمه يسجّل شجرته: الأحمر المتوقّع إثبات كالأخضر.
  // يُسجَّل النبات على أنه أثبت نفسه فقط إذا أخرج الحكمَ الذي يجب أن يخرجه:
  // 1 لنبات الصفحة (الغرس موجود فيجب أن تحمرّ)، و2 لنبات الشرط المسبق (يسقط
  // بلا عدّ). والنبات الذي يمرّ أخضر لا يُسجَّل: «مرّ» لا يقول إنّ البوّابة
  // تعرف أن تحمرّ، وهو بالضبط ما سُجّل لنبات never مرّة بلا أن يحمرّ.
  const expectedVerdict = (PLANT === "nonav" || PLANT === "float") ? 2 : 1;
  if (PLANT && !plantBroken && c === expectedVerdict) recordPlant(PLANT);
  try { closeTree(server); closeTree(proc); } catch { /* انتهى */ }
  process.exit(c);
};

let page = null;
for (let i = 0; i < 240 && !page; i++) { try { page = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ } if (!page) await sleep(250); }
if (!page) { console.error("✗ لم يفتح المتصفح"); done(2); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0; const pend = new Map();
ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable");
// الخادم قد يتأخّر: يُسأل حتى يجيب، وإلا قُرئت صفحة خطأ «لم تُركَّب» عيبًا.
for (let i = 0; i < 80; i++) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* يقلع */ }
  await sleep(250);
}

// أوّل عنصر تفاعلي في الجمهور نفسه: وجوده هو معنى «ركّبت».
const MOUNTED = `!!document.querySelector('a[href],button,select,input,textarea,summary,[role=button],[role=link],[role=tab]')`;

const PROBE = `(async () => {
  const SEM = "a[href],button,select,input,textarea,summary,[role=button],[role=link],[role=tab],[role=checkbox],[role=switch],[role=radio],[role=menuitem]";
  const SVG = new Set(["svg","path","g","circle","rect","line","polyline","polygon","use","text","tspan","defs","clippath","lineargradient","radialgradient","ellipse","marker"]);
  const pop = [], seen = new Set();
  const excl = { hidden: 0, disabled: 0, sr: 0, inIcon: 0, inInteractive: 0, offViewport: 0, partiallyVisible: 0 };
  const add = (el, why) => { if (seen.has(el)) return; seen.add(el); pop.push({ el, why }); };
  for (const el of document.querySelectorAll(SEM)) add(el, "semantic");
  const interactiveAncestor = (el) => { let p = el.parentElement; while (p) { if (seen.has(p)) return true; p = p.parentElement; } return false; };
  for (const el of document.querySelectorAll("body *")) {
    if (seen.has(el)) continue;
    const st = getComputedStyle(el);
    const wants = st.cursor === "pointer" || (el.getAttribute("tabindex") !== null && Number(el.getAttribute("tabindex")) >= 0);
    if (!wants) continue;
    if (SVG.has(el.tagName.toLowerCase()) || el.closest("svg")) { excl.inIcon++; continue; }
    if (interactiveAncestor(el)) { excl.inInteractive++; continue; }
    add(el, st.cursor === "pointer" ? "cursor" : "tabindex");
  }
  // شريط التنقّل السفلي الثابت: هو ما يسرق النقرة، فيُقاس ويُسمّى.
  // الشريط السفلي يُعرَّف بما يراه المستخدم: مرئي، وحدّه السفلي على حدّ الشاشة.
  // لا بصنف Tailwind ولا بـposition:fixed — الشرط الثاني كان يجعله غير موجود
  // لحظةَ ينتقل الشريط إلى التدفّق، فتصير قاعدة المسافة 8px معطّلة بلا أن يقول
  // شيء. وهذا شرط مسبق: إن غاب الشريط فالبوّابة لم تقع على الصفحة التي تسأل
  // عنها، فتخرج 2 ولا تطبع عدًّا.
  const navCands = [...document.querySelectorAll("nav")].filter((n) => {
    const st = getComputedStyle(n);
    if (st.display === "none" || st.visibility === "hidden" || Number(st.opacity) === 0) return false;
    return n.getBoundingClientRect().height > 0;
  });
  const navEl = navCands.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
  const navRect = navEl ? navEl.getBoundingClientRect() : null;
  // 0.5px لا 2px: شريط «موجود لكنه طافٍ 2 بكسل فوق الحدّ» ليس شريطًا على الحدّ،
  // و2 كانت تمرّره. النصف بكسل يسمح بتقريب التخطيط ويرفض الانزياح المقصود.
  const navAtEdge = !!navRect && Math.abs(navRect.bottom - window.innerHeight) <= 0.5;
  const navTop = navAtEdge ? navRect.top : null;
  const CLEARANCE = 8;
  const closeCalls = [];
  const byWhy = { semantic: 0, cursor: 0, tabindex: 0 };
  const violations = [];
  const hitFails = [];
  let testedRest = 0, testedCentred = 0;
  const describe = (el) => el.tagName.toLowerCase() + "«" + (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 18) + "»";
  const label = (el) => (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 24) || el.tagName.toLowerCase();
  // ما يراه الإصبع: صندوق العنصر مقصوصًا بما يقصّه عليه كلّ سلف يفيض.
  // عنصر نصفه خارج حاوية تمرير ليس صندوقه كلّه هدفًا، والنقاط التي تسقط على
  // الحاوية ليست عيبًا في العنصر بل في موضعه. تُقاس النقرة على المرئيّ.
  const visibleRect = (el) => {
    const r = el.getBoundingClientRect();
    let top = r.top, bottom = r.bottom, left = r.left, right = r.right;
    let p = el.parentElement;
    while (p && p !== document.documentElement) {
      const st = getComputedStyle(p);
      if (st.overflow !== "visible" || st.overflowX !== "visible" || st.overflowY !== "visible") {
        const pr = p.getBoundingClientRect();
        top = Math.max(top, pr.top); bottom = Math.min(bottom, pr.bottom);
        left = Math.max(left, pr.left); right = Math.min(right, pr.right);
      }
      p = p.parentElement;
    }
    // التقاطع الفارغ صفر لا سالب: عنصر مقصوص كلّه ليس «بطول سالب» بل بلا
    // جزء مرئي. السالب كان يمرّ من عتبة الأرضية كأنه رقم، فيُطبع -19.88 في
    // رسالة عيب ويُقرأ كأنه قياس. الصفر يقول الحقيقة: لا شيء مرئي.
    // التقاطع الفارغ سالبٌ في حساب الفترات، لا صفرًا: max(top) يتجاوز min(bottom)
    // حين لا يتقاطع الصندوق مع الحاوية المقصوصة. فالسالب ليس حالة مستحيلة —
    // قيس فعلًا على شجرة سليمة (layers: 137.00×-9.92). المستحيل هو أن **يخرج**
    // سالبًا من هنا ويُطبع كأنه قياس (187.99×-19.88 قرأها القارئ رقمًا).
    // فالقاعدة: يُقصّ عند الصفر، ويُحفظ الخام معه ليُسمّى الفراغ فراغًا،
    // والحارس على المخرَج نفسه: مستطيل مرئي ببعد سالب لا يمرّ.
    const w0 = right - left, h0 = bottom - top;
    const w = Math.max(0, w0), h = Math.max(0, h0);
    if (!(w >= 0 && h >= 0)) {
      const msg = "visibleRect: خرج ببعد سالب " + w + "×" + h + " — مخرَج غير ممكن";
      window.__tapErr = msg;
      throw new Error(msg);
    }
    return { top, bottom, left, right, width: w, height: h, rawWidth: w0, rawHeight: h0 };
  };
  const points = (el) => {
    const r = visibleRect(el);
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const hx = Math.min(21, r.width / 2 - 1), hy = Math.min(21, r.height / 2 - 1);
    const pts = [["المركز", cx, cy], ["يسارًا", cx - hx, cy], ["يمينًا", cx + hx, cy], ["أعلى", cx, cy - hy], ["أسفل", cx, cy + hy]];
    let tested = 0;
    const misses = [];
    for (const [name, x, y] of pts) {
      if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) continue;
      tested++;
      const t = document.elementFromPoint(x, y);
      if (!t || (t !== el && !el.contains(t))) misses.push(name + " ⇒ " + (t ? describe(t) : "لا شيء"));
    }
    return { tested, misses };
  };
  const measured = [];
  for (const { el, why } of pop) {
    const r = el.getBoundingClientRect();
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || r.width === 0 || r.height === 0) { excl.hidden++; continue; }
    if (r.width <= 1 || r.height <= 1) { excl.sr++; continue; }
    if (el.disabled === true || el.getAttribute("aria-disabled") === "true") { excl.disabled++; continue; }
    byWhy[why]++;
    if (r.width < ${FLOOR} - ${TOL} || r.height < ${FLOOR} - ${TOL}) {
      violations.push({ why, tag: el.tagName.toLowerCase(), t: (el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 28), w: r.width, h: r.height });
      continue;
    }
    if (r.bottom < 0 || r.top > window.innerHeight || r.right < 0 || r.left > window.innerWidth) { excl.offViewport++; continue; }
    measured.push(el);
    // مسافة الأمان: عنصر يقف على حدّ الشريط بالضبط يمرّ أو يسقط بحسب البكسل
    // الذي يصادف مرور التخطيط — فيتقلّب العدّ بين تشغيلين. الحدّ نفسه هو
    // العيب: عنصر على حدّ الشريط يُلمس بالخطأ. فيُسمّى بمسافته، ويصير
    // التقلّب مستحيلًا لأن ما كان يتقلّب صار غير مسموح.
    if (navEl && !navEl.contains(el)) {
      // المسافة تُقاس في نهاية تمرير الحاوية لا في أوّلها. عند scrollTop=0
      // الرقم يقيس موضع التمرير لا التخطيط: عنصر يقع على الحدّ لأن النصّ فوقه
      // طال بكسلين، فيتقلّب العدّ بين تشغيلين ويُسمّى عيبًا وهو ليس عيبًا.
      // في نهاية التمرير موضع آخر عنصر حقيقة تخطيط، والحشو السفلي على حاوية
      // التمرير هو ما يجعلها ≥ 8 — وهذا ما يُقاس هنا.
      let sc = el.parentElement, moved = null;
      while (sc) {
        const st = getComputedStyle(sc);
        if ((st.overflowY !== "visible" || st.overflowX !== "visible") && sc.scrollHeight > sc.clientHeight + 1) break;
        sc = sc.parentElement;
      }
      // النهاية تُطلب ثم تُنتظر: تمرير الحاوية إلى نهايتها يكشف محتوى يزيد
      // ارتفاعها القابل للتمرير بعد الإسناد وفي الإطار التالي (قِيس scrollTop
      // 3627 مقابل max 3633). والمسافة تُقرأ حينها أكبر بستّة، أي أن البوّابة
      // تُمرّر عنصرًا على 5px كأنّه 11. طرفا القياس في فضاء واحد لا يكفي: يجب
      // أن يكونا في اللحظة نفسها. والانتظار مشروط بعدد محاولات، ويُطبع عدده.
      if (sc) { moved = sc.scrollTop; sc.scrollTop = sc.scrollHeight; }
      for (let k = 0; k < 4 && sc; k++) {
        if (Math.abs(sc.scrollTop - (sc.scrollHeight - sc.clientHeight)) <= 0.5) break;
        await new Promise((r) => requestAnimationFrame(() => r()));
        sc.scrollTop = sc.scrollHeight;
        endTries++;
      }
      const rr = el.getBoundingClientRect();
      const gap = navTop - rr.bottom;
      if (sc) sc.scrollTop = moved;
      if (gap >= 0 && gap < CLEARANCE) closeCalls.push({ el: label(el), gap: Number(gap.toFixed(2)) });
    }
  }
  // تمريرة 1 — في موضعه: هل يصل الإصبع إليه حيث يراه المستخدم؟
  // ومن لم يظهر منه هدفٌ كامل (دون 44 مرئيًّا) لا يُسأل هذا السؤال: المستخدم
  // لا يرى هدفًا فيُلمسه. يُعدّ باسمه، ويُسأل عنه في التمريرة الثانية حيث
  // يُدحرج إلى الوسط فيظهر كاملًا. الأرضية 44 على الصندوق لم تُمَسّ.
  let endTries = 0;
  const restTargets = [];
  for (const el of measured) {
    const vr = visibleRect(el);
    if (vr.height < ${FLOOR} - ${TOL} || vr.width < ${FLOOR} - ${TOL}) { excl.partiallyVisible++; continue; }
    restTargets.push(el);
  }
  for (const el of restTargets) {
    const p1 = points(el);
    testedRest += p1.tested;
    if (p1.misses.length) hitFails.push({ phase: "rest", el: label(el), tag: el.tagName.toLowerCase(), tested: p1.tested, misses: p1.misses });
  }
  // تمريرة 2 — موسَّطًا: يُدحرج إلى وسط الشاشة ثم يُسأل السؤال نفسه. الأول عيب
  // في موضعه، والثاني «لا يُوصل إليه أصلًا»، وهما سؤالان لا سؤال واحد.
  for (const el of measured) {
    try { el.scrollIntoView({ block: "center", inline: "nearest" }); } catch (e) { /* لا شيء */ }
    const r2 = el.getBoundingClientRect();
    if (r2.bottom < 0 || r2.top > window.innerHeight) continue;
    // الأرضية نفسها على المرئي هنا، وإلا صار استثناء الموضع سترًا: من لا يظهر
    // منه هدفٌ كامل ولو وُسِّط في وسط الشاشة لا يستطيع المستخدم لمسه بأي حال،
    // فهو عيب يُسمّى لا عنصر يُستثنى. ومن ظهر كاملًا هنا نُقِل من الاستثناء
    // إلى الشهادة: التوسيط هو ما يجعل الاستثناء مشروعًا.
    const vr2 = visibleRect(el);
    if (vr2.height < ${FLOOR} - ${TOL} || vr2.width < ${FLOOR} - ${TOL}) {
      hitFails.push({ phase: "centredSmall", el: label(el), tag: el.tagName.toLowerCase(),
        shown: [Number(vr2.width.toFixed(2)), Number(vr2.height.toFixed(2))], tested: 0, misses: [] });
      continue;
    }
    const p2 = points(el);
    testedCentred += p2.tested;
    if (p2.misses.length) hitFails.push({ phase: "centred", el: label(el), tag: el.tagName.toLowerCase(), tested: p2.tested, misses: p2.misses });
  }
  return { pop: pop.length, byWhy, excl, violations, hitFails, testedRest, testedCentred, closeCalls, navTop, navAtEdge, endTries };
})()`;

const failures = [];
let violationsTotal = 0;
const unmeasured = [];
let measured = 0;
const exclTotal = { hidden: 0, disabled: 0, sr: 0, inIcon: 0, inInteractive: 0, offViewport: 0, partiallyVisible: 0 };
let testedRestTotal = 0, testedCentredTotal = 0;
let quizSubject = "";
const hitFailsAll = [];
const closeCallsAll = [];
let endTriesTotal = 0;
const byWhyTotal = { semantic: 0, cursor: 0, tabindex: 0 };
// تطبيق النبات في مكانه: دالة واحدة تُنادى من القياس ومن فحص الأثر، فلا
// ينحرف أحدهما عن الآخر.
const applyPlant = async (route) => {
  // نبات "nav" يعيد الهيكل الذي كان قبل الإصلاح، لا شيئًا آخر: الشريط مثبّتًا
  // خارج التدفّق، والجذر ليس عمودًا مرنًا، والمحتوى بطول الشاشة تحته. إن لم
  // يُقرأ أحمر فالنبات لا يحرس الإصلاح القائم (عمود مرن والشريط في التدفّق)
  // بل يحرس إصلاحًا سابقًا، ولا شيء يُثبت أن البوّابة ترى العيب.
  if (PLANT === "nav" && route === "home") {
    const r = await ev(`(() => {
      const navs = [...document.querySelectorAll('nav')].filter((n) => n.getBoundingClientRect().height > 0);
      const nav = navs.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
      const m = document.getElementById('main-content');
      if (!nav || !m) return 0;
      // الهيكل قبل الإصلاح يُعاد بأثره لا بمنتخِب: الشريط مثبّتًا خارج التدفّق
      // وصفحة لا تتمرّر، فما تحت الشريط لا يمكن دحرجته إلى وسط الشاشة أبدًا.
      // كان النبات يمسك '#root > div'، وبعد إعادة بناء الهيكل صارت تلك عقدة
      // أخرى، فصار يعيد شكلًا لا عيبًا ويطبع 0 على شجرة تحرسها البوّابة.
      nav.style.position = 'fixed'; nav.style.bottom = '0'; nav.style.left = '0'; nav.style.right = '0';
      // overflow:hidden يبقى قابلًا للتمرير برمجيًّا، فدحرجة scrollIntoView إليه
      // تُنجح ما لا ينجح في الهيكل القديم. العيب قبل الإصلاح لم يكن «الشريط فوق
      // المحتوى» فقط، بل أن لا مكان يُتمرّر إليه أصلًا: فما تحت الشريط يبقى تحته.
      if (!window.__tapNavLocked) { window.__tapNavLocked = Element.prototype.scrollIntoView; Element.prototype.scrollIntoView = function () {}; }
      return 1;
    })()`);
    if (r !== 1) { console.error("✗ نبات nav لم يجد العُقد — لا قياس"); plantBroken = true; done(2); }
    await sleep(250);
  }
  // نبات "bar" يحرس سؤال الموضع وحده: عنصر مثبّت فوق أسفل الشاشة، بلا مسّ
  // التخطيط ولا حشو ولا مرن — أي أنه لا يستطيع أن يحرّك صندوقًا واحدًا.
  // فإن لم يرتفع عدّ المكسوّ في موضعه بأسماء، فالبوّابة لا ترى شريطًا يعود
  // فوق المحتوى، وهذا نصف الإصلاح بلا حارس.
  // نبات "nonav" يحرس الشرط المسبق نفسه: يُخفي الشريط السفلي، فيجب أن تخرج
  // البوّابة 2 بلا أي عدّ. الغرض أن لا يعود أخضر صحيحًا على صفحة بلا شريط.
  if (PLANT === "nonav" && route === "home") {
    await ev(`(() => { document.querySelectorAll('nav').forEach((n) => { n.style.display = 'none'; }); return 1; })()`);
    console.log("PLANT nonav: أُخفي كل شريط تنقّل — الشرط المسبق يجب أن يسقط بـ2 بلا عدّ");
    await sleep(200);
  }
  // نبات "clearance" يحرس قاعدة الـ8px نفسها: يُثبّت زرًّا واحدًا على 6 بكسل من
  // حدّ الشريط. القاعدة كانت تُطبع «0» جولة كاملة وهي بلا موضوع يُقاس، ولم
  // يسقط شيء لأن لا شيء كان يُثبت أنها تشتعل. هذا يُثبته: العدّ يصير 1 والزرّ
  // يُسمّى، وexit 1.
  if (PLANT === "clearance" && route === "home") {
    // الزرّ يُضاف إلى body لا يُزاح داخل الصفحة: أي سلف بـtransform (ومنه حركة
    // anim-fade-up) يصير حاملًا لعناصر fixed، فالتثبيت داخله لا يعني الشاشة.
    // قِيس: زرّ بـposition:fixed داخل المحتوى بقي في مكانه (فراغ 691.6). والزرّ
    // المضاف على body يقيس خمسة بكسل فوق حدّ الشريط في كل لحظة، ولا يعتمد على
    // نهاية تمرير تتحرّك (3627 ثم 3633) ولا يخرج أي عنصر قائم من التدفّق.
    const r = await ev(`(() => {
      const navs = [...document.querySelectorAll('nav')].filter((n) => n.getBoundingClientRect().height > 0);
      const nav = navs.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
      if (!nav) return { ok: 0, why: 'لا شريط', n: 0 };
      const navR = nav.getBoundingClientRect();
      const navH = window.innerHeight - navR.top;
      const el = document.createElement('button');
      el.id = 'tap-plant-clearance';
      el.type = 'button';
      el.textContent = 'حدّ الشريط';
      el.style.cssText = 'position:fixed;left:8px;bottom:' + (navH + 5) + 'px;width:48px;height:44px;z-index:9998;';
      document.body.appendChild(el);
      const gapNow = nav.getBoundingClientRect().top - el.getBoundingClientRect().bottom;
      return { ok: Math.abs(gapNow - 5) <= 0.6 ? 1 : 0, n: document.querySelectorAll('button, a[href]').length, gap: Number(gapNow.toFixed(2)) };
    })()`);
    if (!r || !r.ok) { console.error(`✗ نبات clearance: لم يصل إلى 5 بكسل — الفراغ ${r ? r.gap : '؟'} · مرشّحون ${r ? r.n : 0}`); plantBroken = true; done(2); }
    console.log(`PLANT clearance: زرّ على ${r.gap} بكسل من حدّ الشريط (${r.n} عنصرًا في الصفحة) — يجب أن يُسمّى ويُعدّ 1`);
    await sleep(200);
  }
  // نبات "float" يحرس نصف الشرط المسبق الذي لا يمسّه nonav: الشريط موجود لكنه
  // طافٍ بكسلين فوق الحدّ. يجب أن يخرج 2 بلا عدّ، لا أن يمرّ.
  if (PLANT === "float" && route === "home") {
    await ev(`(() => {
      const navs = [...document.querySelectorAll('nav')].filter((n) => n.getBoundingClientRect().height > 0);
      const nav = navs.sort((a, b) => b.getBoundingClientRect().bottom - a.getBoundingClientRect().bottom)[0];
      if (!nav) return 0;
      nav.style.transform = 'translateY(-2px)';
      return 1;
    })()`);
    console.log("PLANT float: الشريط مرفوع 2px عن حدّ الشاشة — الشرط المسبق يجب أن يسقط بـ2");
    await sleep(200);
  }
  if (PLANT === "bar" && route === "home") {
    const r = await ev(`(() => {
      const d = document.createElement('div');
      d.id = 'tap-plant-bar';
      d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:120px;background:rgba(0,0,0,.55);z-index:9999';
      document.body.appendChild(d);
      return 1;
    })()`);
    if (r !== 1) { console.error("✗ نبات bar لم يُركَّب — لا قياس"); plantBroken = true; done(2); }
    console.log("PLANT bar: شريط مثبّت 120px فوق أسفل الشاشة، بلا مسّ التخطيط");
    await sleep(200);
  }
  if (PLANT === "1" && route === "home") {
    // ورقة أنماط لا أنماط سطرية: React يعيد رسم الزرّ فيعيد كتابة style،
    // فكان النبات يزول قبل القياس ويبقى اسمه (قِيس: «تحت 44: 0» في تشغيل
    // النبات نفسه). الورقة تعيش بعد إعادة الرسم، و!important تغلب.
    const r = await ev(`(() => {
      const st = document.createElement('style');
      st.textContent = '#main-content button { min-width:30px !important; width:30px !important; min-height:30px !important; height:30px !important; }';
      document.head.appendChild(st);
      return document.querySelector('#main-content button') ? 1 : 0;
    })()`);
    if (r !== 1) { console.error("✗ نبات 1 لم يجد زرًّا في المحتوى — لا قياس"); plantBroken = true; done(2); }
    console.log("PLANT 1: أوّل زرّ في المحتوى 30×30 بورقة أنماط — يجب أن يظهر تحت الأرضية");
    await sleep(200);
  }
  // نبات "never": عنصر صندوقه 44 لكنّه محبوس في حاوية 30px — يظهر منه 30
  // ولو وُسِّط. يحرس السؤال الثالث، وهو الوحيد الذي لم يكن له نبات.
  // موضوع النبات يُختار من الجمهور الذي تقيسه البوّابة فعلًا: زرّ داخل الشاشة
  // وصندوقه ≥44. الزرّ الأوّل في #main-content كان يقع فوق الشاشة (top −251)،
  // فكان يُستثنى بـ«خارج الشاشة» ولا يُقاس أبدًا: النبات كان يحرّك عدده بزرّ
  // آخر يدفعه التخطيط، ويُسجَّل «مُثبَتًا» وهو لم يمرّ بالحكم مرّة.
  if (PLANT === "never" && route === "home") {
    const r = await ev(`(() => {
      const cands = Array.from(document.querySelectorAll('#main-content button'));
      const b = cands.find((x) => { const q = x.getBoundingClientRect(); return q.top >= 0 && q.bottom <= window.innerHeight && q.width >= 44 && q.height >= 44; });
      if (!b || !b.parentNode) return 0;
      const w = document.createElement('div');
      w.id = 'tap-plant-never';
      w.style.cssText = 'height:30px;overflow:hidden;display:block';
      b.parentNode.insertBefore(w, b);
      w.appendChild(b);
      const wr = w.getBoundingClientRect();
      return (wr.top >= 0 && wr.bottom <= window.innerHeight) ? 1 : 2;
    })()`);
    if (r === 2) { console.error("✗ نبات never: الزرّ المحبوس خارج الشاشة بعد الغرس — البوّابة تستثنيه ولا تقيسه، فالنبات لا يمرّ بالحكم"); plantBroken = true; done(2); }
    if (r !== 1) { console.error("✗ نبات never لم يجد زرًّا مقيسًا في الشاشة — لا قياس"); plantBroken = true; done(2); }
    console.log("PLANT never: زرّ محبوس في حاوية 30px — يجب أن يُعدّ «أصغر من هدف كامل ولو موسَّطًا»");
    await sleep(250);
  }
};

// أثر كل نبات، معلن قبل تشغيله: العدد الذي يزعم تحريكه واتجاهه. ونبات يمرّ
// أخضر وهو لا يحرّك عدده نبات لم يفعل شيئًا واسمه بقي — وهذا ما حدث فعلًا:
// نبات 1 كان يضبط أنماطًا سطرية يمسحها React، فطُبع «تحت 44: 0» في تشغيله.
const PLANT_EXPECT = {
  "1": { metric: "under44", min: 1 },
  "bar": { metric: "rest", min: 1 },
  "nav": { metric: "centred", min: 1 },
  "never": { metric: "centredSmall", min: 1 },
  "clearance": { metric: "clearance", min: 1 },
  "nonav": { metric: "precondition", min: 1 },
  "float": { metric: "precondition", min: 1 },
};
const countsOf = (p) => (p ? {
  under44: p.violations.length,
  rest: p.hitFails.filter((f) => f.phase === "rest").length,
  centred: p.hitFails.filter((f) => f.phase === "centred").length,
  centredSmall: p.hitFails.filter((f) => f.phase === "centredSmall").length,
  clearance: p.closeCalls.length,
  precondition: p.navAtEdge ? 0 : 1,
} : null);

// مجموعة النباتات تُشتقّ من الإعلان نفسه، لا من قائمة تُصان بيد. القائمة اليدوية
// بقيت ستّة بعد أن وُلد النبات السابع «never» في إعلانه، فكان سجلّه يُكتب في
// plant-ledger.json ولا يُقرأ أبدًا: نبات واحد من سبعة لا يمكن أن يُطبع غير مُثبَت.
const PLANTS = Object.keys(PLANT_EXPECT);
if (BATCH.length) {
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  const clean = (c) => c && !c.under44 && !c.rest && !c.centred && !c.centredSmall && !c.clearance && !c.precondition;
  const fired = [];
  const quiet = [];
  for (const p of BATCH) {
    PLANT = p;
    const exp = PLANT_EXPECT[p];
    if (!exp) { console.error(`✗ نبات بلا إعلان أثر: ${p} — لا يُشغَّل نبات لا يقول ماذا يحرّك`); quiet.push(p); continue; }
    // عنوان جديد في كل نبات: الانتقال إلى `#/home` وحدها لا يُعيد تحميل الصفحة
    // (تغيير الهاش داخل التطبيق نفسه)، فيبقى `<style>` النبات السابق حيًّا وتقرأ
    // البصمة أثرًا لم يُنظَّف. جُرِّب: نبات 1 مرّ، والستة بعده قرأت under44=22.
    await send("Page.navigate", { url: `${BASE}?plant=${encodeURIComponent(p)}&n=${fired.length + quiet.length}#/home` });
    await sleep(1500);
    const before = countsOf(await ev(PROBE));
    if (!clean(before)) {
      console.error(`✗ نبات ${p}: الصفحة لم تبدأ نظيفة — ${JSON.stringify(before)} — أثر نبات سابق باقٍ، فالترتيب يغيّر الحكم`);
      quiet.push(p);
      continue;
    }
    await applyPlant("home");
    await sleep(300);
    const after = countsOf(await ev(PROBE));
    const a = after ? after[exp.metric] : null;
    const verdict = (p === "nonav" || p === "float") ? 2 : 1;
    const ok = a !== null && a >= exp.min;
    console.log(`PLANT ${p}: ${exp.metric} قبل 0 بعد ${a} — ${ok ? `الحكم ${verdict} ✓` : "لم يتحرّك ✗"}`);
    if (!ok) { quiet.push(p); continue; }
    recordPlant(p);
    fired.push(p);
  }
  console.log(`النباتات في تشغيل واحد: ${fired.length} من ${BATCH.length} أطلقت — الترتيب ${BATCH.join(",")}${quiet.length ? ` · لم تُطلق: ${quiet.join("، ")}` : ""}`);
  if (quiet.length) { console.error(`✗ ${quiet.length} نباتًا لم يُطلق في التشغيل المجموع: ${quiet.join("، ")}`); done(1); }
  done(0);
}
if (PLANT) {
  const exp = PLANT_EXPECT[PLANT];
  if (!exp) { console.error(`✗ نبات بلا إعلان أثر: ${PLANT} — لا يُشغَّل نبات لا يقول ماذا يحرّك`); done(2); }
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: `${BASE}#/home` });
  await sleep(1500);
  const before = countsOf(await ev(PROBE));
  await applyPlant("home");
  await sleep(300);
  const after = countsOf(await ev(PROBE));
  const b = before ? before[exp.metric] : null, a = after ? after[exp.metric] : null;
  const moved = b === null || a === null ? null : a - b;
  console.log(`PLANT ${PLANT}: ${exp.metric} قبل ${b} بعد ${a} — الأثر ${moved === null ? "غير مقروء" : moved}`);
  if (moved === null || moved < exp.min) {
    console.error(`✗ نبات ${PLANT} لم يحرّك ${exp.metric} في الاتجاه المتوقّع (قبل ${b}، بعد ${a}) — نبات لا يحرّك عدده ليس حارسًا، وهو أحمر لا صامت`);
    plantBroken = true;
    done(1);
  }
}

for (const route of ROUTES) {
  await send("Emulation.setDeviceMetricsOverride", { width: 360, height: 780, deviceScaleFactor: 2, mobile: true });
  await send("Page.navigate", { url: `${BASE}#/${route}` });
  // حالة محفوظة تُورَّث: الاختبار يحفظ جولته في sessionStorage ويستأنف من حيث
  // وقف، فتشغيلان متتاليان يقيسان السؤال نفسه ويُسمّى الناتج تخطيطًا وهو
  // استمرارية. تُمسح قبل كل قياس، ويُطبع السؤال المقيس مع عدده فيبقى الرقم
  // منسوبًا إلى موضوع معروف.
  if (route === "quiz") { await ev(`(() => { try { sessionStorage.removeItem("geo_quiz_run"); } catch (e) {} return 1; })()`); await send("Page.navigate", { url: `${BASE}#/quiz` }); await sleep(1500); }
  await sleep(200);
  await applyPlant(route);
  // التركيب يُقاس بأوّل عنصر تفاعلي في الجمهور، لا بالرابط ولا بالحالة: هذه هي
  // العقدة التي ستُقاس، فإن وُجدت فالصفحة ركّبت. (كان الشرط غير المعلن هو الرابط
  // في نسخة سابقة، فصار سؤال التركيب يتبع الموجّه بدل أن يتبع الصفحة.)
  let mounted = false;
  for (let i = 0; i < 40 && !mounted; i++) { mounted = !!(await ev(MOUNTED)); if (!mounted) await sleep(250); }
  // القياس بعد سكون الحركة: بطاقات الرئيسية تدخل بحركة (anim-fade-up) بتحويل
  // مقياس، وقِيس زرّ ارتفاعه 44 في السكون و43.832 أثناء الحركة — أي أن البوّابة
  // كانت تقيس حالة لم تبلغها بعد وتسمّيها عيبًا في الحجم. تنتظر حتى لا تبقى
  // حركة تعمل، بسقف زمني، ثم تقيس.
  // والسقف ليس صمتًا: إن لم تسكن الحركة بعد المحاولات، فالحالة لم تُبلَغ،
  // والبوّابة تخرج 2 بلا عدّ وتسمّي السبب — لا تقيس حالة متحرّكة وتسمّيها
  // عيبًا في الحجم.
  let settled = false;
  for (let i = 0; i < 20 && !settled; i++) {
    const busy = await ev(`(() => { const a = document.getAnimations ? document.getAnimations() : []; return a.some((x) => x.playState === "running"); })()`);
    settled = !busy;
    if (!settled) await sleep(150);
  }
  if (!settled) {
    console.error(`\n✗ شرط مسبق: الحركة لم تسكن على ${route} بعد 20 محاولة (3 ث) — القياس أثناء الحركة يقرأ حالة لم توجد، فلا عدّ يُطبع`);
    console.error("  هذا رمز الخروج 2: أعد التشغيل؛ لا تُقرأ حالة متحرّكة قياسًا.");
    done(2);
  }
  let p = null;
  for (let i = 0; i < 8; i++) { p = await ev(PROBE); if (p && p.byWhy) break; await sleep(250); }
  if (route === "quiz") {
    const q = await ev(`(() => { const t = (document.querySelector('#main-content') || {}).innerText || ""; const l = t.split("\\n").find((x) => x.includes("؟")) || ""; return l.trim().slice(0, 40); })()`);
    quizSubject = q || "(بلا سؤال مقروء)";
  }
  if (p && p.byWhy && !p.navAtEdge) {
    console.error(`\n✗ شرط مسبق: لا شريط تنقّل عند حدّ الشاشة السفلي على ${route} — أهداف اللمس لم تُقس، ولا عدّ يُطبع`);
    console.error("  هذا رمز الخروج 2: البوّابة لم تقع على الصفحة التي تسأل عنها. أعد التشغيل بعد إصلاح الشريط.");
    done(2);
  }
  if (!p || !p.byWhy) {
    const inst = await ev(`window.__tapErr || ""`);
    if (inst) { console.error(`\n✗ عطل أداة لا صفحة: ${route} — ${inst}`); done(2); }
    unmeasured.push(route);
    const why = await ev(`JSON.stringify({ els: document.querySelectorAll('a[href],button,select,input,textarea,summary,[role=button]').length, root: document.getElementById("root")?.childElementCount ?? -1, t: (document.body.innerText||"").length })`);
    console.log(`· ${route}: تعذّر القياس — ${mounted ? "ركّبت ولم تُقس" : "الصفحة لم تُركَّب"} · ${why}`);
    continue;
  }
  measured += p.byWhy.semantic + p.byWhy.cursor + p.byWhy.tabindex;
  for (const k of Object.keys(byWhyTotal)) byWhyTotal[k] += p.byWhy[k];
  violationsTotal += p.violations.length;
  for (const k of Object.keys(exclTotal)) exclTotal[k] += p.excl[k] || 0;
  testedRestTotal += p.testedRest || 0;
  testedCentredTotal += p.testedCentred || 0;
  for (const f of p.hitFails || []) hitFailsAll.push({ route, ...f });
  endTriesTotal += p.endTries || 0;
  for (const c of p.closeCalls || []) closeCallsAll.push({ route, ...c });
  console.log(`· ${route}: جمهور ${p.pop} · مقيس ${p.byWhy.semantic + p.byWhy.cursor + p.byWhy.tabindex} (دلالي ${p.byWhy.semantic} · مؤشر ${p.byWhy.cursor} · تبويب ${p.byWhy.tabindex}) · مستثنى ${p.excl.hidden + p.excl.disabled + p.excl.sr + p.excl.inIcon + p.excl.inInteractive} · تحت ${FLOOR}: ${p.violations.length}`);
  for (const v of p.violations) failures.push(`${route}: <${v.tag}> ${v.w.toFixed(3)}×${v.h.toFixed(3)} «${v.t}» (${v.why === "semantic" ? "دلالي" : v.why === "cursor" ? "مؤشر" : "تبويب"})`);

}
ws.close();

console.log(`\nالجمهور: ${measured} عنصرًا مقيسًا (دلالي ${byWhyTotal.semantic} · مؤشر ${byWhyTotal.cursor} · تبويب ${byWhyTotal.tabindex}) في ${ROUTES.length} مسارًا`);
console.log(`المستثنى بأسبابه: مخفي ${exclTotal.hidden} · معطّل ${exclTotal.disabled} · sr-only ${exclTotal.sr} · داخل أيقونة ${exclTotal.inIcon} · داخل عنصر تفاعلي ${exclTotal.inInteractive} · خارج الشاشة ${exclTotal.offViewport} · ظاهر منه أقلّ من هدف كامل ${exclTotal.partiallyVisible}`);
const restFails = hitFailsAll.filter((f) => f.phase === "rest");
const centredFails = hitFailsAll.filter((f) => f.phase === "centred");
const centredSmallFails = hitFailsAll.filter((f) => f.phase === "centredSmall");
console.log(`النقرة: ${testedRestTotal} نقطة في الموضع · ${testedCentredTotal} نقطة بعد التوسيط — المركز وأربعة أطراف لكل عنصر مقيس داخل الشاشة، بـelementFromPoint`);
console.log(`المكسوّ في موضعه: ${restFails.length} · المكسوّ عند توسيطه: ${centredFails.length} · أصغر من هدف كامل حتى موسَّطًا: ${centredSmallFails.length} (ثلاثة أسئلة: عيب في الموضع، ولا يُوصل إليه أصلًا، ولا يُرى بحجمه أبدًا)`);
console.log(`نهاية تمرير الحاوية: ${endTriesTotal} محاولة انتظار في ${ROUTES.length} مسارًا — صفر يعني أنها كانت ثابتة عند القراءة، وأكثر يعني أنها تحرّكت فانتُظرت`);
console.log(`على حدّ الشريط (أقلّ من ${CLEARANCE} بكسل): ${closeCallsAll.length} — تُقاس في نهاية تمرير الحاوية، حيث مسافة آخر عنصر حقيقة تخطيط لا موضع تمرير؛ وعند أوّل التمرير كان الرقم يقيس إلى أين وصل المستخدم. الأرضية ${CLEARANCE} بكسل لم تُمَسّ`);
if (quizSubject) console.log(`موضوع الاختبار المقيس: «${quizSubject}» — حالة الجولة تُمسح قبل القياس، والسؤال يُطبع مع عدده لأن الاختبار يخلط الأسئلة في كل تحميل`);
for (const c of closeCallsAll) console.error(`  ✗ ${c.route}: «${c.el}» على ${c.gap} بكسل من حدّ الشريط (المطلوب ${CLEARANCE} على الأقل)`);
for (const f of hitFailsAll) console.error(f.phase === "centredSmall"
  ? `  ✗ ${f.route} [موسَّطًا]: <${f.tag}> «${f.el}» — يظهر منه ${f.shown[0]}×${f.shown[1]} ولو وُسِّط، أي دون ${FLOOR}×${FLOOR} بأي حال`
  : `  ✗ ${f.route} [${f.phase === "rest" ? "في موضعه" : "موسَّطًا"}]: <${f.tag}> «${f.el}» — ${f.misses.length} من ${f.tested} نقطة (${f.misses.join("، ")})`);
if (restFails.length) failures.push(`${restFails.length} عنصرًا يغطّيه غيره في موضعه`);
if (closeCallsAll.length) failures.push(`${closeCallsAll.length} عنصرًا على أقلّ من ${CLEARANCE} بكسل من حدّ الشريط`);
if (centredFails.length) failures.push(`${centredFails.length} عنصرًا يغطّيه غيره ولو وُسِّط`);
if (centredSmallFails.length) failures.push(`${centredSmallFails.length} عنصرًا لا يظهر منه هدف كامل ولو وُسِّط`);
if (unmeasured.length) {
  console.error(`\n✗ تعذّر القياس، لا حكم على الصفحة: ${unmeasured.length} مسارًا لم تُركَّب (${unmeasured.join("، ")}) — أعد التشغيل؛ لا تُعدّ نظيفة.`);
  done(2);
}
// الختم على الشجرة: شجرة لا تحمل نباتًا واحدًا مُثبتًا لا تمرّ. كان السطر يقول
// «تُطبع ولا تمنع»، وهو خطأ متساهل في الاتجاه الذي يمرّ — النوع الذي يُزال لا
// يُقيَّد. السجلّ يُختم محليًّا (recordPlant) ويُدفع مع الشجرة، فـ«0 من 7» على
// شجرة تعني أن الختم ناقص، لا أن النبات غير موجود.
{
  const l = readLedger();
  const stale = PLANTS.filter((p) => !l[p] || l[p].tree !== TREE);
  // المقام يُطبع دائمًا: «0 مُثبَتة · 6 غير مُثبَتة» ستّة وستّة لا تجمع إلى الحقيقة
  // وتبدو كاملة. العدد الذي يُقرأ بلا مقامه هو نفس الجملة التي جعلت خمس كِسَر
  // تُقرأ نجاحًا حتى قالت «خمس من ستّ».
  console.log(`النباتات: ${PLANTS.length - stale.length} من ${PLANTS.length} مُثبَتة على هذه الشجرة (${TREE})${stale.length ? ` · غير مُثبَتة: ${stale.join("، ")}` : ""}`);
  if (stale.length) failures.push(`${stale.length} من ${PLANTS.length} نباتًا بلا ختم على هذه الشجرة (${TREE}): ${stale.join("، ")} — شغّل check:tap على هذه الشجرة محليًّا وادفع docs/plant-ledger.json معها`);
}

if (failures.length) {
  for (const f of failures) console.error("  ✗ " + f);
  console.error(`\n✗ أهداف اللمس: ${violationsTotal} تحت ${FLOOR}×${FLOOR} · ${restFails.length} يغطّيه غيره في موضعه · ${centredFails.length} يغطّيه غيره ولو وُسِّط · ${centredSmallFails.length} لا يظهر كاملًا ولو وُسِّط · ${closeCallsAll.length} على حدّ الشريط — الصندوق يُقاس خامًّا بلا تقريب، والنقرة تُقاس بـelementFromPoint.`);
  done(1);
}
console.log(`✓ أهداف اللمس: كل ${measured} عنصرًا تفاعليًا في ${ROUTES.length} مسارًا عند 360 بلغ ${FLOOR}×${FLOOR} (بتسامح ${TOL}px) · 0 مكسوّ في موضعه · 0 مكسوّ عند توسيطه · 0 أصغر من هدف كامل ولو موسَّطًا · 0 على أقلّ من ${CLEARANCE} بكسل من حدّ الشريط · والمستثنى مسمّى بعدده وسببه`);
done(0);
