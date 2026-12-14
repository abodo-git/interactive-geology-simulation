/**
 * صياغة العدد مع المعدود حسب قواعد العربية:
 * 0 → «لا أسئلة»، 1 → «سؤال واحد»، 2 → «سؤالان»،
 * 3-10 → جمع («5 أسئلة»)، 11-99 → مفرد منصوب («11 سؤالًا»)، 100+ → مفرد («100 سؤال»)
 */
export interface CountForms {
  /** المعدود مفرداً مرفوعاً: سؤال */
  plain: string;
  /** المثنى: سؤالان */
  two: string;
  /** جمع 3-10: أسئلة */
  few: string;
  /** مفرد منصوب 11-99: سؤالًا */
  many: string;
}

export function arCount(n: number, f: CountForms): string {
  const abs = Math.abs(n);
  const mod = abs % 100;
  if (abs === 0) return `لا ${f.few}`;
  if (abs === 1) return `${f.plain} واحد`;
  if (abs === 2) return f.two;
  if (mod >= 3 && mod <= 10) return `${n} ${f.few}`;
  if (mod >= 11 && mod <= 99) return `${n} ${f.many}`;
  return `${n} ${f.plain}`;
}

export const QUESTION_FORMS: CountForms = { plain: "سؤال", two: "سؤالان", few: "أسئلة", many: "سؤالًا" };
export const TERM_FORMS: CountForms = { plain: "مصطلح", two: "مصطلحان", few: "مصطلحات", many: "مصطلحًا" };
export const DISASTER_FORMS: CountForms = { plain: "كارثة", two: "كارثتان", few: "كوارث", many: "كارثة" };
// الأخطاء الشائعة: 1 خطأ واحد · 2 خطآن · 3-10 أخطاء · 11+ خطأًا · 100 خطأ
export const MISCONCEPTION_FORMS: CountForms = { plain: "خطأ", two: "خطآن", few: "أخطاء", many: "خطأً" };

/**
 * الصيغة المعرّفة: المعدود معرّفًا والعدد بعده — «المحطات الثلاث»، «الأسئلة الثلاثة».
 * العدد 3-10 يأخذ صيغته المعرّفة بحسب جنس **المفرد** (محطة ← الثلاث، سؤال ← الثلاثة)،
 * و1 «المحطة الواحدة»، و2 المثنى «المحطتان»، وما فوق 10 يبقى بالرقم «المحطات 11».
 */
export interface DefCountForms extends CountForms {
  /** جنس المفرد لا الجمع: محطة مؤنّثة، سؤال مذكّر */
  gender: "m" | "f";
  /** المعدود معرّفًا جمعًا: المحطات */
  defFew: string;
  /** المعدود معرّفًا مفردًا: المحطة */
  defPlain: string;
  /** المثنى معرّفًا: المحطتان */
  defTwo: string;
}

const DEF_NUM: Record<number, { m: string; f: string }> = {
  3: { m: "الثلاثة", f: "الثلاث" },
  4: { m: "الأربعة", f: "الأربع" },
  5: { m: "الخمسة", f: "الخمس" },
  6: { m: "الستة", f: "الست" },
  7: { m: "السبعة", f: "السبع" },
  8: { m: "الثمانية", f: "الثمان" },
  9: { m: "التسعة", f: "التسع" },
  10: { m: "العشرة", f: "العشر" },
};

export function arDefCount(n: number, f: DefCountForms): string {
  const abs = Math.abs(n);
  if (abs === 0) return `لا ${f.defFew}`;
  if (abs === 1) return `${f.defPlain} ${f.gender === "m" ? "الواحد" : "الواحدة"}`;
  if (abs === 2) return f.defTwo;
  // القاعدة تتبع آخر رقمين: 103 ← الثلاث
  const word = DEF_NUM[abs % 100];
  if (word) return `${f.defFew} ${word[f.gender]}`;
  return `${f.defFew} ${n}`;
}

const INDEF_NUM: Record<number, { m: string; f: string }> = {
  3: { m: "ثلاثة", f: "ثلاث" },
  4: { m: "أربعة", f: "أربع" },
  5: { m: "خمسة", f: "خمس" },
  6: { m: "ستة", f: "ست" },
  7: { m: "سبعة", f: "سبع" },
  8: { m: "ثمانية", f: "ثمان" },
  9: { m: "تسعة", f: "تسع" },
  10: { m: "عشرة", f: "عشر" },
};

/**
 * العدد غير المعرّف بكلمة: 3–10 تُكتب كلمةً («ثلاث محطات»)، وما عداها بالرقم
 * («11 محطة»). الغرض نفسه: العدد يُشتقّ من طول القائمة لا يُكتب في الجملة.
 */
export function arCountWord(n: number, f: DefCountForms): string {
  const abs = Math.abs(n);
  if (abs === 1) return f.plain;
  if (abs === 2) return f.two;
  const w = INDEF_NUM[abs % 100];
  if (w) return `${w[f.gender]} ${f.few}`;
  return `${n} ${f.many}`;
}
