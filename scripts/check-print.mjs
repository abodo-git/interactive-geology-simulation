// حراسة الطباعة: كل معمل من المعامل الستة يجب أن يُطبع بجسم حقيقي لا برأس فارغ.
// الطريقة: نبني dist، نخدمه بـ vite preview محلياً، نطبع كل مسار إلى PDF بـ Chrome، ونعدّ أسطر النص.
// الخلفية: جذر المختبر flex h-full واللوحة مثبتة absolute، فكان الصندوق ينهار على الورق
// ويُقصّ كل شيء، فتخرج ثلاثة معامل برأس فقط (4 أسطر). هذه الحراسة تمنع عودة ذلك بصمت.
//
// ثلاثة مخرجات لا مخرجان، ولكلٍّ رمز خروج:
//   0 — قِيس كل معمل ومرّ.
//   1 — قِيس معمل وسقط: نصّ ناقص، أو صفحة بلا نصّ، أو ورقة انتهت في ثلثها، أو تصادم.
//   2 — تعذّر القياس: كروم لم يُكمل الطباعة مرّتين، فالبوّابة لم ترَ الورقة أصلًا.
// الرمز 2 يفشل البناء كالرمز 1، لكنه يقول شيئًا آخر: «لم أنظر» لا «الورقة مكسورة».
// السبب: في 2026-12-09 سقط هذا الفحص في CI لأن كروم انقضى سقفه مرّتين على quake
// (spawnSync ETIMEDOUT) بينما ستة معامل طُبعت سليمة، فقرأ الأحمر كأنه عيب في الورقة.
// بوّابة لا تفرّق «العيب موجود» من «لم أستطع أن أنظر» تعلّم الناس أن يتجاهلوها.

import { spawn, execFileSync } from "node:child_process";
import { counts, selfCheck, failLine, unmeasuredLine, successHead, notRunNote } from "./lib/print-summary.mjs";
import { printPlantVerdict } from "./lib/print-plant-verdict.mjs";
import { inflateSync } from "node:zlib";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const DIST = resolve("dist");
if (!existsSync(join(DIST, "index.html"))) {
  console.error("✗ لا يوجد dist — شغّل npm run build أولاً.");
  process.exit(1);
}

const chrome = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لم أجد Chrome لطباعة الصفحات."); process.exit(1); }
// من طبع ماذا: النسخة والمسار وعدد عمليات كروم الحيّة قبل أوّل طبعة. في
// 2026-12-09 طبع 158.0.8127.88 سبعة معامل في 187–207 ث، وعلق 158.0.8127.107
// على plates مرّتين عند سقف 180 ث، والفرق الوحيد بين التشغيلين هو رقعة كروم التي
// وصلت بها صورة المشغّل. سطرٌ لا يُطبع لا يُقارن، فتُقرأ الحادثة التالية من
// السجلّ نفسه لا من التخمين.
{
  const ver = execFileSync(chrome, ["--version"], { encoding: "utf8" }).trim();
  const n = execFileSync("sh", ["-c", "ps -eo stat,comm | awk '$1 !~ /Z/ && $2 ~ /chrome/' | wc -l"], { encoding: "utf8" }).trim();
  // الحيّة فقط: الجثث (Z) لا تعمل ولا تُنافس، وعدّها كان سيجعل الرقم كذبة.
  console.log(`· كروم الطباعة: ${chrome} · ${ver} · عمليات كروم حيّة الآن: ${n}`);
  // متصفّح غير مثبَّت بيئةٌ غير مثبَّتة: في 2026-12-09 طبع 158.0.8127.88 سبعة
  // معامل، وعلق 158.0.8127.107 على plates مرّتين عند السقف، فقُرئ التعليق
  // عيبًا في الورقة. EXPECTED_CHROME يُمرَّر من خطّ الأنابيب؛ وحين يُمرَّر
  // يوقف الفحص نفسه بالصوت العالي قبل أن يقيس، لأن «تغيّر المتصفّح» خبرٌ
  // يُقال في أوّل سطر لا يُستنتج من ثلاث دقائق صمت.
  const want = (process.env.EXPECTED_CHROME || "").trim();
  if (want && !ver.includes(want)) {
    console.error(`✗ توقّف القياس: المتصفّح تغيّر — المتوقّع ${want} والمُقاس ${ver}. لم تُفتح ورقة ولم يُحكم على شيء.`);
    process.exit(2);
  }
  if (!want) console.log("  (EXPECTED_CHROME غير مضبوط: النسخة مطبوعة أعلاه ولا يُقارَن بها أحد)");
}
const has = (b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } };
if (!has("pdftotext") || !has("pdfinfo")) {
  // غياب الأداة ليس حكمًا على الورقة: البوّابة لم تنظر. الرمز 2 يقول «أعد
  // التشغيل بعد تثبيت poppler» ولا يقول «الورقة مكسورة». وفي 2026-12-10 ماتت
  // خطوة التثبيت نفسها قبل أن تُشغَّل بوّابة واحدة، فقُرئت الشجرة معطوبة.
  console.error("✗ تعذّر القياس، لا حكم على الورقة: أحتاج pdftotext وpdfinfo (poppler-utils) ولم أجدهما.");
  process.exit(2);
}

// المسارات الستة. الحد الأدنى مشتق من قياس فعلي بخصم هامش (المعامل السليمة 40–60 سطراً، والفارغة 4).
const ROUTES = [
  { route: "layers", minLines: 10 },
  { route: "waves", minLines: 20, minPages: 2 },
  { route: "quake", minLines: 20 },
  { route: "volcano", minLines: 20 },
  { route: "plates", minLines: 12 },
  { route: "rock", minLines: 10 },
  { route: "time", minLines: 20 },
];

// مُرشِّح تطوير: PRINT_ONLY=plates يطبع بعض المسارات. سطر النجاح يذكر
// المطبوع من الكلّ، فلا يقرأ تشغيلٌ مُرشَّح كتشغيلٍ كامل.
// استثناءات التصادم: تصادمٌ مشروع على الورق (شارة فوق صورة، عنوان فوق علامة)
// لا يجوز أن يُسكِت الفحص. كل استثناء يحمل سببًا مكتوبًا، والفحص يرفض أن يبدأ
// باستثناء بلا سبب — إضافة سطر تكلف جملة، وهذا هو الغرض.
// الشكل: { a: نصّ أو محدّد الصندوق الأول، b: الثاني، why: لماذا يجوز }
const OVERLAP_ALLOW = [
  // (فارغة الآن: قِيس على المسارات السبعة عند 794px فلا تراكب مشروع واحد.)
];

// استثناء بلا سبب مكتوب يُرفض قبل أي قياس: القائمة التي تُوسَّع بلا كلفة تُوسَّع
// حتى لا تعني شيئًا.
{
  const bad = OVERLAP_ALLOW.filter((e) => !e.a || !e.b || !e.why || e.why.trim().split(/\s+/).length < 5);
  if (bad.length) { console.error("✗ استثناء تصادم ناقص: كل استثناء يحتاج طرفيه وجملة تشرح لماذا يجوز"); process.exit(1); }
}

// 2) القياس نفسه: 794px لأن هذا ما يُطبع. عند 1440 يستجيب `lg:` و`xl:` فيُقاس
// تخطيط لا يُطبع أبدًا — أكثر عيوب الطباعة في هذه الجلسة جاءت من هذا الغلط.
const LAYOUT_SCAN = `(() => {
  const own = (el) => [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(" ").replace(/\\s+/g, " ").trim();
  const sel = (el) => { const p = []; let e = el; while (e && e.nodeType === 1 && p.length < 3) { let s = e.tagName.toLowerCase(); const c = typeof e.className === "string" ? e.className.trim() : ""; if (c) s += "." + c.split(/\\s+/).slice(0, 2).join("."); p.unshift(s); e = e.parentElement; } return p.join(">"); };
  const vis = (el) => { const s = getComputedStyle(el); if (s.display === "none" || s.visibility === "hidden") return false; const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4; };
  const boxes = [...document.querySelectorAll("body *")].filter((el) => vis(el) && !el.classList.contains("sr-only") && !el.closest(".sr-only") && !el.closest(".no-print") && own(el)).map((el) => ({ el, t: own(el).slice(0, 44), s: sel(el), r: el.getBoundingClientRect() }));
  const hit = (a, b) => a.left < b.right - 2 && b.left < a.right - 2 && a.top < b.bottom - 2 && b.top < a.bottom - 2;
  const overlaps = [], clipped = []; const W = document.documentElement.clientWidth;
  for (let i = 0; i < boxes.length; i++) {
    const A = boxes[i];
    for (let j = i + 1; j < boxes.length; j++) {
      const B = boxes[j];
      if (A.el.contains(B.el) || B.el.contains(A.el)) continue;
      if (!hit(A.r, B.r)) continue;
      const ow = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left);
      const oh = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
      const small = Math.min(A.r.width * A.r.height, B.r.width * B.r.height);
      if (small > 0 && (ow * oh) / small > 0.25) overlaps.push({ t1: A.t, s1: A.s, t2: B.t, s2: B.s, pct: Math.round((ow * oh) / small * 100) });
    }
    if (A.r.right > W + 1 || A.r.left < -1) clipped.push({ t: A.t, s: A.s, left: Math.round(A.r.left), right: Math.round(A.r.right), W });
  }
  return JSON.stringify({ W, n: boxes.length, overlaps: overlaps.slice(0, 20), clipped: clipped.slice(0, 12) });
})()`;

// امتلاء الورقة. القاعدة ليست «الورقة قصيرة» بل «الورقة مُهدَرة»، وهما
// يفترقان في الطرفين: آخر ورقة قد تنتهي مبكّرًا وتكون مستندًا، وأول ورقة
// تنتهي عند 11% تكون صفحة عنوان لم يطلبها أحد.
//   ورقة بلا نصّ إطلاقًا: عيب دائمًا، بلا استثناء (الموجات: 0%).
//   الورقة الأولى: تحت 20% عيب.
//   أي ورقة أخرى، بما فيها الأخيرة: تحت 10% عيب (سطر وحيد = يتيم).
// الزلازل عند 15% تمرّ: ورقتان بذيل حقيقي مستندٌ لا عيب. النوع لا يُمَسّ.
const PAGE_FIRST_MIN = 0.20;
const PAGE_OTHER_MIN = 0.10;

const ONLY = (process.env.PRINT_ONLY || "").split(",").map((x) => x.trim()).filter(Boolean);
const MINE = ONLY.length ? ROUTES.filter((r) => ONLY.includes(r.route)) : ROUTES;
const { total: ROUTES_TOTAL, ran: MINE_RAN, notRun: NOT_RUN } = counts(ROUTES, MINE);
{
  // الفحص الذاتي قبل أي متصفّح: المقام في كل سطر حكم هو مجموعة التشغيل لا
  // ROUTES.length. عيب حقيقي وقع هنا (سطر إخفاق يقول «0 من 7» على مسار واحد)،
  // فالفحص يسبق القياس، وفشله عطل أداة (2) لا حكم على الورقة.
  const bad = selfCheck();
  if (bad.length) { console.error("✗ سطور الطباعة لا تصف المجموعة التي شُغّلت: " + bad.join(" · ") + " — عطل أداة، لا حكم على الورقة"); process.exit(2); }
}

const PORT = 4178;
const ORIGIN = `http://127.0.0.1:${PORT}`;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const up = async () => {
  for (let i = 0; i < 200; i++) {
    try {
      const res = await fetch(ORIGIN + "/", { signal: AbortSignal.timeout(1500) });
      if (res.ok) return true;
    } catch { /* الخادم لم يجهز بعد */ }
    await wait(500);
  }
  return false;
};

// الغرس: PRINT_PLANT=1 يُضيف إلى dist/index.html قاعدة طباعة تُخفي main، فيجب أن
// تسقط المعامل كلها ثم يُعاد الملف. غرسٌ على المخرجات نفسها، لأن ما يُطبع هو dist لا المصدر.
//
// وكان يُخفي .lab-stage وحده، فأسقط ثلاثة مسارات (quake وvolcano وplates) لأن جسمها
// المطبوع داخله، ومرّ على layers وwaves وrock وtime لأنها تطبع جسمها خارجه. أي أن
// البوّابة لم تكن قد رأت نفسها تحمرّ على أربعة من سبعة، وسطر النجاح كان يقول ذلك
// ويعتبره مقبولًا. إخفاء main يشمل الجميع: المسارات السبعة تُثبت الآن أنها ترى نصًّا
// يختفي. والقياس في التشغيل: PRINT_PLANT=1 PRINT_ONLY=a,b.
// ثلاث حالات غرس، كلٌّ يستهدف ادّعاءً مختلفًا في هذه البوّابة:
//   1        يخفي main                  → يجب أن يسقط عدّ أسطر النصّ في كل مسار مطبوع
//   uniform  يجعل اللقطة لونًا واحدًا   → يجب أن يسقط قياس التباين
//   frozen   يجمّد أول لقطة             → يجب أن يسقط فرق تغيير الحالة
const PLANT = process.env.PRINT_PLANT || "";
// في CI الغرس لا يُقلَب: البوّابة تحكم كما تحكم في أي يوم، فالأحمر هو المتوقّع
// والأخضر يعني أن الغرس لم يشتعل — ويُقال ذلك صراحةً لا بصمت.
const PLANT_CI = process.env.PRINT_PLANT_CI === "1";
const PLANT_HTML = {
  "1": "<style>@media print{main{display:none!important}}</style>",
  uniform: "<script>(function(){var o=HTMLCanvasElement.prototype.toDataURL;HTMLCanvasElement.prototype.toDataURL=function(){var c=document.createElement('canvas');c.width=this.width||8;c.height=this.height||8;var g=c.getContext('2d');g.fillStyle='#0a0a0a';g.fillRect(0,0,c.width,c.height);return o.call(c);};})();</script>",
  // غرس التصادم: صندوق نصّ يُحقن فوق أوّل صندوق نصّ في الورقة، في أي مسار. كان
  // CSS على `.lab-stage > .print-flow`، وهو موجود في ثلاثة مسارات فقط، فلم تُشهَد
  // البوّابة تحمرّ على تصادم في الأربعة الباقية. الحقن هنا لا يعرف أيّ مختبر:
  // يأخذ أوّل عنصر له نصّ ويضع فوقه صندوقًا آخر، فيتساوى الموضعان في كل مسار.
  overlap: `<script>(function(){
    function plant(){
      if (document.querySelector('[data-print-plant]')) return;
      var cands = [].slice.call(document.querySelectorAll('main *')).filter(function(el){
        var r = el.getBoundingClientRect();
        return r.width > 40 && r.height > 8 && el.children.length === 0 && (el.textContent || '').trim().length > 3;
      });
      if (!cands.length) return;
      var r = cands[0].getBoundingClientRect();
      var d = document.createElement('div');
      d.setAttribute('data-print-plant', 'overlap');
      d.textContent = 'غرس التصادم على الورق';
      d.style.cssText = 'position:absolute;left:' + Math.round(r.left + 6) + 'px;top:' + Math.round(r.top + window.scrollY + 2) + 'px;width:210px;font-size:14px;line-height:18px;color:#000;background:#fff;z-index:9';
      document.body.appendChild(d);
    }
    if (document.readyState !== 'loading') plant();
    document.addEventListener('DOMContentLoaded', plant);
    window.addEventListener('beforeprint', plant);
    setTimeout(plant, 900); setTimeout(plant, 1800);
  })();</script>`,
  frozen: "<script>(function(){var o=HTMLCanvasElement.prototype.toDataURL,first=null;HTMLCanvasElement.prototype.toDataURL=function(){if(!first)first=o.call(this);return first;};})();</script>",
};
const INDEX = join(DIST, "index.html");
// أثر الغرس في dist: الغرس يُكتب في dist/index.html ويُعاد عند الخروج، لكن قتلًا
// بـSIGKILL (سقف زمني، إيقاف قسرًا) لا يُشغّل معالج الخروج، فيبقى dist محقونًا.
// حدث فعلًا في 2026-12-15: تشغيل غرس قُتل عند سقف الأداة، فطبع التشغيل التالي
// layers وrock بصفر سطر وقرأهما عيبًا في الورقة. فالعلامة تُقرأ قبل أي قياس:
// dist محقون بغرس سابق ليس صفحة، ولا يُحكم عليه. رمز 2: لم يُقَس شيء.
const PLANT_MARK = "<!-- PRINT_PLANT:";
const originalHtml = PLANT ? readFileSync(INDEX, "utf8") : null;
if (!PLANT) {
  const now = readFileSync(INDEX, "utf8");
  if (now.includes(PLANT_MARK)) {
    console.error("✗ تعذّر القياس: dist/index.html يحمل أثر غرس سابق (تشغيل قُتل قبل أن يُعيد الملف). أعد البناء (npm run build) ثم أعد التشغيل — لا حكم على ورقة محقونة.");
    process.exit(2);
  }
}
if (PLANT) {
  if (!PLANT_HTML[PLANT]) { console.error(`✗ غرس مجهول: ${PLANT}`); process.exit(1); }
  writeFileSync(INDEX, originalHtml.replace("</head>", `${PLANT_MARK}${PLANT} -->` + PLANT_HTML[PLANT] + "</head>"));
}
const restore = () => { if (PLANT) { try { writeFileSync(INDEX, originalHtml); } catch { /* */ } } };
process.on("exit", restore);

const preview = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });

try {
  if (!(await up())) { console.error("✗ لم يقم خادم المعاينة على " + ORIGIN); process.exit(1); }
  // رايات الطباعة في مكان واحد: المحاولة الثانية كانت نسخة حرفية من الأولى،
  // فأي إصلاح يُكتب في واحدة ويُنسى في الأخرى.
  // --disable-dev-shm-usage: على GitHub Actions مساحة /dev/shm صغيرة، وكروم
  // يتوقّف بلا رسالة عند امتلائها. أول تشغيل بلغ هذه البوّابة في CI (1f4614a)
  // انقضى فيه السقف الزمني مرّتين على quake وvolcano، و5 مسارات من 7 طُبعت
  // في الجلسة نفسها — أي أن الجهاز توقّف، لا أن الصفحة ثقيلة.
  // السقف 240 ث بدل 90: حدّ تعليق لا حدّ سرعة، والبوّابة تحكم على الـPDF لا على
  // زمن الطباعة. الطباعة المحلية 14–27 ث، فـ240 ث لا يمرّر صفحة تفشل، إنما يمنح
  // آلة CI البطيئة وقتًا بدل أن يُترجم بطؤها إلى «الصفحة لا تُطبع».
  // ولماذا رُفع من 180: تشغيلان متتاليان طبعا quake في 93 ث و280 ث (الثاني
  // بمحاولتين، أي أن محاولة واحدة بلغت السقف ثم نجحت الثانية) — فسقف 180 ث كان
  // على حدّ ما يُقاس فعلًا، وأي آلة أبطأ تُترجمه إلى «تعذّر القياس» وهي سليمة.
  const PRINT_FLAGS = ["--headless=new", "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
    "--no-pdf-header-footer", "--window-size=1440,1000", "--virtual-time-budget=9000", "--disable-dev-shm-usage"];
  // غرس «تعذّر القياس»: سقف 1 ملّي ثانية يجعل المحاولتين تنقضيان حتمًا، فيُقرأ
  // الرمز 2 ورسالته بدل أن يُدّعى. PRINT_UNMEASURED_PLANT=1
  // 300 ث: أبطأ طباعة نجحت في قياس هي volcano 164 ث (تشغيل 48559694541)، فالسقف
// 1.8× لها. و3× (وهو هامش بوّابة التباين) تعني 492 ث للمحاولة، ومع محاولتين
  // تتجاوز السقف العام وحده؛ فالسقف العام هو الحارس الحقيقي، وهذا كاشف تعليق:
  // الفرق بين «تعليق» و«بطء» يُقاس بالمجموع لا بمحاولة واحدة.
  const PRINT_TIMEOUT_MS = process.env.PRINT_UNMEASURED_PLANT === "1" ? 1 : 300000;
  // وسقف للبوّابة كلها: سبعة مسارات بمحاولتين لكل مسار تعني أن أسوأ حالة بلا
  // سقف عام هي 56 دقيقة. السقف العام لا يحكم على ورقة: إذا انقضى فالقياس توقّف،
  // والرمز 2 يقول ذلك ويسمّي المنقضي.
  // السقف العام مشتقّ من مجموع مقيس لا من رقم مستدير: مجموع المسارات السبعة
  // قِيس 302 ث (48559694541) و397 ث (48565030579) و260 ث (48577176496) و525 ث
  // (48582959407) — والمجموع ينمو مع ما يطبع. 900 كان 1.7× آخر مجموع، فتحرّك
  // مع القياس كما وُعد: 1050 ث = 2× أحدث مجموع مقيس (525)، وهامشه 525 ث.
  // والحدّ الأعلى يبقى سقف المهمّة (59 دقيقة) لا هذا.
  // وأسوأ حالة بلا سقف عام (سبعة مسارات بمحاولتين 300 ث) 70 دقيقة.
  const PRINT_TOTAL_BUDGET_S = Number(process.env.PRINT_TOTAL_BUDGET_S || 1050);
  const gateT0 = Date.now();
  const rows = [];
  const tailNotes = [];
  const plantHits = [];
  let failed = 0, textFailed = 0;
  // ما لم يُقس أصلًا: كروم انقضى سقفه مرّتين. لا يُعدّ فشلًا في الورقة ولا نجاحًا لها.
  const unmeasured = [];
  for (const r of MINE) {
    const elapsedS = Math.round((Date.now() - gateT0) / 1000);
    if (elapsedS > PRINT_TOTAL_BUDGET_S) {
      console.error(`✗ تعذّر القياس، لا حكم على الورقة: البوّابة أخذت ${elapsedS} ث وتوقّفت عند سقفها ${PRINT_TOTAL_BUDGET_S} ث قبل ${r.route}. أعد التشغيل؛ لا تصلح ورقةً لم تُقرأ.`);
      process.exit(2);
    }
    const pdf = join(tmpdir(), `print-${r.route}.pdf`);
    const t0 = Date.now();
    try {
      execFileSync(chrome, [...PRINT_FLAGS, `--print-to-pdf=${pdf}`, `${ORIGIN}/#/${r.route}`], { stdio: "ignore", timeout: PRINT_TIMEOUT_MS });
    } catch (e) {
      // محاولة ثانية قبل الحكم: السقف الزمني أعلى من أي طباعة قِيست (14–27 ث
      // محليًا)، فإن انقضى فالشكّ في الجهاز لا في الصفحة.
      try {
        execFileSync(chrome, [...PRINT_FLAGS, `--print-to-pdf=${pdf}`, `${ORIGIN}/#/${r.route}`], { stdio: "ignore", timeout: PRINT_TIMEOUT_MS });
      } catch (e2) {
        // لا failed++ هنا: الورقة لم تُقرأ، فلا حكم عليها. تُسمّى وتُترك للرمز 2.
        console.error(`⚠ ${r.route}: تعذّر القياس — كروم لم يُكمل الطباعة في محاولتين (${e2.message}). هذا ليس حكمًا على الورقة.`);
        unmeasured.push(`${r.route} (${e2.message})`);
        continue;
      }
    }
    console.log(`  ${r.route}: ${Date.now() - t0}ms`);
    const text = execFileSync("pdftotext", [pdf, "-"], { encoding: "utf8" });
    const lines = text.split("\n").filter((l) => l.replace(/[\u200e\u200f\u202a-\u202e]/g, "").trim().length > 0).length;
    const pages = Number((execFileSync("pdfinfo", [pdf], { encoding: "utf8" }).match(/^Pages:\s+(\d+)/m) || [, 0])[1]);
    // تقسيم الصفحات: أين ينتهي النصّ في كل ورقة. ورقة ينتهي نصّها في الثلث
    // الأعلى عيبُ تقسيم — ذيلٌ دُفع إلى ورقة جديدة، أو ورقةٌ فارغة، أو عنوانٌ
    // وحده. عدّ الأسطر لا يرى ذلك، ولا يرى كلفته: ورقٌ يُطبع ولا يُقرأ.
    const fills = [];
    {
      const bbox = execFileSync("pdftotext", ["-bbox", pdf, "-"], { encoding: "utf8" });
      for (const [, h, body] of bbox.matchAll(/<page width="[\d.]+" height="([\d.]+)">([\s\S]*?)<\/page>/g)) {
        const ys = [...body.matchAll(/yMax="([\d.]+)"/g)].map((m) => Number(m[1]));
        fills.push(ys.length ? Math.max(...ys) / Number(h) : 0);
      }
    }
    const bad = [];
    if (lines < r.minLines) bad.push(`نص ${lines} سطراً < ${r.minLines}`);
    if (r.minPages && pages < r.minPages) bad.push(`${pages} صفحة < ${r.minPages}`);
    for (const [p, f] of fills.map((f, i) => [i + 1, f])) {
      if (f <= 0.001) bad.push(`الصفحة ${p} بلا نصّ — ورقة كاملة لا تحمل كلمة`);
      else if (p === 1 && f < PAGE_FIRST_MIN) bad.push(`الصفحة الأولى تنتهي عند ${(f * 100).toFixed(0)}% (< ${Math.round(PAGE_FIRST_MIN * 100)}%) — صفحة عنوان لم يطلبها أحد`);
      else if (p > 1 && f < PAGE_OTHER_MIN) bad.push(`الصفحة ${p} تنتهي عند ${(f * 100).toFixed(0)}% (< ${Math.round(PAGE_OTHER_MIN * 100)}%) — سطر وحيد على ورقة`);
    }
    tailNotes.push(`${r.route}: ` + fills.map((f, i) => `ص${i + 1} ${(f * 100).toFixed(0)}%`).join(" · "));
    rows.push(`${r.route.padEnd(8)} ${String(lines).padStart(4)} سطراً  ${String(pages).padStart(2)} صفحة  ${bad.length ? "✗ " + bad.join("، ") : "✓"}`);
    if (PLANT && bad.some((b) => b.startsWith("نص"))) plantHits.push(r.route);
    if (bad.length) { failed++; textFailed++; }
    await wait(1200); // فاصل بين نسخ Chrome: التشغيل المتلاحق كان يعلّق أحياناً
  }
  console.log(rows.join("\n"));
  if (tailNotes.length) console.log(`· تقسيم الصفحات: ${tailNotes.join(" · ")}`);

  // ── لقطة الصفائح على الورق ────────────────────────────────────────────
  // وجود <img> أو سلسلة base64 لا يثبت صورة: Chrome في CI قد يرسم برمجيًا
  // فيخرج مربّع بلون واحد. فتُستخرج الصورة من PDF الطباعة نفسه، تُفكّ إلى
  // بكسلات، ويُقاس تباينها. ثم تُطبع ثانيةً بعد إطفاء «الأسماء»، ويُشترط أن
  // تختلف الصورة — لقطة من حالة غير الحالة المعروضة عيبٌ لا تجميل.
  const CAP = { minSd: 8, minBuckets: 6, minW: 600, minH: 300, minDiff: 0.5 };
  const capFails = [];
  const capUnmeasured = [];
  const capNotes = [];
  const decodePng = (buf) => {
    let p = 8, w = 0, h = 0, bd = 0, ct = 0, il = 0; const idat = [];
    while (p < buf.length) {
      const len = buf.readUInt32BE(p); const type = buf.toString("ascii", p + 4, p + 8);
      const data = buf.subarray(p + 8, p + 8 + len);
      if (type === "IHDR") { w = data.readUInt32BE(0); h = data.readUInt32BE(4); bd = data[8]; ct = data[9]; il = data[12]; }
      else if (type === "IDAT") idat.push(data);
      else if (type === "IEND") break;
      p += 12 + len;
    }
    const raw = inflateSync(Buffer.concat(idat));
    const ch = ct === 2 ? 3 : ct === 0 ? 1 : ct === 6 ? 4 : 0;
    if (!ch || bd !== 8 || il !== 0) throw new Error(`صيغة PNG غير مدعومة: ct=${ct} bd=${bd} il=${il}`);
    const stride = w * ch; const out = Buffer.alloc(h * stride); let o = 0;
    for (let y = 0; y < h; y++) {
      const f = raw[o++]; const line = raw.subarray(o, o + stride); o += stride;
      const cur = out.subarray(y * stride, (y + 1) * stride);
      const prev = y ? out.subarray((y - 1) * stride, y * stride) : null;
      for (let x = 0; x < stride; x++) {
        const a = x >= ch ? cur[x - ch] : 0; const b = prev ? prev[x] : 0;
        const c = (prev && x >= ch) ? prev[x - ch] : 0; let v = line[x];
        if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
        else if (f === 4) {
          const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c);
          v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        }
        cur[x] = v & 255;
      }
    }
    return { w, h, ch, px: out };
  };
  const luminance = (img) => {
    const { w, h, ch, px } = img; const lum = new Float64Array(w * h); let sum = 0;
    for (let i = 0, j = 0; i < w * h; i++, j += ch) {
      const l = ch === 1 ? px[j] : 0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2];
      lum[i] = l; sum += l;
    }
    const mean = sum / (w * h); let v = 0;
    for (let i = 0; i < lum.length; i++) { const d = lum[i] - mean; v += d * d; }
    const buckets = new Set(); for (let i = 0; i < lum.length; i++) buckets.add(Math.round(lum[i] / 8));
    return { w, h, mean, sd: Math.sqrt(v / lum.length), buckets: buckets.size, lum };
  };
  const firstImage = (pdf) => {
    const d = mkdtempSync(join(tmpdir(), "print-img-"));
    execFileSync("pdfimages", ["-png", "-f", "1", "-l", "1", pdf, join(d, "im")], { stdio: "ignore" });
    const f = readdirSync(d).filter((n) => n.endsWith(".png"));
    return f.length ? decodePng(readFileSync(join(d, f[0]))) : null;
  };
  const layout = {};
  const captureShots = async () => {
    const cport = 9700 + Math.floor(Math.random() * 200);
    // غرس «المتصفّح لم يفتح»: الطريق الذي لا يُستدعى عند الطلب. PRINT_NO_BROWSER=1
    // يشغّل مسارًا غير موجود، فلا تظهر صفحة، فيُرمى الخطأ نفسه الذي يقع حين
    // يفشل كروم فعلًا. يُثبت أن ما يقال عن هذا المسار مقيس لا مكتوب:
    // عدّاد «تعذّر فحص» يتحرّك، ورمز الخروج 2 لا 1، والملخّص يطبع الثلاثة.
    if (process.env.PRINT_NO_BROWSER === "1") throw new Error("لم يفتح المتصفح");
    const cproc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${cport}`,
      `--user-data-dir=/tmp/cdp-printcap-${process.pid}`, "about:blank"], { stdio: "ignore" });
    try {
      let page = null;
      for (let i = 0; i < 240 && !page; i++) {
        try { page = (await (await fetch(`http://127.0.0.1:${cport}/json/list`)).json()).find((t) => t.type === "page"); } catch { /* يبدأ */ }
        if (!page) await wait(250);
      }
      if (!page) throw new Error("لم يفتح المتصفح");
      const ws = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((r) => { ws.onopen = r; });
      let n = 0; const pend = new Map();
      ws.onmessage = (m) => { const o = JSON.parse(m.data); if (o.id && pend.has(o.id)) { pend.get(o.id)(o); pend.delete(o.id); } };
      const send = (method, params = {}) => new Promise((r) => { const i = ++n; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
      await send("Page.enable"); await send("Runtime.enable");
      await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
      await send("Page.navigate", { url: `${ORIGIN}/#/plates` }); await wait(3000);
      const shot = async (file) => {
        const r = await send("Page.printToPDF", { printBackground: true, preferCSSPageSize: true, displayHeaderFooter: false });
        if (!r.result?.data) throw new Error("لم يُرجع المتصفح PDF");
        writeFileSync(file, Buffer.from(r.result.data, "base64"));
      };
      // مسح التخطيط أولًا: وسائط الطباعة عند عرض الورقة (794px).
      await send("Emulation.setEmulatedMedia", { media: "print" });
      await send("Emulation.setDeviceMetricsOverride", { width: 794, height: 1123, deviceScaleFactor: 1, mobile: false });
      for (const r of MINE) {
        await send("Page.navigate", { url: `${ORIGIN}/#/${r.route}` }); await wait(2600);
        const d = JSON.parse(await (async () => (await send("Runtime.evaluate", { expression: LAYOUT_SCAN, returnByValue: true })).result?.result?.value)());
        layout[r.route] = d;
      }
      await send("Emulation.setEmulatedMedia", { media: "" });
      await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
      await send("Page.navigate", { url: `${ORIGIN}/#/plates` }); await wait(3000);
      await shot(join(tmpdir(), "print-capture-a.pdf"));
      const clicked = (await send("Runtime.evaluate", {
        expression: `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.includes('الأسماء')); if (!b) return false; b.click(); return true; })()`,
        returnByValue: true,
      })).result?.result?.value;
      if (!clicked) throw new Error("لم أجد زرّ «الأسماء» لأغيّر الحالة");
      await wait(900);
      await shot(join(tmpdir(), "print-capture-b.pdf"));
      ws.close();
    } finally { try { cproc.kill("SIGTERM"); } catch { /* انتهى */ } }
  };
  try {
    await captureShots();
    // لا صورة في الورقة إخفاقٌ له رسالته، لا استثناء يُسقِط الفحص كلّه:
    // الغرس الأول (إخفاء .lab-stage) أنتج هذا بالضبط.
    const rawA = firstImage(join(tmpdir(), "print-capture-a.pdf"));
    const rawB = firstImage(join(tmpdir(), "print-capture-b.pdf"));
    if (!rawA || !rawB) throw new Error("ورقة الصفائح بلا صورة: الطباعة لم تحمل لقطة القماش");
    const A = luminance(rawA);
    const B = luminance(rawB);
    if (A.w < CAP.minW || A.h < CAP.minH) capFails.push(`لقطة الصفائح ${A.w}×${A.h} والأرضية ${CAP.minW}×${CAP.minH}`);
    if (!(A.sd >= CAP.minSd)) capFails.push(`لقطة الصفائح باهتة: انحراف ${A.sd.toFixed(1)} والأرضية ${CAP.minSd} — صورة بلون واحد لا تُعدّ صورة`);
    if (!(A.buckets >= CAP.minBuckets)) capFails.push(`لقطة الصفائح ${A.buckets} مستوى سطوع والأرضية ${CAP.minBuckets}`);
    let diff = 0;
    for (let i = 0; i < A.lum.length; i++) diff += Math.abs(A.lum[i] - B.lum[i]);
    diff /= A.lum.length;
    if (!(diff >= CAP.minDiff)) capFails.push(`إطفاء «الأسماء» غيّر الصورة بمقدار ${diff.toFixed(2)} فقط والأرضية ${CAP.minDiff} — اللقطة لا تتبع الحالة المعروضة`);
    capNotes.push(`اللقطة ${A.w}×${A.h} انحراف ${A.sd.toFixed(1)} · ${A.buckets} مستوى · فرق تغيير الحالة ${diff.toFixed(2)}`);
  } catch (e) {
    // لم يُفحص ليس إخفاقًا: متصفّح لم يفتح لا يقول شيئًا عن الورقة. يُعدّ في
    // عدّاده ويُطبع في سطره، بدل أن يُقرأ «1 إخفاق لقطة» وهو لم ينظر.
    capUnmeasured.push(`تعذّر فحص لقطة الصفائح: ${e.message}`);
  }

  // التصادم والتجاوز على الورق. الرسالة تُسمّي الصندوقين لا تعدّهما: «تراكب في
  // 3 مسارات» لا يقول أيّ نصّ على أيّ نصّ، ومن يصلحه يبدأ من الصفر.
  const allowed = (o) => OVERLAP_ALLOW.some((e) => (e.a && (o.t1.includes(e.a) || o.s1.includes(e.a)) && e.b && (o.t2.includes(e.b) || o.s2.includes(e.b))) || (e.a && (o.t2.includes(e.a) || o.s2.includes(e.a)) && e.b && (o.t1.includes(e.b) || o.s1.includes(e.b))));
  let layoutBoxes = 0;
  for (const [route, d] of Object.entries(layout)) {
    layoutBoxes += d.n;
    for (const o of d.overlaps) {
      if (allowed(o)) continue;
      capFails.push(`${route}: «${o.t1}» (${o.s1}) يتراكب مع «${o.t2}» (${o.s2}) — ${o.pct}% من الأصغر`);
    }
    for (const c of d.clipped) capFails.push(`${route}: «${c.t}» (${c.s}) يخرج عن عرض الورقة ${c.left}..${c.right} من ${c.W}`);
  }
  for (const f of capUnmeasured) console.error("⤬ " + f);
  for (const f of capFails) console.error("✗ " + f);
  if (capFails.length) failed++;

  if (PLANT) {
    // يُحكم على الغرس بما يزعم إسقاطه، لا على أيّ حمرة: غرسٌ يسقط لسبب آخر
    // لا يثبت أن البوّابة ترى العيب الذي غُرس.
    const capBland = capFails.some((f) => f.includes("باهتة") || f.includes("مستوى سطوع"));
    const capFrozen = capFails.some((f) => f.includes("لا تتبع الحالة"));
    const named = capFails.filter((f) => f.includes("يتراكب مع «"));
    // الغرس 1 يزعم أنه يُسقط كل مسار مطبوع، فيُشترط ذلك لا «مسارًا واحدًا». وكان
    // الشرط plantHits.length > 0، فمرّ الغرس على أربعة مسارات لم يحمرّ فيها شيء.
    // التصادم أيضًا يُشترط في كل مسار مطبوع: الغرس الذي يعمل في مسار واحد لا
    // يُثبت أن البوّابة ترى تصادمًا في البقية.
    const namedRoutes = [...new Set(named.map((f) => f.split(":")[0].trim()))];
    const missed = PLANT === "1" ? MINE.map((r) => r.route).filter((r) => !plantHits.includes(r))
      : PLANT === "overlap" ? MINE.map((r) => r.route).filter((r) => !namedRoutes.includes(r)) : [];
    const proven = PLANT === "1" ? plantHits.length > 0 && missed.length === 0 : PLANT === "uniform" ? capBland : PLANT === "overlap" ? named.length > 0 && missed.length === 0 : capFrozen;
    // في CI والقياس المحلي الدليل واحد. حمرة لسبب آخر لا تثبت أن الغرس شوهد.
    const incomplete = (PLANT === "1" || PLANT === "overlap" ? unmeasured.length > 0 : false)
      || (PLANT !== "1" && capUnmeasured.length > 0);
    const verdict = printPlantVerdict({ ci: PLANT_CI, proven, incomplete, otherFailure: failed > 0 });
    if (!proven) console.error(`✗ لم يثبت الغرس «${PLANT}»${missed.length ? `؛ مسارات بلا دليل: ${missed.join("، ")}` : ""}`);
    else if (PLANT === "1") console.log(`✓ الغرس كُشف: ${plantHits.length} من ${MINE.length} سقطت بنصّ قصير بعد إخفاء main (${plantHits.join("، ")})`);
    else if (PLANT === "uniform") console.log("✓ الغرس كُشف: لقطة بلون واحد أسقطت قياس التباين — وجود <img> أو سلسلة base64 لا يكفي، والباقي مرّ");
    else if (PLANT === "overlap") console.log(`✓ الغرس كُشف: ${named.length} تصادمًا سُمّي فيه الصندوقان في ${namedRoutes.length} من ${MINE.length} مسارًا (${namedRoutes.join("، ")}) — مثال: ${named[0]}`);
    else console.log("✓ الغرس كُشف: تجميد أول لقطة أسقط فرق تغيير الحالة — اللقطة لا تتبع الحالة المعروضة، والباقي مرّ");
    console.log(`PRINT-PLANT: ${PLANT} ${verdict.evidence} (exit ${verdict.code})`);
    restore();
    process.exit(verdict.code);
  }
  if (failed || unmeasured.length || capUnmeasured.length) {
    const measured = MINE.length - unmeasured.length;
    if (failed) {
      console.error(failLine({ textFailed, capFails: capFails.length, capUnmeasured: capUnmeasured.length, unmeasured, mine: MINE, notRun: NOT_RUN }));
    } else {
      console.error(unmeasuredLine({ unmeasured, measured, capUnmeasured: capUnmeasured.length, mine: MINE, notRun: NOT_RUN }) + ".");
      console.error("  هذا رمز الخروج 2: كروم لم يُكمل الطباعة، فلم تُقرأ الورقة. أعد التشغيل؛ لا تصلح ورقةً لم تُقرأ.");
    }
    process.exitCode = failed ? 1 : 2;
  }
  const totalS = Math.round((Date.now() - gateT0) / 1000);
  console.log(`⏱ الطباعة: ${totalS} ث للمسارات ${MINE.length} · السقف ${PRINT_TOTAL_BUDGET_S} ث · الهامش ${PRINT_TOTAL_BUDGET_S - totalS} ث${unmeasured.length ? ` · ${unmeasured.length} بلا قياس` : ""}`);
  if (!failed && !unmeasured.length && !capUnmeasured.length) console.log(`${successHead({ mine: MINE, total: ROUTES_TOTAL, notRun: NOT_RUN })} · ${capNotes.join("")} · التخطيط: ${Object.keys(layout).length} مسارًا عند 794px، ${layoutBoxes} صندوق نصّ، لا تراكب ولا تجاوز (استثناءات مسمّاة: ${OVERLAP_ALLOW.length}) · غرس التصادم يحقن صندوق نصّ فوق أوّل صندوق في الورقة، ويشترط الفحص أن يُسمّى تصادم في كل مسار مطبوع · لقطة الصفائح وحدها مقيسة بكسلًا؛ المعامل الستة الأخرى تُقاس بالنصّ لا بالصورة · وغرس الطباعة يُخفي main فيُسقط كل مسار مطبوع، ويشترط الفحص أن تسقط السبعة لا واحدًا`);
} finally {
  preview.kill("SIGTERM");
}
