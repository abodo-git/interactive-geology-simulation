// مفردات الأقسام: تُعرَّف مرة واحدة هنا، وتُستورد حيث تُستعمل.
// القائمة تنمو بقرار: الكلمة تُضاف لأن أحدًا قرّر أنها مفردة قسم، لا لأنها وردت
// في src. وكل كلمة هنا تُصبح محرّمة كتابتها في أي ملف آخر — يفحصها
// scripts/check-vocab.mjs ويُفشل البناء باسم الملف والسطر.
// ملاحظة تخصّ من يضيف استيرادًا إلى src/data/content.ts: سكربتات Node
// (scripts/check-data.mjs وأخواتها) تستورد content.ts مباشرةً، وNode يطلب
// الامتداد في المسار. فالاستيراد هنا مكتوب "./copy.ts" لا "./copy" — بدونه
// يموت فحص البيانات برسالة «Cannot find module» لا علاقة لها بالبيانات.
export const ALL = "الكل";

export const CAT = {
  layers: "طبقات",
  quake: "زلازل",
  volcano: "براكين",
  plates: "صفائح",
  rock: "صخور",
  time: "زمن",
  history: "كوارث",
  waves: "موجات",
  safety: "سلامة",
  glossary: "الموسوعة",
} as const;

export const SECTION = {
  layers: "طبقات الأرض",
  quakeSim: "محاكي الزلازل",
  rockCycle: "دورة الصخور",
} as const;

// ما يقرأه الفحص. يُبنى من التعريفات أعلاه لا من قائمة ثانية.
export const VOCAB = [ALL, ...Object.values(CAT), ...Object.values(SECTION)];
