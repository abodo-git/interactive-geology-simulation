// ما تُبنى منه خطة الحصة: ملاحظة الوحدة، وبنك أسئلتها، والخطأ الذي تُفتح عليه،
// وبطاقة الخروج. منفصل عن اللوحة (LessonPlan.tsx) كي تقرأه البوّابة مباشرةً:
// ما يُقاس يجب أن يكون ما يُرسم، لا نسخة ثانية منه في ملفّ الفحص.
import { quiz } from "./content.ts";
import { teachingNotes } from "./teaching.ts";
import { CAT } from "./copy.ts";
import { pickTickets } from "./picks.ts";
import type { PageId } from "../App";

export function planFor(page: PageId, mis: number | null = null) {
  const note = teachingNotes.find((n) => n.page === page);
  if (!note) return null;
  // الخطأ الذي تُفتح عليه الخطة: المسمّى من الرابط إن جاء، وإلا الأول. الفهرس
  // يُقصّ إلى المدى بدل أن يُسقط الخطة: رابط قديم لا يفتح لوحة فارغة.
  const picked = mis === null ? 0 : Math.min(Math.max(mis, 0), note.misconceptions.length - 1);
  const first = note.misconceptions[picked] ?? note.misconceptions[0];
  const bank = quiz.filter((q) => q.cat === (CAT as Record<string, string>)[page]);
  // سؤال الافتتاح لا يعود في بطاقة الخروج: ورقة فيها السؤال نفسه مرتين يقرأها
  // المعلم خطأً مطبعيًّا، وهو ما حدث في خطة كوارث (كراكاتوا في الافتتاح وفي
  // البطاقة). البطاقة ثلاثة أسئلة أخرى من البنك.
  const picks = pickTickets(bank.filter((q) => q.q !== first.q));
  return { note, bank, picks, total: bank.length, first, picked };
}
