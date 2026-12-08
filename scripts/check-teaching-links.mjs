// ورقة الأخطاء الشائعة تُطبع لكل وحدة من ثلاثة أزواج: سؤالٌ يقوله الطالب خطأً، وتصحيحه.
// التصحيح لا يُكتب في `teaching.ts`، بل يُسحب من بنك أسئلة الوحدة بشرط أن يكون نصّ السؤال
// مطابقًا حرفيًّا. فإذا أُعيدت صياغة سؤال في البنك وبقي في `teaching.ts` بنصّه القديم،
// طُبعت الورقة بلا تصحيح — أو بتصحيح سؤال آخر — بلا أن يفشل شيء: لا البوّابات ترى النصّ،
// ولا الأنواع تعرف أن السؤالين كانا واحدًا. هذه البوّابة تفحص ذلك الشرط وحده.
//
// ما تقيسه: أن كل خطأ شائع في الوحدات التسع يجد سؤالًا واحدًا بالضبط في بنك وحدته.
// ما لا تقيسه: صحة السؤال، ولا صحة التصحيح، ولا صحة اختيار الخطأ. تلك تُقرأ، وقد قُرئت.
import { quiz } from '../src/data/content.ts';
import { teachingNotes } from '../src/data/teaching.ts';
import { CAT } from '../src/data/copy.ts';

const plant = process.env.TEACHING_PLANT;
const notes = teachingNotes.map((n) => ({ ...n }));

if (plant === 'dangling') {
  // غرس: سؤال الخطأ الشائع الأول في أول وحدة يُزحزح حرفًا واحدًا، كما لو أُعيدت صياغة
  // سؤال البنك ولم يتبعه `teaching.ts`. البوّابة يجب أن تُخفق وتسمّي الوحدة والسؤال.
  const first = notes[0];
  notes[0] = {
    ...first,
    misconceptions: [{ ...first.misconceptions[0], q: first.misconceptions[0].q + ' ' }, ...first.misconceptions.slice(1)],
  };
}

const problems = [];
let pairs = 0;

for (const note of notes) {
  const cat = CAT[note.page];
  const bank = quiz.filter((q) => q.cat === cat);
  if (bank.length === 0) {
    problems.push(`${note.page}: لا بنك أسئلة لهذه الوحدة (CAT.${String(cat)})`);
    continue;
  }
  for (const m of note.misconceptions) {
    pairs += 1;
    const hits = bank.filter((q) => q.q === m.q);
    if (hits.length === 1) continue;
    if (hits.length === 0) {
      problems.push(`${note.page}: سؤال الخطأ الشائع لا يوجد في البنك بلفظه — «${m.q.slice(0, 60)}»`);
    } else {
      problems.push(`${note.page}: سؤال الخطأ الشائع يوجد ${hits.length} مرات في البنك — «${m.q.slice(0, 60)}»`);
    }
  }
}

if (problems.length) {
  console.error('check:teaching-links — ورقة الأخطاء الشائعة لا تجد تصحيحها في البنك');
  for (const p of problems) console.error('  ' + p);
  console.error('التصحيح يُسحب من البنك بلفظ السؤال نفسه: أصلح اللفظ في teaching.ts أو في البنك، لا تُخفِّض الفحص.');
  process.exit(1);
}

console.log(
  `check:teaching-links — كل خطأ شائع من ${pairs} في ${notes.length} وحدة يجد سؤالًا واحدًا بالضبط في بنك وحدته (مطابقة حرفية)${plant === 'dangling' ? ' (والغرس قرأ إخفاقًا)' : ''}`,
);
