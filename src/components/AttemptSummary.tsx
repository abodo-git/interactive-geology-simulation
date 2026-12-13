import { useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { X, ClipboardList, ArrowLeft, Printer } from "lucide-react";
import { quiz } from "../data/content";
import { teachingNotes } from "../data/teaching";

// ملخص المحاولات: ما أخطأ فيه الطلاب في محاولة واحدة، مجموعة بالوحدة، مع الخطأ
// الشائع الذي يشير إليه كل سؤال.
//
// لا حفظ جديد هنا: الاختبار نفسه يكتب الجولة في sessionStorage (ملك التبويب)،
// وهذا يقرأ منها فقط. لذلك سطر الخصوصية على الورقة صادق بالبناء لا بالوعد:
// تُغلق الصفحة فتذهب. ولا يُطبع سؤال بسؤال: بنك الأسئلة 83 سؤالًا، وقائمة
// بالأسئلة تُخطئ فيها كلها تحتاج صفحات A4 بعددها، وطولها يتغيّر بسوء المحاولة.
// فالورق: وحدة، وعدد الأخطاء فيها، والأخطاء الشائعة التي تشير إليها. والشاشة
// تحتفظ بالتفصيل سؤالًا سؤالًا لأن الشاشة بلا حدّ صفحات.

const RUN_KEY = "geo_quiz_run";
const RUN_VERSION = 1;

interface Row { q: string; cat: string; picked: number; correct: number }

export function readAttempt(): { rows: Row[] } | null {
  try {
    const raw = sessionStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || d.v !== RUN_VERSION || !Array.isArray(d.items) || !Array.isArray(d.answers) || d.items.length === 0) return null;
    const rows: Row[] = [];
    for (const a of d.answers) {
      const it = d.items[a?.i];
      const q = quiz.find((x) => x.q === it?.q);
      if (!q || !Array.isArray(it.o) || !Number.isInteger(a?.p)) continue;
      const correct = it.o.findIndex((i: number) => i === q.a);
      if (correct < 0) continue;
      rows.push({ q: q.q, cat: q.cat, picked: a.p, correct });
    }
    return rows.length ? { rows } : null;
  } catch {
    return null;
  }
}

export default function AttemptSummary({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const attempt = useMemo(readAttempt, []);

  // من نصّ السؤال إلى الخطأ المنشور الذي يكشفه: قوله، وفهرسه في ملاحظة وحدته،
  // وصفحتها. الفهرس هو ما يُفتح عليه رابط الخطة، فيُدرَّس الخطأ الذي أخطأ فيه
  // الصفّ لا الخطأ الأول في الوحدة.
  const misByQ = useMemo(() => {
    const m = new Map<string, { says: string; idx: number; page: string }>();
    for (const n of teachingNotes) n.misconceptions.forEach((w, idx) => m.set(w.q, { says: w.says, idx, page: n.page }));
    return m;
  }, []);

  const missed = attempt ? attempt.rows.filter((r) => r.picked !== r.correct) : [];
  const total = attempt ? attempt.rows.length : 0;
  const correct = total - missed.length;

  const modules = useMemo(() => {
    const out: { cat: string; missed: number; total: number; says: string[]; plan: { page: string; mis: number } | null }[] = [];
    for (const r of attempt?.rows ?? []) {
      let m = out.find((x) => x.cat === r.cat);
      if (!m) { m = { cat: r.cat, missed: 0, total: 0, says: [], plan: null }; out.push(m); }
      m.total++;
      if (r.picked !== r.correct) {
        m.missed++;
        const w = misByQ.get(r.q);
        if (w) {
          if (!m.says.includes(w.says)) m.says.push(w.says);
          // الرابط يحمل أصغر فهرس خطأ أخطأ فيه الصفّ، لا أول سؤال خاطئ في
          // ترتيب الجولة: ترتيب الجولة يُخلط في كل محاولة، فالخطأ المختار كان
          // يتغيّر بين محاولتين متطابقتين. أصغر فهرس ثابت لا يعتمد على الخلط.
          if (!m.plan || (w.page === m.plan.page && w.idx < m.plan.mis)) m.plan = { page: w.page, mis: w.idx };
        }
      }
    }
    return out.filter((m) => m.missed > 0);
  }, [attempt, misByQ]);

  return createPortal(
    <div className="fixed inset-0 z-[88] flex justify-start" dir="rtl" role="dialog" aria-modal="true" aria-label="ملخص المحاولات">
      <button aria-label="إغلاق" onClick={onClose} className="note-backdrop absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm" />
      {/* الارتفاع بقدر ما يحمله: لوحة تملأ الشاشة وفيها سطر واحد تُقرأ عطبَ عرض،
            لا لوحة. تمتدّ كاملة حين تحمل محاولة كاملة، وتلتصق بمحتواها حين لا تحمل
            شيئًا. (الطباعة تُقاس على المسار الممتلئ، فلم يتغيّر ما تقيسه البوّابة.) */}
        <aside className={`note-panel summary-panel relative me-auto flex w-full max-w-[600px] flex-col overflow-y-auto border-e border-white/10 bg-[#0b0e15] p-5 shadow-2xl max-h-full ${attempt ? "h-full" : "h-auto self-start"}`}>
        <div className="mb-2 flex items-center gap-2">
          <ClipboardList className="size-5 text-ember" />
          <h2 className="font-display text-lg font-black text-white">ملخص المحاولات</h2>
          {attempt && (
            <button onClick={() => window.print()} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11.5px] font-bold text-slate-300 hover:bg-white/[0.08]">
              <Printer className="size-3.5" /> طباعة
            </button>
          )}
          <button onClick={onClose} aria-label="إغلاق الملخص" className="ms-auto grid size-8 cursor-pointer place-items-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10">
            <X className="size-4" />
          </button>
        </div>

        {!attempt ? (
          // الحالة الفارغة كانت طريقًا مسدودًا: جملة تقول «ابدأ الاختبار، ثم عُد
          // إلى هنا» ولا زرّ يبدأه، وزرّ طباعة يطبع ورقة بيضاء. تُقرأ على 360x780
          // لوحةً سوداء تملأ الشاشة بسطر واحد. فالجملة تبقى، ويُعطى الفعل الذي
          // تسمّيه، ويُخفى ما لا يعمل.
          <div className="space-y-3">
            <p className="text-[13px] font-medium leading-relaxed text-slate-300">لا محاولة في هذه الصفحة بعد. ابدأ الاختبار، ثم عُد إلى هنا.</p>
            <a
              href="#/quiz"
              onClick={onClose}
              className="flex w-fit items-center gap-2 rounded-xl border border-ember/25 bg-ember/[0.06] px-3 py-2 text-[12.5px] font-bold text-ember hover:bg-ember/15"
            >
              <ArrowLeft className="size-4" /> ابدأ الاختبار
            </a>
          </div>
        ) : (
          <>
            <p className="mb-1 text-[12.5px] font-bold text-slate-200">أجبت بشكل صحيح على {correct} من {total}، وأخطأت في {missed.length}.</p>
            <p className="mb-3 text-[11.5px] font-medium leading-relaxed text-slate-400">
              ورقة عمل للحصة القادمة: تبقى في هذه الصفحة، وتذهب حين تغلقها. لا تُرسل ولا تُحفظ في أي مكان.
            </p>

            {modules.length > 0 && (
              // المقامات لا تجمع إلى حجم المحاولة، لأن الوحدات التي لم يُخطئ فيها
              // الطالب لا تُعرض. السطر يقول ذلك بدل أن يترك القارئ يجمع ويشكّ.
              <p className="mb-2 text-[11px] font-medium leading-relaxed muted-ink">تُعرض الوحدات التي فيها أخطاء فقط؛ والوحدات التي أُجيب عنها كلها صحيحة لا تُعرض.</p>
            )}
            {modules.length === 0 ? (
              <p className="text-[12.5px] font-bold text-leaf">لا أخطاء في هذه المحاولة. لا شيء لمراجعته.</p>
            ) : (
              <div className="summary-mods space-y-2">
                {modules.map((m) => (
                  <section key={m.cat} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                    {/* شكل الصفّ لا يتغيّر بعدد الأرقام: الشارة لا تُكسر أبدًا
                        (nowrap shrink-0) والروابط لا تُكسر داخل عنوانها، فإن ضاق
                        الصفّ نزلت الروابط وحدةً إلى سطرها. كان الصفّ سطرًا واحدًا
                        يتقاسمه الشارة والروابط، فـ«10» تُكسر و«14» لا، في صفّين
                        من قائمة واحدة بثلاثة أشكال. */}
                    <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <h3 className="text-[12.5px] font-black text-white">{m.cat}</h3>
                      <span className="shrink-0 whitespace-nowrap rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[11px] font-black text-rose-300">أخطأت في {m.missed} من {m.total}</span>
                      <span className="ms-auto flex shrink-0 basis-full items-center gap-2 whitespace-nowrap sm:basis-auto">
                        {m.plan && (
                          <a href={`#/plan/${m.plan.page}?m=${m.plan.mis}`} onClick={onClose} className="text-[11px] font-bold text-wave hover:underline">خطة الحصة</a>
                        )}
                        {m.plan && (
                          <a href={`#/note/${m.plan.page}`} onClick={onClose} className="text-[11px] font-bold text-leaf hover:underline">ملاحظة الوحدة</a>
                        )}
                      </span>
                    </div>
                    {m.says.length > 0 ? (
                      <ul className="space-y-1">
                        {m.says.map((s) => <li key={s} className="text-[11.5px] font-bold leading-relaxed text-slate-300">«{s}»</li>)}
                      </ul>
                    ) : (
                      <p className="text-[11px] font-medium leading-relaxed text-slate-500">أسئلة غير منسوبة إلى خطأ شائع منشور؛ راجعها في الاختبار.</p>
                    )}
                  </section>
                ))}
              </div>
            )}

            {/* التفصيل سؤالًا سؤالًا: على الشاشة فقط، ولا يُطبع. */}
            {missed.length > 0 && (
              <div className="summary-detail mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                <h3 className="mb-1 text-[12px] font-black text-slate-300">الأسئلة التي أخطأت فيها ({missed.length})</h3>
                <ol className="space-y-1 text-[11.5px] font-medium leading-relaxed text-slate-400">
                  {missed.map((r, i) => (
                    <li key={`${r.q}-${i}`}><span className="text-rose-300">{i + 1}. </span>{r.q}</li>
                  ))}
                </ol>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <a href="#/quiz" onClick={onClose} className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] font-bold text-slate-300 hover:bg-white/[0.08]">
                <ArrowLeft className="size-3.5" /> عُد إلى الاختبار
              </a>
            </div>
          </>
        )}
      </aside>
    </div>,
    document.body,
  );
}
