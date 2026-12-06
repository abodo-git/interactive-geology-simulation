# بنود أداء مفتوحة

قرارات مؤجّلة بوعي، مع الرقم الذي يجعلها قراراً لا فكرة منسية.

| البند | العائد | المخاطرة | الحالة |
|---|---|---|---|
| تجزئة ملف Cairo 900 اللاتيني (33 ك.ب) إلى المحارف المستخدمة فعلاً | نحو 25 ك.ب من أصل 33 | كل عنوان فيه حرف لاتيني أو رقم قد يسقط إلى خط النظام إن لم يكن في المجموعة؛ يحتاج فحصاً بصرياً لكل عنوان | مؤجّل بقرار (2026-12-06) |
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

## Desktop plate labels at the limb (decision)
The «صفيحة المحيط الهادئ» label is drawn on purpose at about 1.15 R from the disc centre on the 1280x800 view. The plate is visible (front-facing, just inside the limb). The radial lift of the label crosses the edge, so the pill straddles the horizon. Dropping the label, or pulling it toward the surface, was considered and rejected: a drop loses the largest plate's name on the main view, and a pull moves the label away from the point it names. check:labels ratchets the reach (ceiling 1.20 R, measured value printed every run) Pill edge legibility is gated separately (docs/gate-rules.md): two-tone pill, 3:1 at the 10th percentile on every side.
Measurement note: earlier "labels outside canvas = 0" results used a box up to 15% smaller than the drawn sprite and are unproven, not wrong. The corrected 0 at 1280x800, 900x700 and 640x700 is the first number about the drawn rectangle.
