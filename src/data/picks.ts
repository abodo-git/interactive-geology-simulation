import type { Question } from "./content";

// كلمات السؤال بعد حذف الأدوات: مقياس تشابه بسيط يكفي لرفض سؤالين عن الشيء
// نفسه في بطاقة واحدة.
const tokens = (s: string) => new Set(s.replace(/[^\u0621-\u064A\s]/g, " ").split(/\s+/).filter((w) => w.length > 2));
const overlap = (a: Set<string>, b: Set<string>) => {
  let n = 0;
  for (const w of a) if (b.has(w)) n++;
  return n / Math.max(1, Math.min(a.size, b.size));
};

// بطاقة الخروج ثلاثة أسئلة من بنك الوحدة، ولا سؤالان عن الفكرة نفسها: بنك
// الطبقات فيه «ما الذي يولد المجال المغناطيسي؟» و«أي طبقة تولّد المجال
// المغناطيسي؟»، واختيار الأول والوسط والأخير كان يضع الاثنين في البطاقة فيقرأ
// المعلم أحدهما خطأً مطبعيًّا. الاختيار يتخطى السؤال الذي يشبه سؤالًا مختارًا.
export function pickTickets(bank: Question[]): Question[] {
  if (bank.length <= 3) return bank;
  const out: Question[] = [];
  const seen = bank.map((q) => tokens(q.q));
  for (let i = 0; i < bank.length && out.length < 3; i++) {
    const dup = out.some((p) => overlap(seen[i], tokens(p.q)) > 0.4);
    if (!dup) out.push(bank[i]);
  }
  for (let i = 0; i < bank.length && out.length < 3; i++) if (!out.includes(bank[i])) out.push(bank[i]);
  return out;
}

