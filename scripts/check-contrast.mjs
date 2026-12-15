// حدّ التباين من البكسل المرسوم لا من اللون المعلن.
//
// السبب: لون معلن على خلفية معلنة يعطي رقمًا حسابيًا، لا رقمًا يقرأه إنسان.
// لوحة شبه شفافة فوق مشهد ثلاثي الأبعاد تُركَّب من طبقات، وخلفية الصفحة نفسها
// متدرّجة؛ فالتباين الحقيقي هو ما يُرسم. هنا يُقصّ صندوق كل نصّ من الإطار
// المرسوم، وتُؤخذ الخلفية من اللون الأكثر تكرارًا داخل الصندوق، والحبر من الطرف
// البعيد عن الخلفية — ثم تُحسب النسبة على البكسل نفسه.
//
// شرطان لازمان ليكون القياس صادقًا، وكلاهما أُغفل أول مرة:
//  1. النصّ المقصوص داخل حاوية تمرير لا يُرسم، فقياسه يقيس فراغًا. تُستبعد كل
//     عقدة لا يقع صندوقها كاملًا داخل صندوق كل حاوية تمرير تحتويها.
//  2. الإطار والصناديق يجب أن يكونا من الحالة نفسها: تُقرأ الصناديق قبل اللقطة
//     وبعدها، ويُرفض الإطار إن تغيّر شيء.
//
// الاستخدام: node scripts/check-contrast.mjs [route ...]
// للتحقق من أن البوابة تستطيع الإخفاق: CONTRAST_NEGATIVE=1 node scripts/check-contrast.mjs
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync, readdirSync, readFileSync, statSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";

// ساعة البوّابة كلها: من أوّل سطر إلى آخر سطر، لأنّ هذا هو الزمن الذي يقف عليه
// خطّ الأنابيب. قياس المسارات وحده كان سيخفي إقلاع vite وكروم، وهو ما ينقضي
// أوّلًا على صندوق أبطأ.
const GATE_T0 = Date.now();
const PORT_WEB = 5700 + Math.floor(Math.random() * 150);
const BASE = `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9500 + Math.floor(Math.random() * 200);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const FLOOR = 4.5;        // نصّ عادي
const FLOOR_LARGE = 3.0;  // نصّ كبير: 24px، أو 18.66px وأسود
const MIN_RUNS = 5;       // مسار ينتج أقل من هذا لم يُقس، فلا يُعدّ ناجحًا
// حجم النصّ: حدّ أدنى مطلق، لا خطّ أساس. نصّ أصغر من 11px لا يُقرأ على شاشة
// الهاتف، و«عدد مسموح» من النصوص الصغيرة كان سيسمح بإضافة نصّ صغير جديد ما دام
// العدد لم يزد — وهو بالضبط التغيير الذي وُجد الفحص ليوقفه. قيس كل مسار عند
// العرضين في 2026-12-06: أصغر نصّ مرئي 11px في كلّها، فصفر نصّ تحت الحدّ.
const MIN_FS = 11;
// سقف زمن الشريط، وهامشه المسمّى.
// الشريط الذي يقيس ما دون سقفه لا يُقاس عليه: على صندوق أبطأ بقليل ينقضي، فيُقرأ
// الانقضاء عيبًا في الصفحة. فالسقف هنا معلن لكلّ مسار (24 ث)، والنجاح ليس «تحته»
// بل «تحته بهامش يُسمّى»: ربع السقف. شريط العشرة مسارات سقفه 240 ث، ويُرفض
// توثيقه من 180 ث صعودًا — فيُقسَّم بقياس ثم تقسيم، لا بسقف تشغيل يُكتشف على
// صندوق أبطأ. الاشتقاق من قياس لا من تقدير: run 48490876290 شغّل الشريط الأول
// بستّة مسارات في 54 ث (07:02:02 ← 07:02:56)، أي نحو 9 ث للمسار، وأبطأ مسار
// مقيس فيه 9.1 ث (volcano على 1440x900).
const SHARD_BUDGET_PER_ROUTE_S = 24;
// إقلاعٌ ثابت يُحسب مرّةً لا لكلّ مسار: vite وكروم يقلعان مرّة في التشغيل، فزمنهما
// لا يُضرب في عدد المسارات ولا يُحمَّل على مسار واحد. قِيس 3 ث لمسار واحد (8 ث
// منها 5.1 للمسار) و4.4 ث لـquake (26 ث منها 21.6)، فالسقف 15 ث يُغطّي الإقلاع
// بمتنفّس ولا يُخفّف حكم الشريط: في شريط العشرة يضيف 6٪ إلى السقف.
const SHARD_STARTUP_ALLOWANCE_S = 15;
const SHARD_HEADROOM = 0.25;
// نباتٌ يخفض السقف إلى ثانية للمسار، فيُشغّل مسار الرفض الزمنيّ ويُقرأ نصّه.
// يُخفض ولا يُرفع: أيُّ استعمال له يجعل البوّابة أضيق، لا أوسع.
const TIME_PLANT = process.env.CONTRAST_TIME_PLANT === "1";
// للإثبات وحده: يعيد covered() إلى الاختبار باللمس وحده — النموذج الخاطئ الذي
// اتّهم تسميات دورة الصخور. يُستعمل لإثبات أنّ فحص الحبر يرفض النموذج.
const COVER_OLD = process.env.CONTRAST_COVER_OLD === "1";
const distPrint = () => {
  const files = [];
  const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) { const p = `${dir}/${e.name}`; if (e.isDirectory()) walk(p); else files.push(p); } };
  try { walk("dist"); } catch { return null; }
  const h = createHash("sha256");
  for (const f of files.sort()) { h.update(f.replace(/^dist\//, "")); h.update(readFileSync(f)); }
  return h.digest("hex").slice(0, 16);
};
const BUILD_PRINT = distPrint();
// بصمة المصدر: أي تعديل على ملفّات البناء يغيّرها. بصمة الـdist وحدها لا تكفي،
// لأنّ بناءً قديمًا لشجرة قديمة قد يُسجَّل ويبقى مطابقًا حتى يتغيّر البناء نفسه.
const INPUT_ROOTS = ["src", "public"];
// package.json ليس مدخل بناء: هو توصيل أوامر. إدخاله هنا جعل الحارس يرفض مرّتين
// في ليلة واحدة لتغيير أسطر npm لا تصل إلى حزمة (والخطّ لم يتحرّك في المرّتين:
// 257af9303253a17c قبل وبعد). ما يغيّر الحزمة فعلًا يظهر في بصمة الـdist، وهي
// الفحص الذي لا يُخطئ. المدخلات هنا هي ما يُبنى منه الملفّ: المصدر والصفحة والإعدادات.
const INPUT_FILES = ["index.html", "vite.config.ts", "vite.config.js",
  "tailwind.config.js", "tailwind.config.ts", "postcss.config.js"];
const inputsPrint = () => {
  const files = [];
  const walk = (dir) => { let ents; try { ents = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of ents) { const p = `${dir}/${e.name}`; if (e.isDirectory()) walk(p); else files.push(p); } };
  for (const r of INPUT_ROOTS) walk(r);
  for (const f of INPUT_FILES) { try { readFileSync(f); files.push(f); } catch {} }
  const h = createHash("sha256");
  for (const f of files.sort()) { h.update(f); h.update(readFileSync(f)); }
  return h.digest("hex").slice(0, 16);
};
const INPUTS_PRINT = inputsPrint();
const BUILD_TIME = (() => { try { return statSync("dist/index.html").mtime.toISOString(); } catch { return "no-dist"; } })();
console.log(`BUILD-PRINT ${BUILD_PRINT || "no-dist"} INPUTS ${INPUTS_PRINT} BUILT ${BUILD_TIME}`);
// أُعيد القياس على 2026-12-07 عند bb37d3e (والـdist لا يتغيّر بعده: 726748d سكربتات فقط)،
// على جهازين مستقلّين: 23 مسارًا نظيفة على 360x780 و1440x900، وأصغر تباين 4.69 فوق الأرضية 4.5.
// هذا إعادة قياس لا تخفيف: الأرضيات وطرائق القياس لم تُمَسّ، والخطّ تغيّر لأنّ البناء تغيّر.
// أُعيد القياس على 2026-12-08 عند إعلان نمط الحبّة (print aac610fd798c139e):
// 15 مسارًا على 360x780 و4+4 على 1440x900، كلها نظيفة، والأرضية 4.5 لم تُمَسّ.
// إعادة قياس لا تخفيف: الخطّ يتغيّر مع البناء، والأرقام أُعيد قياسها بعده.
//
// 2026-12-08، سبب إعادة القياس هذه المرّة: الخطّ المسجَّل aac610fd798c139e جاء من
// بناءٍ عمره 00:03:57 بينما الرأس أُودِع في 00:08:59، فالبناء الذي قيس عليه كان
// أقدم من الشجرة بـ82 بايت من CSS (أداة Tailwind واحدة، .antialiased) وبقطع JS
// مختلفة. البوابة رفضت أن تقيس (CI run 275) وهذا صوابها. أُعيد البناء من الرأس،
// وطابق ناتجه حرفيًا أثر CI (50 ملفًا، 50 تطابقًا)، والخطّ الجديد 7c22664df7f36e1c.
// الأرقام أدناه أُعيد قياسها على هذا البناء. الأرضيات وطرائق القياس لم تُمَسّ.
// القاعدة التي أنتجت هذا: الخطّ يُسجَّل من بناءٍ بعد آخر تعديل على المصدر، في الإيداع نفسه.
// 2026-12-08 (ب): أُعيد القياس بعد قراءة بطاقة الجولة (نصّها 13.5px، عدّادها 11px،
// وصفّ أزرارها يلتفّ عند 360 بدل أن يفيض). الأرضيات وطرائق القياس لم تُمَسّ؛
// الخطّ تغيّر لأنّ المصدر تغيّر، وهو ما يُسجَّل في الإيداع نفسه.
// 2026-12-08 (ج): أُعيد القياس بعد أن صار للمستشار مدخل على سطح المكتب (زرّ
// معنون في شريط علوي جديد يحجز 52 بكسل من أعلى main)، وصارت لوحته تُقاس عند
// العرضين. الأرضيات وطرائق القياس لم تُمَسّ؛ الخطّ تغيّر لأنّ المصدر تغيّر.
// 2026-12-08 (د): أُعيد القياس بعد تغيير محتوى (اسم بطاقة بوج وسطر سرعة بيليه في
// الكوارث)، فتحرّكت بصمة المصدر من 1f39ad8ec6ddb51e إلى 917c481e7864ff03. الأرضيات
// وطرائق القياس لم تُمَسّ: 18 مسارًا عند 360 و11 عند 1440 كلها نظيفة، وأعداد القصّ
// كما سُجّلت (layers 3 عند 1440، rock 2، quake 4 عند 360)، ونباتا الخطأ والجولة
// أُعيدا فأخفقا (2.09 و9px).
// 2026-12-09 (هـ): أُعيد القياس بعد تغيير نصّ بطاقة خطة الحصة في الرئيسية (طول واحد
// صار ثلاثة: 40 أو 45 أو 50)، فتحرّكت بصمة المصدر من 6372c6f558dc6ba9 إلى
// 39d04fdf7291b9f8 وبصمة البناء من af58a0ba909908b4 إلى 065dcbb8d44491db — وهي
// بصمة البناء نفسه الذي بناه CI من الرأس (48327813017: 065dcbb8d44491db)، فالمقاس
// هنا هو المقاس هناك. الأرضيات وطرائق القياس لم تُمَسّ: الأرضية 4.5، والحدّ الأدنى
// 11px، والمسارات الثمانية عشر نفسها. إعادة قياس لا تخفيف.
// 2026-12-09 (و): أُعيد القياس بعد أن صار تعريف التدفق البيروكلاستي يقول «الحصى
// الملتهب» بدل «الحصى الحارق» (الصخر ينصهر أو يلتهب، ولا يحترق) — تغيّر محتوى في
// src، فتحرّكت بصمة المصدر من 39d04fdf7291b9f8 إلى 4f739c896418feae وبصمة البناء من
// 065dcbb8d44491db إلى dbdfe6210b433b86. الأرضيات وطرائق القياس لم تُمَسّ.
// 2026-12-10 (ز): أُعيد القياس بعد إصلاح رابط #/summary في src/App.tsx — كان
// الملخص غائبًا عن قائمة الروابط المحفوظة، فكان التطبيق يعيد كتابة #/summary إلى
// #/home عند التحميل البارد. تغيّر محتوى في src فتحرّكت بصمة المصدر من
// bf5b15b3b1913d6d إلى 9ac3261093d8c2ef وبصمة البناء من 881aed76430cda43 إلى
// 363187450182657c. الأرضيات (4.5)، والحدّ الأدنى (11px)، والمسارات الثمانية عشر
// لم تُمَسّ: إعادة قياس لا تخفيف.
// 2026-12-10 (ح): أُعيد القياس بعد توحيد الموجّه في src/App.tsx — صار للهاش
// جدول واحد يُقرأ منه التركيب ومستمع التغيّر وتأثير المزامنة، وانعكست قاعدة
// المزامنة: الرابط يبقى ما دام الموجّه يفهمه. البصمات: المصدر 9ac3261093d8c2ef
// ← 497961359fd3b31e، والبناء 363187450182657c ← 2c7d733b6fe386a6.
// الأرضيات (4.5)، والحدّ الأدنى (11px)، والمسارات الثمانية عشر لم تُمَسّ.
// 2026-12-10 (ط): أُعيد القياس بعد جولة أهداف اللمس — قرص لمس للنواة الداخلية،
// ورابط التخطّي 44، وقائمة الصفائح 44، وزرّ الوسم 44، ورابط «عرض على الشاشة»
// 44، وحقل الموسوعة 44. المصدر 497961359fd3b31e ← d3f41fca449f36d4، والبناء
// 2c7d733b6fe386a6 ← c957899a54279d4b. الأرضيات (4.5)، والحدّ الأدنى (11px)،
// والمسارات الثمانية عشر لم تُمَسّ.
// 2026-12-11: أُعيد القياس بعد حدّ الإمالة (5 و175 درجة) وتخفيف التخميد إلى
// 0.35 — كلاهما في src/components/Plates.tsx، والصفحة المقيسة هي صفحة الصفائح.
// المصدر 17a2f5a15504a200 ← aefa1e09d29c96ab، والبناء 4ec853d577c3bfe5 ←
// 629ae37e7213a2c6. الأرضيات (4.5)، والحدّ الأدنى (11px)، والمسارات الثمانية
// عشر لم تُمَسّ: إعادة قياس لا تخفيف.
// 2026-12-11 (ب): أُعيد القياس بعد أن صار نقر التسمية المرسومة يسمّي صفيحتها
// (src/components/Plates.tsx). المصدر aefa1e09d29c96ab ← 3411836a68f3e3ad،
// والبناء 629ae37e7213a2c6 ← 4e702a52009b87b8. الأرضيات (4.5) والحدّ الأدنى
// (11px) والمسارات الثمانية عشر لم تُمَسّ: إعادة قياس لا تخفيف.
// 2026-12-11 (ج): أُعيد القياس بعد أن صار التخميد بالزمن لا بالإطار
// (src/lib/time-damping.ts، وفي المشاهد الأربعة). المصدر 3411836a68f3e3ad ←
// b36232ad14ebe00c، والبناء 4e702a52009b87b8 ← 678537a1c3c8ae5c. الأرضيات
// (4.5) والحدّ الأدنى (11px) والمسارات الثمانية عشر لم تُمَسّ: إعادة قياس لا
// تخفيف — والتخميد لا يغيّر لونًا في وضع ساكن.
// 2026-12-12 (ب): أُعيد القياس بعد أن صار صفّ حجم المقذوفات يطبع بوحدة درجته
// (م³ تحت 10⁶ م³، وكم³ فوقها) وبعد أن صارت VEI 0 مفتوحة من الأسفل تُكتب «أقل من
// 10,000 م³» بدل «0 – 0.00001 كم³» (src/components/Volcano.tsx). المصدر
// 49a7e9fe971a23b5 ← e93a57f37f808f84 ← 67ea5614d9c580e3، والبناء dfbb5219fc07460f ← 51a96ee588a6cbdb ← ad6f3a33d7cf9b35.
// الأرضيات (4.5) والحدّ الأدنى (11px) والمسارات الثمانية عشر لم تُمَسّ: إعادة قياس
// لا تخفيف — والنصّ الجديد أقصر من القديم في أطول حالة.
// 2026-12-15: أُعيد القياس بعد عتبات الشدة في src/components/Earthquake.tsx — الأدنى
// 0.002 ← 0.0017 حسب جدول PGA↔MMI المنشور، وكلمتان في الشريطين الرابع والثامن، والحدّ
// الأعلى صار ثابتًا واحدًا MMI_TOP. المصدر 9b6f859f2059dff6 ← 55325fda4e2364eb،
// والبناء 7370b5b5b5ae7b25 ← 9a79067acdfcc8d7. الأرضيات (4.5) والحدّ الأدنى (11px)
// والمسارات الثمانية عشر لم تُمَسّ: إعادة قياس لا تخفيف.
const BASELINE_PRINT = "9a79067acdfcc8d7";
// تصحيح الاستشهاد في تعليق المصدر فقط؛ ملفات dist الخمسون مطابقة ببصماتها قبل التصحيح وبعده.
const BASELINE_INPUTS = "059b3a2f330678c5";
const BASELINE_BUILT = "2026-12-15T09:37:31.024Z";
// الحارس الميكانيكي: هل تغيّر المصدر منذ أن قيس الخطّ؟ المقارنة ببصمة المصدر لا
// بزمن الإيداع، لأنّ البناء يسبق الإيداع دائمًا في المسار السليم، فمقارنة زمن البناء
// بزمن الإيداع كانت سترفض كلّ تسجيل صحيح. بصمة المصدر ترفض الحالة التي وقعت فعلًا:
// خطّ سُجّل من شجرة أقدم من الشجرة التي أُودعت.
if (INPUTS_PRINT !== BASELINE_INPUTS) {
  console.error(`re-measure: the source changed since the print was measured - inputs ${BASELINE_INPUTS} -> ${INPUTS_PRINT}`);
  console.error(`  recorded build ${BASELINE_BUILT} (dist ${BASELINE_PRINT}), current dist built ${BUILD_TIME} (${BUILD_PRINT})`);
  console.error("  rebuild, re-measure, then record BASELINE_PRINT, BASELINE_INPUTS and BASELINE_BUILT together");
  process.exit(1);
}
if (BUILD_PRINT !== BASELINE_PRINT) {
  console.error(`re-measure: build changed - recorded ${BASELINE_PRINT}, current ${BUILD_PRINT}`);
  console.error("the skip baselines were measured on a different build; re-measure, then record the new print");
  process.exit(1);
}
const DSF = 2;

const ALL = ["home", "home@search", "home@tour", "home@advisor", "plates@error", "layers", "volcano", "quake", "plates", "waves", "rock", "time", "quiz", "quiz@answered", "quiz@review", "glossary", "history", "safety"];
// الحالات داخل الصفحة تُفتح بالنقر لا بالمسار. صفحة الاختبار أكثر صفحة نصًّا
// وأقلّها هامشًا، وحالتاها قيسَتا مرة بسكربت عابر ثم رُفع حبر الشريط ولم يُعَد
// قياسهما — فدخلتا البوّابة كي لا تعودا خارجها.
const STATES = {
  answered: async () => {
    const r = await evaluate(`(() => { const b = document.querySelector('button.text-right[aria-label]'); if (!b) return 'no-option'; b.click(); return 'clicked'; })()`);
    return r === "clicked" ? null : "لم يُوجد زر إجابة في صفحة الاختبار";
  },
  // بطاقة الجولة: أوّل ما يلقاه الزائر بعد الرئيسية، وكانت تُرسم ولا تُقاس.
  // تُقاس داخل [role="dialog"] وحدها كالنافذة، لأنّها تغطّي نصًّا تحتها فكان
  // كلّ نصّ تحتها سيُعدّ «مغطّى». المفتاح في STATE_ROOT أدناه.
  tour: async () => {
    const r = await evaluate(`(() => {
      const b = [...document.querySelectorAll('button')].filter((x) => x.getBoundingClientRect().width > 0 && (x.textContent || '').includes('جولة سريعة'))[0];
      if (!b) return 'no-button';
      b.click();
      return 'clicked';
    })()`);
    if (r !== "clicked") return "لم يُوجد زر «جولة سريعة في المنصة» في الرئيسية";
    await sleep(700);
    const open = await evaluate(`!!document.querySelector('[role="dialog"]')`);
    if (!open) return "بطاقة الجولة لم تُفتح بالنقرة";
    if (process.env.CONTRAST_TOUR_PLANT === "1") {
      await evaluate(`(() => { const d = document.querySelector('[role="dialog"]'); const n = document.createElement('div'); n.textContent = 'حجم داخل الجولة'; n.style.cssText = 'font-size:9px;line-height:16px;color:#fff;background:#000;padding:2px 6px'; d.append(n); return 1; })()`);
    }
    return null;
  },
  // لوحة المستشار: أوّل سطح نصّه هو المنتج، وكانت تُرسم ولا تُقاس. تُقاس داخل
  // [data-panel="advisor"] وحدها. والضبابية الخلفية تُطفأ للقياس: الرسم في
  // المتصفح الخفي لا يركّب backdrop-filter، فقياسها معه يقيس شيئًا لا يراه أحد.
  // السطح صار معتمًا بما يكفي ليقرأ النصّ فوق أسوأ خلفية (رئيسية)، فالضبابية زينة.
  advisor: async () => {
    const r = await evaluate(`(() => {
      // الزرّ معرّف بـaria-label: على 360 الشريط السفلي يعرض «المساعد» تحته،
      // وعلى سطح المكتب الشريط العلوي يعرض «المساعد الجيولوجي» — والبحث بـ
      // aria-label يجدهما معًا بلا أن يعرف أيّ شريط يعمل الآن.
      const b = [...document.querySelectorAll('button')].filter((x) => x.getBoundingClientRect().width > 0 && ((x.getAttribute('aria-label') || '') === 'المستشار الجيولوجي' || (x.textContent || '').trim() === 'المساعد'))[0];
      if (!b) return 'no-button';
      b.click();
      return 'clicked';
    })()`);
    if (r !== "clicked") return "لم يُوجد زرّ يفتح لوحة المستشار (الشريط السفلي على 360، الشريط العلوي على سطح المكتب)";
    await sleep(800);
    const open = await evaluate(`!!document.querySelector('[data-panel="advisor"]')`);
    if (!open) return "لوحة المستشار لم تُفتح بالنقرة";
    await evaluate(`(() => { const st = document.createElement('style'); st.id = 'no-blur'; st.textContent = '*{backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}'; document.head.append(st); return 1; })()`);
    await sleep(250);
    // نبات لكلّ عرض على حدة: نبات 360 لا يُثبت أنّ حالة سطح المكتب يمكن أن تُخفق.
    const plantTxt = process.env.CONTRAST_ADVISOR_WIDE_PLANT === "1"
      ? "تباين منخفض داخل اللوحة عند العرض الواسع"
      : process.env.CONTRAST_ADVISOR_PLANT === "1" ? "تباين منخفض داخل اللوحة" : null;
    if (plantTxt) {
      await evaluate(`(() => { const d = document.querySelector('[data-panel="advisor"]'); const n = document.createElement('p'); n.textContent = ${JSON.stringify(plantTxt)}; n.style.cssText = 'font-size:12px;color:#3f4753;background:#0b0e14;padding:2px 6px'; d.append(n); return 1; })()`);
      await sleep(200);
    }
    return null;
  },
  // حاجز الأخطاء: الحالة التي لا يراها أحد حتى تنكسر. تُبلغ بمنع حزمة الصفحة من
  // الشبكة ثم إعادة التحميل — وهذا فشل حقيقي على GitHub Pages حين يبدّل نشرٌ أسماء
  // الحزم، لا خطأ مصنوع بيد. تُقاس داخل [role="alert"] وحده.
  error: async () => {
    await send("Network.enable");
    await send("Network.setBlockedURLs", { urls: ["*assets/Plates-*"] });
    await send("Page.reload", { ignoreCache: true });
    await sleep(2600);
    const has = await evaluate(`!!document.querySelector('[role="alert"]')`);
    await send("Network.setBlockedURLs", { urls: [] });
    if (!has) return "حاجز الأخطاء لم يظهر بعد منع حزمة الصفحة — الحالة لا تُقاس";
    if (process.env.CONTRAST_ERROR_PLANT === "1") {
      await evaluate(`(() => { const a = document.querySelector('[role="alert"]'); const n = document.createElement('p'); n.textContent = 'تباين منخفض داخل حاجز الأخطاء'; n.style.cssText = 'font-size:12px;color:#3f4753;background:#0b0e14;padding:2px 6px'; a.append(n); return 1; })()`);
      await sleep(200);
    }
    return null;
  },
  // نافذة البحث: تُفتح بنقرة حقيقية على الزر الظاهر، وتُقاس وحدها. الستارة
  // الشفافة تحتها تجعل صفحة كاملة «مغطّاة» لو قيست معها، فيُقصّ الجمع على
  // [role="dialog"] بدل body.
  search: async () => {
    const r = await evaluate(`(() => {
      const b = [...document.querySelectorAll('button[aria-label="البحث"]')].filter((x) => x.getBoundingClientRect().width > 0)[0];
      if (!b) return 'no-button';
      b.click();
      return 'clicked';
    })()`);
    if (r !== "clicked") return "لم يُوجد زر البحث";
    await sleep(600);
    const open = await evaluate(`!!document.querySelector('[role="dialog"]')`);
    if (!open) return "النافذة لم تُفتح بالنقرة";
    if (process.env.CONTRAST_MODAL_PLANT === "1") {
      await evaluate(`(() => { const d = document.querySelector('[role="dialog"]'); const n = document.createElement('div'); n.textContent = 'حجم داخل النافذة'; n.style.cssText = 'font-size:9px;line-height:16px;color:#fff;background:#000;padding:2px 6px'; d.append(n); return 1; })()`);
    }
    if (process.env.CONTRAST_FOCUS_PLANT === "1") {
      await evaluate(`(() => { const b = document.querySelector('[role="dialog"] button[aria-label="إغلاق البحث"]'); if (b) b.setAttribute('tabindex', '1'); return 1; })()`);
    }
    // نباتات الأسهم وEnter وCtrl K: كلٌّ يعطّل وعدًا واحدًا من الشريط السفلي.
    if (process.env.CONTRAST_ARROW_PLANT === "1") {
      await evaluate(`(() => { document.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') e.stopPropagation(); }, true); return 1; })()`);
    }
    if (process.env.CONTRAST_ENTER_PLANT === "1") {
      await evaluate(`(() => { document.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.stopPropagation(); const rows = [...document.querySelectorAll('[role="dialog"] button')].filter((b) => b.getAttribute('aria-label') !== 'إغلاق البحث'); if (rows[0]) rows[0].click(); } }, true); return 1; })()`);
    }
    if (process.env.CONTRAST_CTRLK_PLANT === "1") {
      await evaluate(`(() => { document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') e.stopPropagation(); }, true); return 1; })()`);
    }
    if (process.env.CONTRAST_TRAP_PLANT === "1") {
      await evaluate(`(() => { document.addEventListener('keydown', (e) => { if (e.key === 'Tab') e.stopPropagation(); }, true); return 1; })()`);
    }
    if (process.env.CONTRAST_ESC_PLANT === "1") {
      await evaluate(`(() => { document.addEventListener('keydown', (e) => { if (e.key === 'Escape') e.stopPropagation(); }, true); return 1; })()`);
    }
    return null;
  },
  review: async () => {
    const r = await evaluate(`(async () => {
      const nap = (ms) => new Promise((res) => setTimeout(res, ms));
      // "الكل" ثمانية وثمانون سؤالًا، فالمشي إليها بالكامل يستغرق دقيقة في كل
      // تشغيل. نبدأ بأصغر قسم (ثمانية أسئلة) فنصل إلى صفحة النتيجة في ثوانٍ.
      const chips = [...document.querySelectorAll('button')]
        .map((b) => ({ b, m: (b.textContent || '').trim().match(/^(\\D+?)(\\d+)$/) }))
        .filter((x) => x.m)
        .map((x) => ({ b: x.b, n: Number(x.m[2]) }))
        .sort((a, b) => a.n - b.n);
      if (!chips.length) return 'no-chip';
      chips[0].b.click(); await nap(320);
      for (let i = 0; i < 14; i++) {
        const opt = document.querySelector('button.text-right[aria-label]');
        if (!opt) break;
        opt.click(); await nap(140);
        const next = [...document.querySelectorAll('button')].find((b) => /السؤال التالي|عرض النتيجة/.test(b.textContent || ''));
        if (!next) break;
        next.click(); await nap(170);
        if (document.body.innerText.includes('النتيجة النهائية')) break;
      }
      return document.body.innerText.includes('النتيجة النهائية') ? 'ok' : 'not-done';
    })()`);
    return r === "ok" ? null : `لم تُبلغ حالة المراجعة (${r})`;
  },
};
// المقاسات: الهاتف يقيس كل المسارات، والعريض يقيس المسارات التي تُرسم بطاقاتها
// فوق المشهد — وهي الحالة التي لا تُثبتها الحسابات على الألوان المعلنة.
// لوحة المستشار صار لها مدخل على سطح المكتب (زرّ معنون في الشريط العلوي)،
// فتُقاس عند العرضين: لوحة فوق الصفحة الفعلية خلفها، والضبابية مطفأة، وكلّ نصّ
// داخل [data-panel="advisor"] — ولكلّ عرض نباته، فحالة سطح المكتب يمكن أن تُخفق.
const WIDE_ROUTES = ["home", "home@search", "home@tour", "home@advisor", "layers", "volcano", "quake", "plates", "plates@error", "waves", "rock", "time", "quiz", "quiz@answered", "quiz@review", "glossary", "history", "safety"];
// الشريحة: العريض صار 118 ثانية، وسقف الأمر الواحد 120 — فتشغيله كاملًا صار
// يفشل بلا تقرير. شريحتان بحدّين مكتوبين، والاتحاد يُشترط أن يساوي القائمة كلها
// بلا تكرار. الشريحة ليست تقليل قياس: كل مسار يُقاس، لكن على دفعتين.
// 2026-12-10: العرض الواسع صار يغطّي المسارات الثمانية عشر كلها. كان يغطّي
// أحد عشر، فكانت جملة «صفر مقصوص عند 1440» تصف أحد عشر مسارًا لا ثمانية عشر —
// وهي الجملة نفسها التي كانت تكذب في خطّ الأساس، على مستوى أعلى. السبعة الباقية
// قِيست عند 1440 فكانت صفرًا كلّها، وسُجّلت مفاتيحها هنا صراحةً.
const WIDE_SHARDS = [
  ["home", "home@search", "home@tour", "home@advisor", "layers", "volcano", "time", "quiz"],
  ["quake", "plates", "plates@error", "waves", "rock", "quiz@answered", "quiz@review", "glossary", "history", "safety"],
];
{
  const flat = WIDE_SHARDS.flat();
  const covered = WIDE_ROUTES.every((r) => flat.includes(r));
  const noDup = new Set(flat).size === flat.length;
  if (!covered || !noDup || flat.length !== WIDE_ROUTES.length) {
    console.error("wide shards do not cover the route list exactly once");
    console.error(`  shards: ${JSON.stringify(WIDE_SHARDS)} | routes: ${JSON.stringify(WIDE_ROUTES)}`);
    process.exit(1);
  }
}
// تخطّي عنصر لا يعني قياسه. تُطبع أعداد المتخطّى في كل مسار، وتُرفض القفزة فوق
// ما سُجّل صراحةً — وإلا صارت التخطيات الخفية نجاحًا صامتًا.
// قيس كل مسار عند العرضين في 2026-12-06: صفر نصّ مغطّى في كلّها. فأي تغطية
// الآن تخطٍّ جديد، والبوّابة ترفضها حتى تُسجَّل صراحةً.
const NAV_SRC = readFileSync("src/nav.ts", "utf8");
const ROUTER_ROUTES = [...NAV_SRC.matchAll(/\{\s*id:\s*"([a-z-]+)"/g)].map((m) => m[1]);
// اسم الصفّ ← مساره، من الموجّه نفسه: صفّ البحث يعرض label ويقود إلى id، فالتحقّق
// من المسار بعد Enter يجب أن يأتي من نفس المصدر لا من قائمة مكتوبة بخط اليد.
// الاسم قد يكون حرفيًّا أو مرجعًا إلى مفردات src/data/copy.ts بعد أن صارت
// المفردات تُعرَّف مرة واحدة. البوّابة تستورد المفردات نفسها التي يستوردها
// التطبيق، فتحلّ المرجع بقيمته بدل أن تفشل عند أول انتقال للنص إلى هناك.
const VOCAB_MOD = await import("../src/data/copy.ts");
const resolveLabel = (raw) => {
  const expr = raw.trim();
  const lit = expr.match(/^"([^"]*)"$/);
  if (lit) return lit[1];
  const ref = expr.match(/^(CAT|SECTION)\.([A-Za-z]+)$/);
  if (ref && VOCAB_MOD[ref[1]] && VOCAB_MOD[ref[1]][ref[2]] !== undefined) return VOCAB_MOD[ref[1]][ref[2]];
  if (expr === "ALL") return VOCAB_MOD.ALL;
  return null;
};
const LABEL_TO_ID = Object.fromEntries([...NAV_SRC.matchAll(/\{\s*id:\s*"([a-z-]+)",\s*label:\s*([^,]+),/g)]
  .map((m) => [resolveLabel(m[2]), m[1]])
  .filter(([label]) => label));
// قراءة ناقصة لا تمرّ: تعبير نمطي وجد تسعة مسارات بدل اثني عشر كان سينجو من
// فحص التطابق (تسعة = تسعة)، فيُقاس جزء من التطبيق ويُقال إنه كله.
const EXPECTED_ROUTES = 12;
if (ROUTER_ROUTES.length !== EXPECTED_ROUTES) {
  console.error(`route parse: قرأت ${ROUTER_ROUTES.length} مسارًا من src/nav.ts بدل ${EXPECTED_ROUTES} — التعبير النمطي لم يعد يرى الموجّه كله`);
  process.exit(1);
}
if (Object.keys(LABEL_TO_ID).length !== EXPECTED_ROUTES) {
  console.error(`label parse: قرأت ${Object.keys(LABEL_TO_ID).length} اسمًا من src/nav.ts بدل ${EXPECTED_ROUTES} — صفوف البحث لن تُطابق مساراتها`);
  process.exit(1);
}
const BASE_ROUTES = [...new Set(ALL.map((r) => r.split("@")[0]))];
{
  const missing = ROUTER_ROUTES.filter((r) => !BASE_ROUTES.includes(r));
  const extra = BASE_ROUTES.filter((r) => !ROUTER_ROUTES.includes(r));
  const wideOff = WIDE_ROUTES.filter((r) => !ROUTER_ROUTES.includes(r.split("@")[0]));
  if (missing.length || extra.length || wideOff.length) {
    console.error(`route list does not match the router - in router not in gate: ${missing.join(", ") || "none"}`);
    console.error(`  in gate not in router: ${extra.join(", ") || "none"} | wide not in router: ${wideOff.join(", ") || "none"}`);
    process.exit(1);
  }
}
const SKIP_BASELINE = Object.fromEntries(
  [...ALL, ...WIDE_ROUTES].flatMap((r) => [`${r}@360x780`, `${r}@1440x900`]).map((k) => [k, 0]),
);
// المقصوص داخل حاوية تمرير لا يُرسم، فقياسه يقيس فراغًا — ولذلك يُتخطّى. لكن
// عددًا يُطبع ولا يُقارن ليس بوابة، بل سطر في سجلّ. سُجّل ما رُصد اليوم لكل
// مسار: يتذبذب بواحد بين تشغيلين (quiz 2↔3) لأن عدد العقد التي تبدأ داخل
// الحاوية يعتمد على لحظة الاستقرار، فالخطّ هو أعلى ما رُصد والقفزة فوقه تُخفق.
// أسئلة الاختبار وخياراته تُخلط في كل تشغيل (makeRun)، فعدد النصوص المقصوصة
// يتغيّر مع ما اختير لا مع الزمن: 2 مرة و3 أخرى على الشجرة نفسها. خطّ أساس
// عليه ذرّ قمار — أُخرجت المسارات الثلاثة وأُعلنت غير مقيسة.
// لم تعد مسارات الاختبار خارج القياس: صار للاختبار بذرة (?seed=N) تُثبّت
// ترتيب الأسئلة والخيارات، فالترتيب معروف ويُقاس. أُعيد القياس ثلاث مرات
// بالبذرة نفسها فأعطى 2 و3 و5 في كل مرة، فسُجّلت خطوطًا.
// نبات للشريط: يعيد هندسة الشريط القديمة بعد التحميل (بلا مسّ الحزمة، فلا
// يتغيّر بصمة البناء). يجب أن يُفشل البوّابة برسالة الشريط — وإلا فالحكم الجديد
// لا يقيس شيئًا. التشغيل: CONTRAST_RAIL_PLANT=1 node scripts/check-contrast.mjs --wide --shard 2
const RAIL_PLANT = process.env.CONTRAST_RAIL_PLANT === "1";
// سقف الطول: 40 محرفًا كان يُخرج كل فقرة من القياس بصمت، وأرقام 2026-12-10
// تقول إنّ على الرئيسية وحدها 22 فقرة مرئية لا تُقاس. CONTRAST_LONG=1 يرفع
// السقف ليقيسها فعلًا — تجربة تُقاس قبل أن يصير الرفع هو الأصل.
// 2026-12-10: السقف رُفع. قِيس على 360: الفقرات المرئيّة على الشاشة التي كان
// يُخرجها السقف اثنتان على الرئيسية واثنتان على الطبقات وواحدة على الصفائح،
// وقِيست كلّها بعد الرفع فلم يسقط منها نصّ (أدناها 4.82 و7.02 و6.76). فالحدّ
// لم يكن يحمي شيئًا، وكان يترك خمس فقرات يراها الطالب بلا قياس. يبقى
// CONTRAST_LONG=0 لإعادة السلوك القديم عند المقارنة.
const LONG_CAP = process.env.CONTRAST_LONG === "0" ? 40 : Infinity;
const CLIP_UNMEASURED = new Set([]);
// البذرة جزء من خطّ الأساس لا تفصيل في العنوان: كل عدد أدناه قيس بترتيب
// أنتجته هذه البذرة. تغييرها يعني أن الأعداد تصف صفحة أخرى، فيُفشل البناء
// بدل أن يُعاد القياس بصمت.
const CLIP_SEED = "20261206";
const CLIP_BASELINE = {
  // 2026-12-10: كل الأعداد هنا صارت صفرًا لأن القصّ صار يعني ما يعنيه اسمه:
  // ما يقطعه حدّ لا مقبض له. وكانت الأعداد السابقة (waves 12، time 18، quiz@review 6،
  // home 4، layers 4، quake 4، safety 3...) تعدّ نصًّا داخل حاوية تمرير الصفحة،
  // أي محتوى تحت الطيّة يُمرَّر إليه ويُقرأ — وهو صنف آخر، صار له عدّاده
  // الخاص («داخل حاوية تمرير يُمرَّر إليها»). الأعداد لم تُنزل بحدّ، بل صار
  // العدّاد يقيس شيئًا آخر بعد أن صُحّح تعريفه: قِيست المسارات الثمانية عشر
  // بعده فلم يبق نصّ واحد مقصوص بحدّ لا مقبض له. أيّ عدد غير صفر هنا مستقبلًا
  // عيب حقيقي، ولا يُسجَّل بلا سبب مكتوب.
  __seed: "20261206",
  "home@360x780": 0, "home@search@360x780": 0,
  "home@tour@360x780": 0,
  "home@advisor@360x780": 0,
  "layers@360x780": 0, "volcano@360x780": 0, "quake@360x780": 0, "plates@360x780": 0, "plates@error@360x780": 0,
  "waves@360x780": 0, "rock@360x780": 0, "time@360x780": 0,
  // 2026-12-10: quake من 4 إلى 5 وsafety من 3 إلى 4 — بالسبب نفسه في الاثنين:
  // رُفع سقف الطول فدخلت فقرة طويلة (كانت تُتخطّى لطولها قبل عدّ القصّ) فصار
  // يُعدّها الفحص مقصوصة، وهي داخل حاوية تمرير الصفحة مثل بقية أعداد هذا الخطّ:
  // يُمرَّر إليها وتُقرأ، ولا تُقاس في اللقطة. هذا ارتفاع في عدد مقيس لا حدّ
  // أُنزل، ولم يسقط نصّ واحد من القياس: المسارات الثمانية عشر قِيست كلّها بعده.
  // 2026-12-07: quiz@review 5 ← 6. صفحة النتيجة صار فيها مدخل «ملخص المحاولات»
  // (صفّ أزرار ثالث)، فارتفع صفّها 40 بكسل عند 360 ونزل سطر مراجعة واحد تحت
  // الطيّة. المقيس: ما تحت الطيّة داخل حاوية تمرير الصفحة، يُمرَّر إليه ويُقرأ؛
  // والتباين أعلاه نظيف، ولا فيض عرضي. هذا قياس أُعيد لا حدّ أُنزل.
  "quiz@360x780": 0, "quiz@answered@360x780": 0, "quiz@review@360x780": 0, "glossary@360x780": 0,
  "history@360x780": 0, "safety@360x780": 0,
  // 2026-12-07 (ب): history@360x780 من 4 إلى 1 — أُعيد القياس على الطبعة baeda7ce71eb2d21
  // بعد تصحيح جملة فيزوف، فقيس سطر واحد مقصوص لا أربعة. سُجّل المقيس لا القديم:
  // خطّ أعلى من المقيس يسمح بثلاثة أسطر تُقصّ بصمت.
  // 2026-12-07: القصّ في شريط الأقسام صار صفرًا. كان الشريط يفيض (868 بكسل
  // متاحة والمحتوى يطلب 1010) فتُقصّ أسماء «الكوارث» و«السلامة» في كل مسار على
  // 1440. صار يطلب 936 بعد أن صارت أزرار الأدوات 40 بكسل بهوامش 4 وفاصل الأقسام 4.
  // ما بقي مقصوصًا في هذه الأعداد نصّ محتوى تحت الطيّة داخل حاوية تمرير الصفحة:
  // يُمرَّر إليه ويُقرأ، ولا يُقاس تباينه لأنه لا يُرسم عند اللقطة. أعداد الشريط
  // نفسها لم تبقَ في سطر أساس: البوّابة ترفض أي نصّ مقصوص داخل شريط الأقسام.
  "home@1440x900": 0, "home@search@1440x900": 0,
  // 2026-12-08 (ج): layers عند 1440 من 1 إلى 3. شريط المستشار العلوي يحجز 44 بكسل
  // من أعلى main، فنزل سطران من نصّ الطبقات تحت الطيّة داخل حاوية تمرير الصفحة
  // (يُمرَّر إليهما ويُقرآن). هذا أثر مقيس لشريط مقصود، لا حدّ أُنزل: الطيّة لم تتحرّك
  // في أي مسار آخر عند العرضين، وصفر نصّ مغطّى في كلّها.
  "layers@1440x900": 0, "volcano@1440x900": 0, "quake@1440x900": 0,
  "plates@1440x900": 0, "plates@error@1440x900": 0, "waves@1440x900": 0,
  // 2026-12-08 (ج): rock من 1 إلى 2 بالسبب نفسه: شريط المستشار العلوي يحجز 44 بكسل،
  // فنزل «دورة الصخور، مهمة أخرى» تحت الطيّة. مقيس لا مقدَّر.
  "rock@1440x900": 0,
  // 2026-12-08 (ب): بطاقة الجولة تُقاس عند العرضين أيضاً (الحالات تُوسَّع للمسار
  // الأساس على 1440 كما على 360). المقيس عند 1440×900: صفر مقصوص.
  "home@tour@1440x900": 0,
  // 2026-12-08 (ج): المستشار عند العرض الواسع. مدخله زرّ معنون في الشريط العلوي،
  // والشريط يحجز 52 بكسل من أعلى main، فما تحت الطيّة قيس على البناء الجديد.
  "home@advisor@1440x900": 0,
  // 2026-12-10: مفاتيح المسارات السبعة التي لم تكن تُقاس عند 1440. المقيس صفر
  // في كلّها (time 65 نصًّا أدناها 5.34، quiz 44/6.1، quiz@answered 47/5.92،
  // quiz@review 46/6.62، glossary 52/6.4، history 49/5.23، safety 54/4.94).
  "time@1440x900": 0, "quiz@1440x900": 0, "quiz@answered@1440x900": 0, "quiz@review@1440x900": 0,
  "glossary@1440x900": 0, "history@1440x900": 0, "safety@1440x900": 0,
};
if (CLIP_BASELINE.__seed !== CLIP_SEED) {
  console.error(`re-measure: seed changed - lines were measured with ${CLIP_BASELINE.__seed}, gate now uses ${CLIP_SEED}`);
  console.error("every clip line below describes a different order; re-measure them, then record the new seed");
  process.exit(1);
}

const args = process.argv.slice(2);
const WIDE = args.includes("--wide");
const shardAt = args.indexOf("--shard");
const SHARD = shardAt >= 0 ? Number(args[shardAt + 1]) : 0;
if (shardAt >= 0 && !(SHARD >= 1 && SHARD <= WIDE_SHARDS.length)) {
  console.error(`--shard takes 1..${WIDE_SHARDS.length}, got ${args[shardAt + 1]}`);
  process.exit(1);
}
const VIEW = WIDE ? { w: 1440, h: 900, mobile: false, label: "1440x900" } : { w: 360, h: 780, mobile: true, label: "360x780" };
const pick = args.filter((a, i) => !a.startsWith("--") && !(shardAt >= 0 && i === shardAt + 1));
const ROUTES = pick.length ? pick : (WIDE ? (SHARD ? WIDE_SHARDS[SHARD - 1] : WIDE_ROUTES) : ALL);
if (SHARD) console.log(`SHARD ${SHARD}/${WIDE_SHARDS.length} — ${ROUTES.join(", ")}`);

const server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { closeTree(server); } catch { /* انتهى */ } });
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });
for (let i = 0; i < 200; i++) { try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ } await sleep(300); }

// من يقيس: المتصفّح يُطبع بمساره ونسخته في أوّل كلّ تشغيل، ويُقارَن بـ
// EXPECTED_CHROME حين يُمرَّر من خطّ الأنابيب. قبل ذلك كانت البوّابة تقيس بكروم
// ما تجده على PATH بلا أن تقول أيّه، فسُجّلت خطوط الأساس على متصفّح لا يُعرف —
// وخطّ أساس مسجَّل على متصفّح آخر حكمٌ في فضاءين. CONTRAST_CHROME يسمّي المتصفّح
// صراحةً (مقارنةٌ بين متصفّحين، أو صندوقٌ لا يعرف فيه الاسم الافتراضيّ).
const CHROME_OVERRIDE = (process.env.CONTRAST_CHROME || "").trim();
const chrome = CHROME_OVERRIDE || ["google-chrome", "google-chrome-stable", "chromium"].find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome لقياس التباين"); process.exit(1); }
{
  const ver = execFileSync(chrome, ["--version"], { encoding: "utf8" }).trim();
  console.log(`· متصفّح القياس: ${chrome} · ${ver}${CHROME_OVERRIDE ? " (CONTRAST_CHROME)" : ""}`);
  const want = (process.env.EXPECTED_CHROME || "").trim();
  if (want && !ver.includes(want)) {
    console.error(`✗ توقّف القياس: المتصفّح تغيّر — المتوقّع ${want} والمُقاس ${ver}. لم يُفتح مسار ولم يُحكم على شيء.`);
    process.exit(2);
  }
  if (!want) console.log("  (EXPECTED_CHROME غير مضبوط: النسخة مطبوعة أعلاه ولا يُقارَن بها أحد)");
}
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/cdp-contrast-${process.pid}`, "about:blank"], { stdio: "ignore" });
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

await send("Page.enable"); await send("Runtime.enable");

// إثبات في الاتجاه الآخر: نزرع غطاءً حقيقيًا فوق المحتوى، فيجب أن يظهر في
// عدد المتخطّى وتُخفق البوابة. بلا هذا، تخطٍّ أعمى يمرّ كنجاح.
if (process.env.CONTRAST_COVER_TEST === "1") {
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `document.addEventListener('DOMContentLoaded', () => {
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;left:40px;right:40px;top:140px;height:180px;background:#000;z-index:60';
      document.body.append(d);
    });`,
  });
}

// إثبات في الاتجاه الآخر لفحص الحجم: نزرع نصًّا مرئيًا بحجم 9px، فيجب أن تُخفق
// البوابة وتسمّيه. تباينه مرتفع عن قصد (أبيض على أسود) حتى لا يأتي الإخفاق من
// فحص اللون — فالإخفاق الوحيد الممكن هو الحجم.
if (process.env.CONTRAST_FS_PLANT === "1") {
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `document.addEventListener('DOMContentLoaded', () => {
      const d = document.createElement('div');
      d.textContent = 'حجم مزروع';
      d.style.cssText = 'position:fixed;left:24px;top:320px;z-index:70;font-size:9px;line-height:16px;color:#fff;background:#000;padding:2px 6px';
      document.body.append(d);
    });`,
  });
}

// التحقق السلبي: نُعيد اللون الذي كان قبل الإصلاح، فيجب أن تُخفق البوابة.
if (process.env.CONTRAST_NEGATIVE === "1") {
  await send("Page.addScriptToEvaluateOnNewDocument", {
    source: `document.addEventListener('DOMContentLoaded', () => {
      const st = document.createElement('style');
      // التحقّق السلبي يغطّي النطاقين: نصّ الصفحة (muted-ink) ونصّ الشريط
      // الثابت، فالشريط كان خارج كل قياس قبل أن يمشي الفحص على body.
      st.textContent = '.muted-ink { color: #64748b !important; } nav .text-slate-400 { color: #475569 !important; }';
      document.head.append(st);
    });`,
  });
}

const STATE_ROOT = { search: '[role="dialog"]', tour: '[role="dialog"]', advisor: '[data-panel="advisor"]' };
const collectFor = (rootSel) => `(() => {
  const ROOT = ${rootSel ? `document.querySelector(${JSON.stringify(rootSel)})` : "document.body"};
  if (!ROOT) return JSON.stringify({ items: [], skip: { clipped: 0, railClipped: 0, railTexts: [], covered: 0, clippedTexts: [], coveredTexts: [], coveredBoxes: [], noRect: 0, offscreen: 0, scrolled: 0, longHidden: 0, longHiddenTexts: [], longVisible: 0, longVisibleTexts: [] }, rootMissing: true });
  // يُعاد السلف القاصّ نفسه لا true: القصّ سببان مختلفان تحتهما، والحكم عليهما
  // واحد فقط. القصّ بحاوية تمرير الصفحة هو التمرير يعمل (نصّ تحت الطيّة يُمرَّر
  // إليه ويُقرأ، ولا يُقاس تباينه لأنه لا يُرسم عند اللقطة). والقصّ داخل شريط
  // الأقسام عيب تخطيط: عمود ثابت بعرض 76 بكسل لا مقبض تمرير له، وما يخرج منه
  // لا يصل إليه أحد. الأول يُتخطّى بخطّ أساس، والثاني يُخفق دائمًا.
  const RAIL_SEL = 'nav[aria-label="أقسام جيولاب"]';
  const clippedBy = (el, r) => {
    let e = el;
    while (e && e !== document.documentElement) {
      const cs = getComputedStyle(e);
      const ov = cs.overflowY;
      if ((ov === 'auto' || ov === 'scroll' || ov === 'hidden') && e.scrollHeight > e.clientHeight + 1) {
        const b = e.getBoundingClientRect();
        // يُعاد الحدّ ونوعه: حدّ يمكن التمرير إليه (auto/scroll) ليس قصًّا،
        // فالنصّ يُمرَّر إليه ويُقرأ؛ والقصّ هو ما يقطعه حدّ لا مقبض له
        // (overflow:hidden بلا تمرير). خلط الاثنين جعل الخطّ يعلو بالتصنيف
        // لا بالعيب: quake 4←5 وsafety 3←4 في 2026-12-10 بلا نصّ جديد يُقصّ.
        if (r.top < b.top - 1 || r.bottom > b.bottom + 1) return { e, scrollable: ov === 'auto' || ov === 'scroll' };
      }
      e = e.parentElement;
    }
    return null;
  };
  const rail = document.querySelector(RAIL_SEL);
  const inRail = (e) => !!(rail && e && (rail === e || rail.contains(e)));
  // النصّ الذي يغطّيه عنصر آخر لا يُرى: عنصر ثابت فوقه (شريط سفلي) أو بطاقة
  // فوق بطاقة. يُسأل المتصفح نفسه: ما الذي يُصاب عند نقطة من صندوق النصّ؟
  // إن لم يكن النصّ أو أحد أسلافه أو أحد أبنائه، فالحبر المفحوص ليس حبره.
  const paintRank = (node) => {
    let z = 0;
    for (let e = node; e && e !== document.documentElement; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.position !== 'static') { const zi = parseInt(cs.zIndex, 10); if (!Number.isNaN(zi)) z = Math.max(z, zi); }
    }
    return z;
  };
  const covered = (el, r) => {
    const pts = [[r.x + r.width / 2, r.y + r.height / 2], [r.x + 2, r.y + r.height / 2], [r.x + r.width - 2, r.y + r.height / 2]];
    if (${COVER_OLD}) return !pts.some(([x, y]) => { const h = document.elementFromPoint(x, y); return h && (h === el || el.contains(h) || h.contains(el)); });
    return !pts.some(([x, y]) => {
      const hit = document.elementFromPoint(x, y);
      if (!hit) return true;
      if (hit === el || el.contains(hit) || hit.contains(el)) return true;
      const hr = paintRank(hit), er = paintRank(el);
      if (hr > er) return false;
      if (hr < er) return true;
      return (hit.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    });
  };
  const out = [];
  const skip = { clipped: 0, railClipped: 0, railTexts: [], covered: 0, clippedTexts: [], coveredTexts: [], coveredBoxes: [], noRect: 0, offscreen: 0, scrolled: 0, longHidden: 0, longHiddenTexts: [], longVisible: 0, longVisibleTexts: [] };
  const w = document.createTreeWalker(ROOT, NodeFilter.SHOW_TEXT);
  let n;
  while ((n = w.nextNode())) {
    const t = (n.textContent || '').trim();
    if (!t) continue;
    // الطول سقفٌ صامت: النصوص الأطول من 40 محرفًا (الفقرات) لا تُقاس اليوم لأن
    // الحكم يأخذ صندوق أوّل سطر ولونه. السقف باقٍ، لكنه يُعدّ ويُطبع في كل
    // تشغيل مع أوّل كلماته، فلا يبقى «كم لم يُقس» مجهولًا. (40 رقمًا لاتينيًّا
    // في الشيفرة لأنها مقارنة على طول سلسلة لا على عدّ عربي.)
    const el = n.parentElement;
    if (!el) continue;
    // المخفيّ عمدًا ليس مقصوصًا: صندوق 1×1 بقصّ rect(0,0,0,0) هو تقنية sr-only،
    // لا محتوى دُفع تحت الطيّة. كان يُحسب «مقصوصًا» فيُخفق المسار الذي يحمل
    // جملة قصيرة مخفيّة (plates، 2026-12-10)، والعيب في التصنيف: القصّ هنا معناه
    // نصّ داخل حاوية تمرير يُمرَّر إليه، وهنا لا شيء يُمرَّر إليه. يُستثنى بما هو
    // عليه لا بطول نصّه، وبقيّة عدّاد القصّ لم تُمَسّ.
    const srOnly = (el, cs) => {
      if (cs.position !== 'absolute' && cs.position !== 'fixed') return false;
      if (cs.overflow !== 'hidden') return false;
      const b = el.getBoundingClientRect();
      if (b.width > 1.5 || b.height > 1.5) return false;
      return /rect\(0(px)?[, ]+0(px)?[, ]+0(px)?[, ]+0(px)?\)/.test(cs.clip || 'auto') || (cs.clipPath || 'none') !== 'none';
    };
    let e = el, hidden = false;
    while (e && e !== document.body) {
      const cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0 || srOnly(e, cs)) { hidden = true; break; }
      e = e.parentElement;
    }
    // الطويل يُصنَّف بعد معرفة أخفائه، لأن الصنفين ليسا شيئًا واحدًا: فقرة
    // مخفيّة عمدًا خارج القياس بحقّ، وفقرة يراها الطالب طويلة خارج القياس ثقبٌ
    // في البوّابة نفسها. يُطبع العدّان منفصلين في كل مسار، ويُسمّى الثاني ثقبًا.
    if (hidden) {
      if (t.length > ${LONG_CAP}) { skip.longHidden++; if (skip.longHiddenTexts.length < 4) skip.longHiddenTexts.push(t.slice(0, 22)); }
      continue;
    }
    const rg = document.createRange(); rg.selectNodeContents(n);
    const rs = [...rg.getClientRects()].filter((r) => r.width > 4 && r.height > 4);
    if (!rs.length) { skip.noRect++; continue; }
    const r = rs[0];
    // خارج الإطار ليس مقصوصًا ولا مُهملًا: نصّ تحت الطيّة لا يُرسم في اللقطة،
    // ولا حكم له هنا. يُعدّ باسمه، وإلا قُرئ عدّ «لم يُقس» كأنه كلّ النصّ.
    if (r.top < 2 || r.left < 2 || r.bottom > innerHeight - 2 || r.right > innerWidth - 2) { skip.offscreen++; continue; }
    // الطويل المرئيّ على الشاشة: هذا هو الثقب الحقيقي حين يكون السقف مضبوطًا.
    if (t.length > ${LONG_CAP}) { skip.longVisible++; if (skip.longVisibleTexts.length < 4) skip.longVisibleTexts.push(t.slice(0, 22)); continue; }
    const cut = clippedBy(el, r);
    // شريط الأقسام يبقى قصًّا مهما كان نوع حدّه: عمود بلا مقبض تمرير، وما يخرج
    // منه لا يصل إليه أحد. فحصُ الشريط قبل قاعدة التمرير، وإلا صار الشريط
    // «تحت الطيّة» وضاع نباته (اختُبر: نبات الشريط لم يُسقط البوّابة قبل هذا السطر).
    if (cut && cut.scrollable && !inRail(cut.e)) { skip.scrolled++; continue; }
    const anc = cut ? cut.e : null;
    if (anc) { skip.clipped++; if (inRail(anc)) { skip.railClipped++; if (skip.railTexts.length < 6) skip.railTexts.push(t.slice(0, 22)); } if (skip.clippedTexts.length < 6) skip.clippedTexts.push(t.slice(0, 22)); continue; }
    if (covered(el, r)) { skip.covered++; if (skip.coveredTexts.length < 6) skip.coveredTexts.push(t.slice(0, 22)); if (skip.coveredBoxes.length < 24) { const c2 = getComputedStyle(el); skip.coveredBoxes.push({ t: t.slice(0, 26), x: Math.round(r.x), y: Math.round(r.y), w: Math.ceil(r.width), h: Math.ceil(r.height), color: c2.color, fs: parseFloat(c2.fontSize) || 0, fw: parseInt(c2.fontWeight, 10) || 400 }); } continue; }
    const cs = getComputedStyle(el);
    out.push({ t: t.slice(0, 26), x: Math.round(r.x), y: Math.round(r.y), w: Math.ceil(r.width), h: Math.ceil(r.height), color: cs.color, fs: parseFloat(cs.fontSize) || 0, fw: parseInt(cs.fontWeight, 10) || 400 });
  }
  return JSON.stringify({ items: out, skip });
})()`;

// تجميد الزمن: يوقف rAF ويجمّد الأنيميشن والانتقالات، فتُقرأ الصفحة واللقطة على
// إطار واحد. الافتراضيّ مشغّل؛ CONTRAST_FREEZE=0 يوقفه للمقارنة أ/ب.
// الشرط: لا يُجمَّد شيء قبل أن ترسم الصفحة، ولا يبقى مجمّدًا بعد أي خروج.
const FREEZE_ENABLED = process.env.CONTRAST_FREEZE !== "0";
let frozen = false;
const freezePage = async () => {
  if (!FREEZE_ENABLED || frozen) return;
  await evaluate(`(() => {
    window.__raf = window.requestAnimationFrame;
    window.requestAnimationFrame = () => 0;
    const st = document.createElement('style');
    st.id = 'contrast-freeze';
    st.textContent = '*,*::before,*::after{animation-play-state:paused !important;transition:none !important}';
    document.head.append(st);
    return 1;
  })()`);
  frozen = true;
};
const unfreezePage = async () => {
  if (!FREEZE_ENABLED || !frozen) return;
  frozen = false;
  try {
    await evaluate(`(() => {
      if (window.__raf) { window.requestAnimationFrame = window.__raf; delete window.__raf; }
      const st = document.getElementById('contrast-freeze');
      if (st) st.remove();
      return 1;
    })()`);
  } catch { /* الصفحة قد تكون انتقلت؛ لا شيء يُفكّ */ }
};

const failures = [];
const lines = [];
const slowest = { route: "—", ms: 0 };

await send("Emulation.setDeviceMetricsOverride", { width: VIEW.w, height: VIEW.h, deviceScaleFactor: DSF, mobile: VIEW.mobile });
const LOOP_T0 = Date.now();
for (const route of ROUTES) {
 const routeT0 = Date.now();
 try {
  // نبات: استثناء داخل كتلة مسار واحد. البوّابة كانت تُسقط نفسها بلا تقرير،
  // فيُقرأ السقوط كأنه لم يُشغَّل. الآن يُسمّى المسار ويُخفق، وتبقى بقية
  // المسارات تُقاس وتُطبع.
  if (process.env.CONTRAST_ROUTE_THROW === "1" && route === "layers") throw new Error("planted throw inside one route");
  const [pageId, stateName] = route.split("@");
  // بذرة ثابتة: مسارات الاختبار تخلط الأسئلة والخيارات، فبلا بذرة يقيس الفحص
  // ترتيبًا جديدًا كل مرة ويسمّي اختلافه عيبًا. بالبذرة يصير الترتيب معروفًا.
  await send("Page.navigate", { url: BASE + `?contrast=${route}&seed=${CLIP_SEED}#/${pageId}` });
  await sleep(3600);
  const tSettle = Date.now() - routeT0;
  if (RAIL_PLANT) await evaluate(`(() => { const st = document.createElement('style'); st.textContent = 'nav[aria-label="أقسام جيولاب"] > .flex-1{gap:6px !important} nav[aria-label="أقسام جيولاب"] > button{height:44px !important; margin-top:8px !important}'; document.head.append(st); return 1; })()`);
  if (stateName) {
    const problem = await STATES[stateName]();
    if (problem) { failures.push(`${route}: ${problem} — الحالة لم تُفتح فلم تُقس`); continue; }
    await sleep(1400);
  }
  const collect = collectFor(STATE_ROOT[stateName]);
  let rects = null, shotData = null, stable = false, attempts = 0;
  // التجميد بعد أن رسمت الصفحة وبعد فتح الحالة: قرار الجهوزية لا يمسّه.
  await freezePage();
  try {
  for (let attempt = 0; attempt < 3 && !stable; attempt++) {
    attempts = attempt + 1;
    const a = await evaluate(collect);
    const shot = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    const b = await evaluate(collect);
    if (a === b && shot.result?.data) { rects = a; shotData = shot.result.data; stable = true; }
    else await sleep(700);
  }
  } finally {
    await unfreezePage();
  }
  if (!stable) { failures.push(`${route}: تغيّر التخطيط بين قراءة الصناديق واللقطة — لم يُقس`); continue; }
  const parsed = JSON.parse(rects);
  const sk = parsed.skip;
  const routeMs = Date.now() - routeT0;
  const tMeasure = routeMs;
  const key = `${route}@${VIEW.label}`;
  const base = SKIP_BASELINE[key];
  if (base === undefined) failures.push(`${route}: لا خطّ أساس لعدد المتخطّى عند ${VIEW.label} — المقيس الآن ${sk.covered} مغطّى و${sk.clipped} مقصوص؛ سجّله صراحةً قبل أن يُعدّ مقيسًا`);
  else if (sk.covered > base) failures.push(`${route}: تخطّى ${sk.covered} نصًّا مغطّى والخطّ ${base} — قفزة في التخطّي: «${sk.coveredTexts.join("، ")}»`);
  // شريط الأقسام: صفر مقصوص، لا خطّ أساس ولا استثناء. كان يفيض فيُقصّ
  // «الكوارث» و«السلامة» في كل مسار على 1440، ثم صار سطر أساس يقبل 4 و2 و1،
  // فصار العيب رقمًا مسموحًا. النصّ الذي يخرج من عمود بلا مقبض تمرير لا يقرأه
  // أحد، وهو نفس الضرر الذي يقيسه هذا الملفّ.
  if (sk.railClipped > 0) failures.push(`${route}: ${sk.railClipped} نصًّا مقصوصًا داخل شريط الأقسام (لا خطّ أساس يُقبل) — «${sk.railTexts.join("، ")}»`);
  const clipBase = CLIP_BASELINE[key];
  if (CLIP_UNMEASURED.has(route)) { /* ترتيب عشوائي: يُطبع ولا يُبوَّب */ }
  else if (clipBase === undefined) failures.push(`${route}: لا خطّ أساس للمقصوص عند ${VIEW.label} — المقيس ${sk.clipped}؛ سجّله صراحةً`);
  else if (sk.clipped > clipBase) failures.push(`${route}: تخطّى ${sk.clipped} نصًّا مقصوصًا والخطّ ${clipBase} — قفزة في القصّ: «${sk.clippedTexts.join("، ")}»`);
  // عدد المحاولات يُطبع: المسار الذي استقرّ من القراءة الأولى والمسار الذي احتاج
  // ثلاثًا يُعطيان الرقم نفسه، والزمن بينهما يختلف أضعافًا. بلا هذا العدد يُقرأ
  // الفرق اختلافًا في سرعة الصفحة وهو اختلاف في عدد اللقطات.
  lines.push(`⤬ ${route}: تخطّى ${sk.covered} مغطّى (الخطّ ${base ?? "—"}) و${sk.clipped} مقصوص (منها ${sk.railClipped} في الشريط، والخطّ ${CLIP_UNMEASURED.has(route) ? "غير مقيس: ترتيب عشوائي" : `${CLIP_BASELINE[key] ?? "—"}`})${sk.coveredTexts.length ? ` — مغطّى: «${sk.coveredTexts.slice(0, 3).join("، ")}»` : ""}`);
  // ما لم يُقس لطوله يُطبع ولا يُبوَّب: رقمه في السطر أعلاه كان صفرًا دائمًا،
  // فيقرأ السطر كأنه قاس كلّ نصّ في الصفحة.
  lines.push(`   خارج الحساب: ${sk.offscreen} تحت الطيّة، ${sk.scrolled} داخل حاوية تمرير يُمرَّر إليها، ${sk.noRect} بلا صندوق · لم يُقس لطوله: مخفيّ عمدًا ${sk.longHidden} · مرئيّ على الشاشة ${sk.longVisible}${sk.longVisible > 0 ? ` ← ثقب: فقرات يراها الطالب ولا تُقاس («${sk.longVisibleTexts.join("، ")}»)` : ""}`);
  const slug = route.replace("@", "-");
  const png = `/tmp/contrast-${slug}-${VIEW.label}-${process.pid}.png`;
  writeFileSync(png, Buffer.from(shotData, "base64"));
// تشغيل contrast-ink.py: إن لم تعمل الأداة (لا python3، أو لا Pillow، أو صورة غير
// مقروءة) فالبوّابة لم تنظر، والرمز 2 يقول ذلك. الرمز 1 يعني «الصفحة عطبة» — وهو
// اتهام بغير دليل. وحين غاب Pillow في CI سابقًا كان الانفجار يُقرأ إخفاقًا في
// الصفحة، وهو الشكل نفسه الذي جعل تشغيلًا لم يبدأ يُقرأ شجرة معطوبة.
const runInk = (argsList) => {
  try {
    return execFileSync("python3", [new URL("./contrast-ink.py", import.meta.url).pathname, ...argsList], { encoding: "utf8" });
  } catch (e) {
    console.error(`✗ تعذّر القياس، لا حكم على الصفحة: contrast-ink.py لم يعمل (${String(e.message).split("\n")[0]}). يحتاج python3 وPillow.`);
    process.exit(2);
  }
};

  const meta = `/tmp/contrast-${slug}-${VIEW.label}-${process.pid}.json`;
  writeFileSync(meta, JSON.stringify(parsed.items));

  // الحكم النهائي من البكسل لا من النموذج: إذا قال covered() إنّ نصًّا مغطّى،
  // يُقصّ صندوقه من الصورة نفسها ويُسأل: هل فيه حبر يُقرأ؟ الحبر الظاهر يعني
  // أنّ النصّ مرئي وأنّ النموذج أخطأ. هذا الفحص كان سيكشف تسميات دورة الصخور
  // بلا أن ينظر إنسان إلى إطار.
  if (sk.coveredBoxes && sk.coveredBoxes.length) {
    const cmeta = `/tmp/covered-${slug}-${VIEW.label}-${process.pid}.json`;
    writeFileSync(cmeta, JSON.stringify(sk.coveredBoxes));
    const cout = runInk([png, cmeta, String(DSF), "3.0", "3.0"]);
    const flat = new Set(JSON.parse(cout).bad.map((b) => b.t));
    const visible = sk.coveredBoxes.filter((b) => !flat.has(b.t));
    if (visible.length) failures.push(`${route}: covered() قال إنّ ${visible.length} نصًّا مغطّى والحبر ظاهر في صورته — النموذج خاطئ: «${visible.map((b) => b.t).slice(0, 4).join("، ")}»`);
    else lines.push(`   الحبر يؤكّد: ${sk.coveredBoxes.length} صندوقًا مغطّى، لا حبر ظاهر في أيٍّ منها`);
  }

  // فحص الحجم على العُقد نفسها التي قيست: كل نصّ مرئي دخل القياس يجب أن يكون
  // 11px أو أكبر. يُطبع أصغر حجم في كل مسار، فالعُرف يُرى لا يُفترض.
  const small = parsed.items.filter((i) => i.fs > 0 && i.fs < MIN_FS);
  const minFs = parsed.items.reduce((m, i) => Math.min(m, i.fs || 99), 99);
  lines.push(`   أصغر نصّ مرئي ${minFs}px · تحت ${MIN_FS}px: ${small.length}`);
  if (small.length) {
    failures.push(`${route}: ${small.length} نصًّا أصغر من ${MIN_FS}px (أصغرها ${minFs}px) — «${small.slice(0, 4).map((x) => `${x.t} ${x.fs}px`).join("، ")}»`);
  }

  // ── النافذة: التركيز ومساره، والهروب — في الحالة نفسها التي قيست فيها ────
  // القياس بالبكسل يقول إنّ الحبر يُقرأ؛ ولا يقول إنّ لوحة المفاتيح تصل إليه
  // ولا إنّ Escape يُغلق. تُقاس الحركتان في الحالة نفسها، بضغطات مفاتيح حقيقية
  // عبر المتصفح، لا بنداء الدوال.
  if (stateName === "search") {
    const press = async (key, code, vk) => {
      await send("Input.dispatchKeyEvent", { type: "rawKeyDown", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
      await sleep(90);
    };
    const activeInfo = async () => JSON.parse(await evaluate(`(() => { const a = document.activeElement; if (!a || a === document.body) return JSON.stringify({ inDialog: false, label: "(body)" }); return JSON.stringify({ inDialog: !!a.closest('[role="dialog"]'), label: (a.getAttribute('aria-label') || a.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 28) }); })()`));
    const domOrder = async () => JSON.parse(await evaluate(`(() => { const d = document.querySelector('[role="dialog"]'); if (!d) return '[]'; return JSON.stringify([...d.querySelectorAll('input,button,a[href],[tabindex]:not([tabindex="-1"])')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).map((e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 28))); })()`));

    const first = await activeInfo();
    if (!first.inDialog || !/ابحث في المنصة/.test(first.label)) failures.push(`${route}: التركيز عند الفتح على «${first.label}» لا على حقل البحث — لوحة المفاتيح تبدأ من خارج النافذة`);
    else lines.push(`   التركيز عند الفتح: «${first.label}» داخل النافذة`);

    // الحبس يُقاس بدورة كاملة: عدد عناصر التركيز داخل النافذة ضغطةً واحدة، فإن
    // لم يلفّ الترتيب إلى الأول في آخر خطوة فالنافذة تسرّب التركيز إلى الصفحة
    // خلفها. المشي خمس خطوات كان يقف قبل آخر نتيجة فيشهد لحبس لم يُختبر.
    const dom = await domOrder();
    const N = dom.length;
    const walk = [];
    for (let i = 0; i < N; i++) { await press("Tab", "Tab", 9); walk.push(await activeInfo()); }
    const expected = [...dom.slice(1), dom[0]];
    const mismatched = walk.map((w, i) => (w.label !== expected[i] ? `#${i + 1} «${w.label}» بدل «${expected[i] ?? "—"}»` : null)).filter(Boolean);
    if (mismatched.length) failures.push(`${route}: ترتيب التركيز يخالف ترتيب العُقد: ${mismatched.join("، ")}`);
    else lines.push(`   ترتيب التركيز: ${walk.length} ضغطة تطابق ترتيب ${N} عنصرًا وتلفّ إلى «${expected[expected.length - 1]}»`);
    const escaped = walk.map((w, i) => (w.inDialog ? null : `#${i + 1} «${w.label}»`)).filter(Boolean);
    if (escaped.length) failures.push(`${route}: التركيز خرج من النافذة أثناء Tab: ${escaped.join("، ")} — نافذة aria-modal بلا حبس تركيز`);
    else lines.push(`   التركيز لم يخرج من النافذة في ${walk.length} ضغطة (دورة كاملة)`);

    // ── الشريط السفلي وعدٌ بأربعة أشياء، فيُقاس الأربعة ────────────────────
    // كل وعد في الشريط يُختبر بضغطة حقيقية، وبما يترتّب عليها في الصفحة لا بما
    // ناداه المعالج: ↵ على صفّ واحد، والمسار يتبع الصفّ، والاختصار يفتح.
    const marker = async () => JSON.parse(await evaluate(`(() => {
      const d = document.querySelector('[role="dialog"]');
      if (!d) return JSON.stringify({ open: false, rows: 0, marked: [], title: null });
      const rows = [...d.querySelectorAll('button')].filter((b) => b.getAttribute('aria-label') !== 'إغلاق البحث');
      const marked = rows.map((b, i) => (b.querySelector('svg.lucide-corner-down-left') ? i : -1)).filter((i) => i >= 0);
      const tEl = marked.length === 1 ? rows[marked[0]].querySelector('.min-w-0 > span') : null;
      return JSON.stringify({ open: true, rows: rows.length, marked, title: tEl ? (tEl.textContent || '').trim() : null });
    })()`));

    const m0 = await marker();
    if (!m0.open || m0.marked.length !== 1 || m0.marked[0] !== 0) failures.push(`${route}: علامة ↵ عند الفتح على ${JSON.stringify(m0.marked)} من ${m0.rows} صفًّا — يجب أن تكون على صفّ واحد، الأول`);
    else lines.push(`   ↵ عند الفتح: صفّ واحد من ${m0.rows}، وهو الأول`);

    const moves = [];
    for (const [key, code, vk, want] of [["ArrowDown", "ArrowDown", 40, 1], ["ArrowDown", "ArrowDown", 40, 2], ["ArrowUp", "ArrowUp", 38, 1]]) {
      await press(key, code, vk);
      await sleep(140);
      const m = await marker();
      moves.push({ key, want, got: m.marked, rows: m.rows });
      if (m.marked.length !== 1) failures.push(`${route}: بعد ${key} علامة ↵ على ${m.marked.length} صفًّا (${JSON.stringify(m.marked)}) — يجب أن تكون على صفّ واحد دائمًا`);
      else if (m.marked[0] !== want) failures.push(`${route}: بعد ${key} علامة ↵ على الصفّ ${m.marked[0] + 1} بدل ${want + 1}`);
    }
    if (moves.every((m) => m.got.length === 1 && m.got[0] === m.want)) lines.push(`   الأسهم: ↓↓↑ نقلت ↵ إلى ${moves.map((m) => m.got[0] + 1).join(" ← ")}، وصفّ واحد في كل خطوة`);

    const sel = await marker();
    const targetId = sel.title ? LABEL_TO_ID[sel.title] : undefined;
    if (!targetId) failures.push(`${route}: صفّ «${sel.title ?? "—"}» ليس في جدول الموجّه — لا يمكن التحقّق من مسار Enter`);
    else {
      await press("Enter", "Enter", 13);
      await sleep(600);
      const open = await evaluate(`!!document.querySelector('[role="dialog"]')`);
      const hash = await evaluate(`location.hash`);
      if (open) failures.push(`${route}: Enter لم يُغلق النافذة`);
      else if (hash !== `#/${targetId}`) failures.push(`${route}: Enter على صفّ «${sel.title}» فتح «${hash}» بدل «#/${targetId}»`);
      else lines.push(`   Enter على «${sel.title}»: أُغلقت النافذة ووصل المسار إلى ${hash}`);
    }

    // Ctrl K من حالة لا تركيز فيها: هكذا يكون الشريط صادقًا، فمن لا يملك مؤشّرًا
    // لا يملك زرًّا غير الاختصار.
    // الحالة تُبنى لا تُورَّث: خطوة سابقة قد تترك نافذة مفتوحة أو تركيزًا في مكان
    // ما، فيقيس الاختبار ما ورثه لا ما ادّعاه. تُغلق النافذة إن وُجدت، ويُنتظر
    // غيابها فعلًا، ويُتحقّق من التركيز على body، ثم يُقاس الاختصار وحده.
    await press("Escape", "Escape", 27);
    let closed = false;
    for (let i = 0; i < 20 && !closed; i++) { closed = !(await evaluate(`!!document.querySelector('[role="dialog"]')`)); if (!closed) await sleep(100); }
    if (!closed) failures.push(`${route}: نافذة البحث لم تُغلق قبل اختبار Ctrl K — الحالة الابتدائية غير معروفة، فالقياس التالي بلا معنى`);
    await evaluate(`(() => { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); return 1; })()`);
    const focusedBefore = await evaluate(`document.activeElement === document.body || document.activeElement === null`);
    if (!focusedBefore) failures.push(`${route}: تعذّر الوصول إلى حالة بلا تركيز قبل Ctrl K (التركيز على ${await evaluate("document.activeElement && document.activeElement.tagName")}) — الشرط لم يتحقّق، فالنتيجة لا تُحسب`);
    for (const type of ["rawKeyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "k", code: "KeyK", windowsVirtualKeyCode: 75, nativeVirtualKeyCode: 75, modifiers: 2 });
    let viaKey = false;
    for (let i = 0; i < 20 && !viaKey; i++) { viaKey = await evaluate(`!!document.querySelector('[role="dialog"]')`); if (!viaKey) await sleep(100); }
    if (!viaKey) failures.push(`${route}: Ctrl K لم يفتح النافذة من حالة بلا تركيز (نافذة مغلقة، التركيز على body: ${focusedBefore}) — الشريط يعلن اختصارًا لا يعمل`);
    else lines.push(`   Ctrl K فتح النافذة من حالة بلا تركيز، بعد إغلاق النافذة والتأكّد من التركيز على body`);

    await evaluate(`(() => { const i = document.querySelector('[role="dialog"] input'); if (i) i.focus(); return 1; })()`);
    await press("Escape", "Escape", 27);
    await sleep(250);
    const stillOpen = await evaluate(`!!document.querySelector('[role="dialog"]')`);
    if (stillOpen) failures.push(`${route}: Escape لم يُغلق النافذة`);
    else lines.push(`   Escape أغلق النافذة`);
  }

  // كلّ عقدة بنسبتها تُكتب إلى جانب الإطار والصناديق، لا المخالف وحده: سؤال
  // «هل يغيّر متصفّحٌ حكمًا؟» يُجاب بمن كان قريبًا من حدّه وعبَره في الآخر، لا
  // بعدد المخالفين في تشغيل واحد.
  const INK_DIR = (process.env.CONTRAST_INK_DIR || "/tmp").trim();
  mkdirSync(INK_DIR, { recursive: true });
  const ink = `${INK_DIR}/ink-${slug}-${VIEW.label}-${process.pid}.json`;
  const tInk0 = Date.now();
  const out = runInk([png, meta, String(DSF), String(FLOOR), String(FLOOR_LARGE), ink]);
  const res = JSON.parse(out);
  const inkMs = Date.now() - tInk0;
  if (routeMs + inkMs > slowest.ms) { slowest.ms = routeMs + inkMs; slowest.route = route; }
  lines.push(`⏱ ${route}: ${routeMs + inkMs}ms · انتظار ${tSettle} · قياس ${tMeasure - tSettle} · حبر ${inkMs} · محاولات ${attempts}/3 · ${FREEZE_ENABLED ? "الصفحة مجمّدة أثناء اللقطة" : "الصفحة حيّة أثناء اللقطة"} — إن انقضى سقفُ التشغيل على مسار، فالسطر يقول أوّلًا كم أخذ وأين ذهب، ولا يُقرأ الانقضاء عيبًا في الصفحة`);
  if (res.runs < MIN_RUNS) { failures.push(`${route}: ${res.runs} نصًّا مقيسًا فقط (الحدّ ${MIN_RUNS}) — مسار لم يُقس فعليًا لا يُعدّ ناجحًا`); continue; }
  if (res.bad.length) {
    for (const b of res.bad) failures.push(`${route}: «${b.t}» ${b.px}px تباينه ${b.ratio} (الحدّ ${b.floor}) — ${b.color}`);
    lines.push(`✗ ${route}: ${res.bad.length} من ${res.runs} نصًّا تحت الحدّ`);
  } else {
    lines.push(`✓ ${route}: ${res.runs} نصًّا مقيسًا من البكسل، أدناها ${res.min}، كلها فوق الحدّ${res.tiny ? ` · تُخطّي ${res.tiny} صندوقًا أضيق من حرفه (لا يحتمل خلفية)` : ""}`);
  }
 } catch (err) {
  // استثناء في مسار كان يُسقط البوابة كلها بلا تقرير عن بقية المسارات.
  failures.push(`${route}: انقطع القياس بخطأ — ${err && err.message ? err.message : String(err)}`);
 }
}

// ── زمن الشريط: يُطبع في كلّ تشغيل، ويُحكم عليه بهامش مسمّى ────────────────
// «تحت السقف» ليس نتيجة: شريط أخذ 178 ث من 240 يمرّ اليوم ويسقط على صندوق
// أبطأ بثلث، فيُقرأ سقوطه عيبًا في الصفحة. فالحدّ المعلن هو السقف ناقص الهامش،
// وما فوقه رفضُ توثيق لا إخفاقُ صفحة — ولهذا رمزه 2 لا 1.
const gateSec = Math.round((Date.now() - GATE_T0) / 1000);
const loopSec = Math.round((Date.now() - LOOP_T0) / 1000);
const startupSec = Math.max(0, gateSec - loopSec);
// النبات يخفض الإقلاع أيضًا، لا السقف لكلّ مسار وحده: أوّل صياغة له أبقت الإقلاع
// 15 ث فصار سقف المسار الواحد 16 ث، فأخفق النبات في الإخفاق (نجح بتسع ثوانٍ) —
// بوابةٌ خضراء ومكتشفٌ ميّت. يُقاس النبات بعد كلّ تغيير في الحساب، لا مرّةً واحدة.
const startupAllowance = TIME_PLANT ? 0 : SHARD_STARTUP_ALLOWANCE_S;
const budgetSec = Math.round(startupAllowance + ROUTES.length * (TIME_PLANT ? 1 : SHARD_BUDGET_PER_ROUTE_S));
const headroomSec = Math.round(budgetSec * SHARD_HEADROOM);
const passSec = budgetSec - headroomSec;
// أبطأ مسار يُطبع بنصيبه من المتوسّط، لا بزمنه وحده — ولا يُسمّى ذلك سقفًا له:
// لا سقف لمسار واحد، السقف للشريط. 24 ث هي حصّة المسار من ميزانية الشريط
// (240 ÷ 10)، فمسار عند 24 ث يستهلك متوسّط حصّته ولا يخالف شيئًا؛ وشريط العشرة
// مسارات لا بدّ أن يتجاوز أحد مساراته المتوسّط. الرقم إذن نسبةٌ إلى المتوسّط
// تُنبئ من أين يأتي النموّ، والحكم على المجموع وحده.
// ومدى القياس على هذا الصندوق لـquake: 21.6 و24.1 و24.3 و41.7 ث في أربعة
// تشغيلات (1.9×)، فالحدّ الذي يُقرأ على مسار واحد يطلق على ضجيج القياس نفسه.
const perRouteCeiling = TIME_PLANT ? 1 : SHARD_BUDGET_PER_ROUTE_S;
const slowestMultiple = (slowest.ms / 1000 / perRouteCeiling).toFixed(1);
lines.push(`⏱ الزمن: ${ROUTES.length} مسارًا في ${gateSec} ث (منها إقلاع ${startupSec} ث) — السقف ${budgetSec} ث = ${startupAllowance} إقلاع + ${ROUTES.length}×${perRouteCeiling}، والهامش المطلوب ${headroomSec} ث، فالحدّ ${passSec} ث · أبطأ مسار ${slowest.route} ${(slowest.ms / 1000).toFixed(1)} ث = ${slowestMultiple}× حصّة المسار من الميزانية (${perRouteCeiling} ث) — نسبةٌ إلى المتوسّط لا سقفٌ لمسار${TIME_PLANT ? " (نبات: الحصّة ثانية للمسار)" : ""}`);

for (const l of lines) console.log(l);
console.log(`\nفُحص ${ROUTES.length} مسارًا عند ${VIEW.label}: ${ROUTES.length - new Set(failures.map((f) => f.split(":")[0])).size} نظيف، ${new Set(failures.map((f) => f.split(":")[0])).size} فيه إخفاق.`);
if (failures.length) {
  console.error("\nالإخفاقات:");
  for (const f of failures) console.error("  ✗ " + f);
  process.exit(1);
}
if (gateSec > passSec) {
  console.error(`\n✗ الزمن: الشريط أخذ ${gateSec} ث لـ${ROUTES.length} مسارًا، والحدّ ${passSec} ث (السقف ${budgetSec} ث والهامش ${headroomSec} ث).`);
  console.error("  لا حكم على الصفحة — القياس تمّ، والحكم على شكل الشريط: قسّم الشريط بقياس ثم تقسيم. شريط يقارب سقفه يفشل على صندوق أبطأ ويُقرأ إخفاقه عيبًا في الصفحة.");
  process.exit(2);
}
console.log(`✓ التباين: كل نصّ مرئيّ داخل الشاشة عند ${VIEW.label} بلغ 4.5 على الأقل على خلفيته المركّبة فعليًا — وما تحت الطيّة خارج القياس وعدده مطبوع في كل مسار`);
process.exit(0);
