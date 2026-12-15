// جدول PGA↔MMI المنشور: نسخة واحدة يقرأها كل حكم على الشدة.
//
// السبب: كان الجدول مكتوبًا بيد في ثلاثة مواضع — الدالة في Earthquake.tsx، وcheck-model،
// وcheck-sim — ونسخةٌ منها كانت تحمل 0.002 (والمنشور 0.0017) وأخرى «كارثي» للشريط نفسه
// الذي تسمّيه الثالثة «عنيف». ثلاث نسخ تتفق اليوم تفترق بعد شهر، والفرق يُقرأ عيبًا في
// الصفحة لا في الجدول. فهنا موضع واحد، وكل حكم يستورد منه.
//
// المصدر المباشر لهذه العتبات هو جدول التسارع المنشور لدى إدارة الموارد الطبيعية في مونتانا:
// https://dnrc.mt.gov/_docs/water/Dam_Safety/PROGRAM_TECHNICAL_NOTES/Technical_Notes/Technical_Note_3/Earthquake_Response/USGS-PGA-correlation.pdf
// ليست هذه العتبات ناتج تطبيق معادلة Worden et al. 2012. انظر البند 27 في سجل القراءة.
//
// max: الحدّ الأعلى للشريط بالـg (null = مفتوح من الأعلى).
// shaking: وصف الجدول بالإنجليزية كما نُشر.
// word: الكلمة العربية المعتمدة في الواجهة، وهي ترجمة وصف الجدول لا وصفًا من عندنا.
export const MMI_TABLE = [
  { max: 0.0017, shaking: "not felt", word: "لا يحس" },
  { max: 0.014, shaking: "weak", word: "ضعيف" },
  { max: 0.039, shaking: "light", word: "خفيف" },
  { max: 0.092, shaking: "moderate", word: "متوسط" },
  { max: 0.18, shaking: "strong", word: "قوي" },
  { max: 0.34, shaking: "very strong", word: "شديد" },
  { max: 0.65, shaking: "severe", word: "مدمر" },
  { max: 1.24, shaking: "violent", word: "عنيف" },
  { max: null, shaking: "extreme", word: "هائل" },
];

// الحدود السبعة المغلقة، والحدّ الأعلى وحده.
export const MMI_BOUNDS = MMI_TABLE.filter((r) => r.max !== null).map((r) => r.max);
export const MMI_TOP = MMI_BOUNDS[MMI_BOUNDS.length - 1];

// الشريط الذي تقع فيه قيمة PGA (بالـg): أوّل شريط حدّه الأعلى أكبر منها.
export const bandOf = (pgaG) => MMI_TABLE.find((r) => r.max === null || pgaG < r.max) || MMI_TABLE[MMI_TABLE.length - 1];
