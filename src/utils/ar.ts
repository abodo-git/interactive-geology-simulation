/**
 * صياغة العدد مع المعدود حسب قواعد العربية:
 * 0 → «لا أسئلة»، 1 → «سؤال واحد»، 2 → «سؤالان»،
 * 3-10 → جمع («5 أسئلة»)، 11-99 → مفرد منصوب («11 سؤالاً»)، 100+ → مفرد («100 سؤال»)
 */
export interface CountForms {
  /** المعدود مفرداً مرفوعاً: سؤال */
  plain: string;
  /** المثنى: سؤالان */
  two: string;
  /** جمع 3-10: أسئلة */
  few: string;
  /** مفرد منصوب 11-99: سؤالاً */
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

export const QUESTION_FORMS: CountForms = { plain: "سؤال", two: "سؤالان", few: "أسئلة", many: "سؤالاً" };
export const TERM_FORMS: CountForms = { plain: "مصطلح", two: "مصطلحان", few: "مصطلحات", many: "مصطلحاً" };
export const DISASTER_FORMS: CountForms = { plain: "كارثة", two: "كارثتان", few: "كوارث", many: "كارثة" };
// الأخطاء الشائعة: 1 خطأ واحد · 2 خطآن · 3-10 أخطاء · 11+ خطأًا · 100 خطأ
export const MISCONCEPTION_FORMS: CountForms = { plain: "خطأ", two: "خطآن", few: "أخطاء", many: "خطأًا" };
