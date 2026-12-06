// حالة العرض بين الرجوع والذهاب. فئتان، ولكلٍّ مكانها:
//
// 1) الاختيار القابل للمشاركة (صفيحة، طبقة، حقبة) يذهب في الرابط: #/plates?p=pacific
//    رابط إلى صفيحة يرسله المعلّم إلى صفّه. وهو يُكتب بـreplaceState لا pushState:
//    لو صار الاختيار مدخلاً في السجلّ لمشى زر الخلف بين الصفائح بدل أن يغادر الصفحة.
//    لا يدخل الرابط حالة عمل (إجابات، درجة، سلسلة) ولا موضع منزلق أثناء السحب.
// 2) العمل المتراكم وإعدادات المختبر تذهب في sessionStorage (الجولة ملك التبويب)،
//    بنسخة مكتوبة مع الحالة: ما لا يطابق يُسقط ولا يُستعاد نصف مفهوم.

/** قيمة معامل من الرابط، أو null. القيمة نفسها لا تُصدَّق: على المستدعي أن يتحقق منها بقائمته. */
export function readParam(name: string): string | null {
  const h = window.location.hash;
  const q = h.indexOf("?");
  if (q < 0) return null;
  return new URLSearchParams(h.slice(q + 1)).get(name);
}

/** يكتب معاملًا (أو يزيله إن كانت القيمة null) ويحفظ بقية المعاملات والصفحة، بلا مدخل جديد في السجلّ. */
export function writeParam(name: string, value: string | null): void {
  const h = window.location.hash;
  const q = h.indexOf("?");
  const base = q < 0 ? h : h.slice(0, q);
  const params = new URLSearchParams(q < 0 ? "" : h.slice(q + 1));
  if (value === null) params.delete(name); else params.set(name, value);
  const qs = params.toString();
  const target = qs ? `${base}?${qs}` : base;
  if (target !== h) window.history.replaceState(null, "", target);
}

const VERSION = 1;

export function saveTab(key: string, state: unknown): void {
  try { sessionStorage.setItem(`geo_${key}`, JSON.stringify({ v: VERSION, s: state })); } catch { /* لا شيء */ }
}

/** يقرأ الحالة المحفوظة ويمرّرها إلى validate؛ أي نسخة أو شكل لا يطابق يعيد null. */
export function loadTab<T>(key: string, validate: (s: unknown) => T | null): T | null {
  try {
    const raw = sessionStorage.getItem(`geo_${key}`);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || d.v !== VERSION) return null;
    return validate(d.s);
  } catch {
    return null;
  }
}
