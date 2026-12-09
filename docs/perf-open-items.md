# بنود أداء مفتوحة

قرارات مؤجّلة بوعي، مع الرقم الذي يجعلها قراراً لا فكرة منسية.

| البند | العائد | المخاطرة | الحالة |
|---|---|---|---|
| تجزئة ملف Cairo 900 اللاتيني (33,820 بايت) إلى المحارف المستخدمة فعلاً | 10,312 بايت من أصل 33,820 (قيس بـ fontTools على محارف نصّ الحزمة + ASCII الكامل + علامات التنضيد: 23,508 بايت) | حرف لاتيني مشكول يكتبه المستخدم في حقل الملاحظات يسقط إلى خط النظام إن لم يكن في المجموعة، ولا نصّ ثابت في الحزمة يستخدمه فالبوّابة لا تراه | مؤجّل، وتغيّر سببه (2026-12-09): ملفات Cairo الخمسة نسخة واحدة من الـRegular (انظر أدناه)، فالتجزئة تُعاد على ملفات الأوزان الصحيحة |
| prerender للرئيسية + hydrateRoot | LCP 3.3 → 3.0 ث على الأصل المحلي | نُفِّذ وقيس ثم أُعيد: HTML صار 73 ك.ب يحمل شجرة الرئيسية كاملة، فصار FCP 1.8 → 3.0 وSI 1.7 → 3.0 (العمل انتقل أمام الرسم الأول فدفع ثمنه أغلى مما وفّر). صفر أخطاء console، لكن الشرط فشل | مرفوض بالقياس (2026-12-06) |
| بطل ثابت في index.html ليُرسم قبل React | نحو 0.5 ث من LCP | صندوق البطل على الهاتف 386×764 لأن ارتفاعه من نصّه، ونسبة الصورة 2.33:1، فلا نسخة ثابتة مطابقة؛ وcreateRoot يستبدل محتوى #root ولا يتبنّاه. قياس: LCP 3.3 ث قبل وبعد، CLS 0.003 قبل وبعد | مرفوض بالقياس؛ الطريق النظيف الوحيد هو prerender + hydrate |
| تجزئة React عن الحزمة الأساسية | 59 ك.ب | نقل بايتات لا إزالتها في تطبيق يُبنى في المتصفح، وخطر على TTI | مرفوض بقرار |

قياس مرجعي (موبايل 4G، تخفيض معالج 4×، Lighthouse 10.4، النسخة المنشورة):
FCP 1.7 ث | LCP 2.5 ث | TTI 2.0–2.7 ث | TBT 40–80 مللي | SI 1.7 ث | CLS 0–0.003 | 290–293 ك.ب

## قياس Style & Layout على الرئيسية (2026-12-06)

أداة: scripts/measure-layout.mjs (Trace عبر CDP، معالج مخفّض 4×، 4G).

| البند | قبل تحميل الخطوط مسبقاً | بعده |
|---|---|---|
| إعادة حساب الأنماط | 90 مللي (61 حدثاً، 892 عنصراً) | 74 مللي |
| التخطيط | 309 مللي (14 حدثاً، 2933 عقدة قذرة) | 221 مللي (9 أحداث، 1884) |
| الطلاء | 133 مللي | — |
| السكربت | 129 مللي | 156 مللي |
| عقد DOM | 632 | 634 |

الاستنتاج: المشكلة لم تكن حجم DOM (632 عقدة صغيرة) ولا خصائص CSS (الأنماط 90 مللي فقط)، بل تخطيط متكرر — 14 مروراً على 632 عقدة = نحو 4.6 أمرار على الشجرة قبل الرسم الأول، مصدرها تبديل الخط بعد الرسم وتركيب React على مراحل. تحميل خطّي Cairo 900 مسبقاً خفّض التخطيط 29%.

قرار الإيقاف: LCP المنشور 2.5 ث (تشغيلان: 2.5 و2.6) على 4G بمعالج 4×، مقابل هدف 2.0. لا نستمر: الباقي تركيب شجرة React لا بايتات ولا CSS، والموقع عرض ثلاثي الأبعاد فـ2.5 ث مقبولة. الباقي المسجّل أعلاه يبقى للتاريخ فقط.

## Cairo weights are one Regular face (2026-12-09)

Five @font-face blocks declare Cairo at 400/600/700/800/900, each with its own file. All five files are the same bytes:
latin md5 `3c9597566d23234e05dc818314188491`, arabic md5 `4d90a59cb1819bdd41f970549ab90a16`. Inside,
`cairo-900-arabic.woff2` reports OS/2 weight 400, subfamily Regular, 393 glyphs; `cairo-900-latin.woff2` the same at 255 glyphs.

Measured width of the string `Geology 4.5 P S` at 32px in Cairo (headless Chrome 1440x900, preview build):

| declared weight | 400 | 600 | 700 | 800 | 900 |
|---|---|---|---|---|---|
| width px | 208.61 | 211.56 | 211.56 | 211.56 | 216.88 |

Identical bytes across weights but unequal widths means the browser is synthesizing bold: every bold heading in the
product is Cairo Regular with a faked stroke, and 600/700/800 are indistinguishable from each other.

Cold load of all twelve pages fetched 8 font files, 122,352 bytes: `cairo-900-arabic`, `cairo-900-latin`,
`tajawal-400/700/800` in both ranges. Only the 900 Cairo face is ever requested, so the other four Cairo weights cost
nothing on the wire today; they are 258,864 bytes of duplicate files in the repo.

Order that follows: ship real Cairo 600/700/800/900 (arabic and latin) first, then subset the files that actually load.
Subsetting now would be redone against the replacements.

## Desktop plate labels at the limb (decision)
The «صفيحة المحيط الهادئ» label is drawn on purpose at about 1.15 R from the disc centre on the 1280x800 view. The plate is visible (front-facing, just inside the limb). The radial lift of the label crosses the edge, so the pill straddles the horizon. Dropping the label, or pulling it toward the surface, was considered and rejected: a drop loses the largest plate's name on the main view, and a pull moves the label away from the point it names. check:labels ratchets the reach (ceiling 1.20 R, measured value printed every run) Pill edge legibility is gated separately (docs/gate-rules.md): two-tone pill, 3:1 at the 10th percentile on every side.
Measurement note: earlier "labels outside canvas = 0" results used a box up to 15% smaller than the drawn sprite and are unproven, not wrong. The corrected 0 at 1280x800, 900x700 and 640x700 is the first number about the drawn rectangle.
