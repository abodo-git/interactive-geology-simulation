// صياغة الأرقام للعرض: لا أسّس أبدًا.
//
// سبب الوجود: تسارع PGA قبل أوّل هزة كان يُطبع بـtoExponential فيخرج «0.00e+0 g»
// على الورقة — رقم صحيح في ثوب لا يُقرأ، والتباعد الأسّي يخصّ الحساب لا الشاشة.
// والصفر ليس قيمة صغيرة تحتاج أسًّا: الصفر صفر.
export const pgaText = (v: number): string => {
  if (!Number.isFinite(v)) return "—";
  if (!(v > 0)) return "0.000";
  if (v >= 0.001) return v.toFixed(3);
  return "< 0.001";
};

// أي عدد يُعرض: تنسيق عشري دائمًا، ولا String() عارية قد تُخرج 1e-7.
export const numText = (v: number, digits = 2): string =>
  Number.isFinite(v) ? v.toFixed(digits) : "—";
