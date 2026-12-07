import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X, CalendarClock, ArrowLeft, Printer } from "lucide-react";
import { quiz } from "../data/content";
import { pickTickets } from "../data/picks";
import { teachingNotes } from "../data/teaching";
import type { PageId } from "../App";
import { CAT } from "../data/copy";

// خطة الحصة: صفحة واحدة لكل وحدة، خمس وأربعون دقيقة.
//
// لا نصّ جديد هنا. الخطة تركيب من أربعة أشياء موجودة ومُتحقَّق منها في ملاحظة
// الوحدة: السؤال الذي يكشف الخطأ الشائع (من بنك الاختبار بنصّه)، والحركة الصفّية
// التي تسمّي مقبضًا في الوحدة، وسؤال التحقّق، ثم بطاقة خروج من أسئلة الوحدة
// نفسها. التوقيت هو الإضافة الوحيدة، وهو قرار تدريس لا يُقاس ببوّابة.
//
// والورقة تُطبع على A4 واحدة: البوّابة تعدّ صفحات PDF لا ارتفاعًا محسوبًا.

export function planFor(page: PageId) {
  const note = teachingNotes.find((n) => n.page === page);
  if (!note) return null;
  const bank = quiz.filter((q) => q.cat === (CAT as Record<string, string>)[page]);
  const picks = pickTickets(bank);
  return { note, bank, picks, total: bank.length };
}

// عدد الأسئلة كما يُكتب في العربية: 3–10 جمع (8 أسئلة)، و11 فأكثر مفرد منصوب
// (14 سؤالًا). «8 سؤالًا» خطأ نحوي لا تمسكه قائمة الكلمات، لأن كل كلمة فيه
// صحيحة — وهذا حدّ بوّابة الكلمات نفسه، مكتوبًا هنا كي لا يُنسى.
function bankCount(n: number): string {
  if (n === 1) return "سؤال واحد";
  if (n === 2) return "سؤالان";
  if (n <= 10) return `${n} أسئلة`;
  return `${n} سؤالًا`;
}

// مجموع الفترات يُحسب من الفترات نفسها، لا يُكتب بخط اليد: ترويسة تقول 45
// وفترات تجمع 40 عيب يلتقطه المعلم في عشر ثوانٍ، ويُكلّف ثقة كل رقم آخر على
// الورقة. والبوّابة تجمع المرسوم وتقارنه بالترويسة (check:plan-print).
const BLOCKS = [
  { title: "ابدأ بالسؤال", hint: "اسأل قبل أن تشرح، واكتب الإجابات على السبورة كما قالها الطلاب." },
  { title: "حركة في الصف", hint: "شغّل الوحدة ونفّذ الحركة بمقابضها المسمّاة." },
  { title: "سؤال التحقّق", hint: "اسأله بعد الحركة لا قبلها: هو يقيس ما تغيّر." },
  { title: "بطاقة خروج", hint: "ثلاثة أسئلة من بنك الوحدة، تُجمع عند الباب." },
];

// أطوال الحصص، وقاعدة توزيع الوقت عليها.
//
// القاعدة مكتوبة لا محسوبة بالنسبة: التوزيع النسبي يقتطع من «حركة في الصف» —
// وهي سبب وجود الحصة — كلما قصُر الوقت، فتصير حصة الأربعين شرحًا بلا حركة.
// فالترتيب صريح:
//   عند التقصير: الافتتاح أولًا (5→3)، ثم بطاقة الخروج (10→6)، ثم سؤال
//   التحقّق (10→5)، والحركة آخر ما يُمسّ (20→15 ولا تنزل تحته).
//   عند الزيادة: الحركة أولًا (20→25)، ثم سؤال التحقّق (10→12)، ثم بطاقة
//   الخروج (10→12)، ثم الافتتاح (5→6).
// فحصة الأربعين: 3 + 20 + 10 + 7 = 40، والحركة كاملة. وحصة الخمسين:
// 5 + 25 + 10 + 10 = 50. والحصة القصيرة لا تُموَّل من الحركة أبدًا.
export const PERIODS = [40, 45, 50] as const;
export type Period = (typeof PERIODS)[number];
const BASE = [5, 20, 10, 10];
const MIN = [3, 15, 5, 6];
const MAX = [6, 25, 12, 12];
const SHRINK = [0, 3, 2, 1]; // الافتتاح، بطاقة الخروج، التحقّق، الحركة
const GROW = [1, 2, 3, 0]; // الحركة، التحقّق، بطاقة الخروج، الافتتاح

export function planTimes(total: number): number[] {
  const t = [...BASE];
  let d = total - BASE.reduce((a, b) => a + b, 0);
  const order = d < 0 ? SHRINK : GROW;
  while (d !== 0) {
    let moved = false;
    for (const i of order) {
      if (d < 0 && t[i] > MIN[i]) { const k = Math.min(-d, t[i] - MIN[i]); t[i] -= k; d += k; moved = true; }
      else if (d > 0 && t[i] < MAX[i]) { const k = Math.min(d, MAX[i] - t[i]); t[i] += k; d -= k; moved = true; }
      if (d === 0) break;
    }
    if (!moved) break;
  }
  return t;
}

export const PLAN_TOTAL = planTimes(45).reduce((n, m) => n + m, 0);

function PlanList({ onClose }: { onClose: () => void }) {
  return createPortal(
    <div className="fixed inset-0 z-[88] flex justify-start" dir="rtl" role="dialog" aria-modal="true" aria-label="خطة حصة — اختر وحدة">
      <button aria-label="إغلاق" onClick={onClose} className="note-backdrop absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm" />
      <aside className="note-panel relative me-auto flex h-full w-full max-w-[520px] flex-col overflow-y-auto border-e border-white/10 bg-[#0b0e15] p-5 shadow-2xl">
        <div className="mb-4 flex items-center gap-2">
          <CalendarClock className="size-5 text-wave" />
          <h2 className="font-display text-lg font-black text-white">خطة حصة</h2>
          <button onClick={onClose} aria-label="إغلاق" className="ms-auto grid size-8 cursor-pointer place-items-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10">
            <X className="size-4" />
          </button>
        </div>
        <p className="mb-3 text-[12.5px] font-medium leading-relaxed text-slate-400">{PLAN_TOTAL} دقيقة لكل وحدة (أو 40 أو 50، تختارها داخل الخطة)، من ملاحظتها: خطأ شائع، وحركة، وسؤال تحقّق، وبطاقة خروج. اختر وحدة:</p>
        <ul className="space-y-2">
          {teachingNotes.map((n) => (
            <li key={n.page}>
              <a href={`#/plan/${n.page}`} className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-[13px] font-bold text-slate-200 hover:bg-white/[0.07]">
                <CalendarClock className="size-4 text-wave" />
                {(CAT as Record<string, string>)[n.page] ?? n.page}
                <span className="ms-auto text-[11.5px] font-bold text-slate-500">40 · 45 · 50 دقيقة</span>
              </a>
            </li>
          ))}
        </ul>
      </aside>
    </div>,
    document.body,
  );
}

export default function LessonPlan({ page, mis = null, period: periodProp = null, onClose }: { page: PageId | "list"; mis?: number | null; period?: number | null; onClose: () => void }) {
  const data = page === "list" ? null : planFor(page);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const title = useMemo(() => (page === "list" ? "" : (CAT as Record<string, string>)[page] ?? page), [page]);
  // طول الحصة: يُقرأ من الرابط (p=40) وإلا 45. التغيير في اللوحة لا يغيّر
  // الرابط: المعلم يجرّب الأطوال قبل الطباعة، والرابط يبقى ما فتحه.
  const [period, setPeriod] = useState<number>(() => (periodProp !== null && (PERIODS as readonly number[]).includes(periodProp) ? periodProp : 45));
  // الرابط يقود اللوحة: تغيير p في الهاش يعيد الطول، والاختيار بالزرّ لا
  // يغيّر الرابط فلا يُعاد ضبطه من تحته.
  useEffect(() => { if (periodProp !== null) setPeriod(periodProp); }, [periodProp]);
  const times = useMemo(() => planTimes(period), [period]);
  const sum = times.reduce((n, m) => n + m, 0);
  if (page === "list") return <PlanList onClose={onClose} />;
  if (!data) return null;
  const { note, picks, total } = data;
  // الخطأ الذي تُفتح عليه الخطة: المسمّى من ملخص المحاولات إن جاء، وإلا الأول.
  // الفهرس يُقصّ إلى المدى بدل أن يُسقط الخطة: رابط قديم لا يفتح لوحة فارغة.
  const picked = mis === null ? 0 : Math.min(Math.max(mis, 0), note.misconceptions.length - 1);
  const first = note.misconceptions[picked] ?? note.misconceptions[0];
  return createPortal(
    <div className="fixed inset-0 z-[88] flex justify-start" dir="rtl" role="dialog" aria-modal="true" aria-label={`خطة حصة — ${title}`}>
      <button aria-label="إغلاق" onClick={onClose} className="note-backdrop absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm" />
      <aside className="note-panel plan-panel relative me-auto flex h-full w-full max-w-[600px] flex-col overflow-y-auto border-e border-white/10 bg-[#0b0e15] p-5 shadow-2xl">
        <div className="mb-2 flex items-center gap-2">
          <CalendarClock className="size-5 text-wave" />
          <h2 className="font-display text-lg font-black text-white">خطة حصة: {title}</h2>
          <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11.5px] font-bold text-slate-300">{sum} دقيقة</span>
          <span className="flex items-center gap-1">
            {PERIODS.map((p) => (
              <button key={p} onClick={() => setPeriod(p)} aria-pressed={p === period} aria-label={`حصة ${p} دقيقة`}
                className={`cursor-pointer rounded-md px-1.5 py-0.5 text-[11px] font-black ${p === period ? "bg-wave/20 text-wave" : "bg-white/[0.04] text-slate-400 hover:bg-white/[0.08]"}`}>
                {p}
              </button>
            ))}
          </span>
          <button onClick={onClose} aria-label="إغلاق الخطة" className="ms-auto grid size-8 cursor-pointer place-items-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10">
            <X className="size-4" />
          </button>
        </div>
        <p className="mb-3 text-[12px] font-medium leading-relaxed text-slate-400">
          من ملاحظة الوحدة: خطأ واحد شائع، وحركة صفّية، وسؤال تحقّق، وبطاقة خروج من أسئلة الوحدة ({bankCount(total)} في بنكها).
        </p>
        {mis !== null && (
          <p className="mb-2 text-[11.5px] font-bold leading-relaxed text-leaf">
            الخطأ المختار من ملخص المحاولات: الخطأ الذي أخطأ فيه الصفّ في هذه الوحدة.
          </p>
        )}

        <section className="mb-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
          <div className="mb-1 flex items-center gap-2">
            <span className="rounded-md bg-wave/15 px-1.5 py-0.5 text-[11px] font-black text-wave">{times[0]} دقائق</span>
            <h3 className="text-[12.5px] font-black text-white">{BLOCKS[0].title}</h3>
          </div>
          <p className="text-[12px] font-bold leading-relaxed text-slate-200">{first.q}</p>
          <p className="mt-1 text-[11.5px] font-medium leading-relaxed text-slate-400">
            <span className="text-rose-300">ما ستسمعه: </span>«{first.says}»
          </p>
          <p className="mt-1 text-[11px] font-medium leading-relaxed text-slate-500">{BLOCKS[0].hint}</p>
        </section>

        <section className="mb-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
          <div className="mb-1 flex items-center gap-2">
            <span className="rounded-md bg-wave/15 px-1.5 py-0.5 text-[11px] font-black text-wave">{times[1]} دقيقة</span>
            <h3 className="text-[12.5px] font-black text-white">{BLOCKS[1].title}</h3>
          </div>
          <p className="text-[12px] font-medium leading-relaxed text-slate-200">{note.move}</p>
        </section>

        <section className="mb-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
          <div className="mb-1 flex items-center gap-2">
            <span className="rounded-md bg-wave/15 px-1.5 py-0.5 text-[11px] font-black text-wave">{times[2]} دقائق</span>
            <h3 className="text-[12.5px] font-black text-white">{BLOCKS[2].title}</h3>
          </div>
          <p className="text-[12px] font-medium leading-relaxed text-slate-200">{note.check}</p>
        </section>

        <section className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
          <div className="mb-1 flex items-center gap-2">
            <span className="rounded-md bg-wave/15 px-1.5 py-0.5 text-[11px] font-black text-wave">{times[3]} دقائق</span>
            <h3 className="text-[12.5px] font-black text-white">{BLOCKS[3].title}</h3>
          </div>
          <ol dir="rtl" className="space-y-1 text-[11.5px] font-bold leading-relaxed text-slate-200">
            {picks.map((q, i) => <li key={q.q}><span className="text-wave">{i + 1}. </span>{q.q}</li>)}
          </ol>
        </section>

        <section className="mt-2.5 rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
          <h3 className="mb-1 text-[12.5px] font-black text-white">مفتاح بطاقة الخروج</h3>
          <ol className="space-y-1 text-[11.5px] font-medium leading-relaxed text-slate-300">
            {picks.map((q, i) => (
              <li key={q.q}>
                <span className="font-black text-leaf">{i + 1}. {q.opts[q.a]}</span>
                <span className="text-slate-400"> — {q.why}</span>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <a href={`#/${page}`} onClick={onClose} className="inline-flex items-center gap-1.5 rounded-lg border border-leaf/30 bg-leaf/10 px-3 py-1.5 text-[12px] font-bold text-leaf hover:bg-leaf/20">
            <ArrowLeft className="size-3.5" /> افتح الوحدة
          </a>
          <a href={`#/note/${page}`} onClick={onClose} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] font-bold text-slate-300 hover:bg-white/[0.08]">
            <ArrowLeft className="size-3.5" /> ملاحظة الوحدة
          </a>
          <button onClick={() => window.print()} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] font-bold text-slate-300 hover:bg-white/[0.08]">
            <Printer className="size-3.5" /> طباعة الخطة
          </button>
        </div>
      </aside>
    </div>,
    document.body,
  );
}
