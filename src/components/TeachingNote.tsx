import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X, GraduationCap, MousePointerClick, HelpCircle, ArrowLeft } from "lucide-react";
import { quiz } from "../data/content";
import { teachingNotes } from "../data/teaching";
import type { PageId } from "../App";
import { CAT } from "../data/copy";

// ملاحظة المعلم: ما يخطئ فيه الطلاب في هذه الوحدة، وماذا يفعل المعلم حياله.
// التصحيح المعروض ليس نصًّا جديدًا: هو شرح السؤال نفسه من بيانات الاختبار،
// فيبقى الاثنان شيئًا واحدًا. والحركة تسمّي مقبضًا في الوحدة، لا الموضوع.

export function noteFor(page: PageId) {
  return teachingNotes.find((n) => n.page === page) ?? null;
}

export default function TeachingNote({ page, onClose }: { page: PageId; onClose: () => void }) {
  const note = noteFor(page);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!note) return null;
  const title = (CAT as Record<string, string>)[page] ?? page;
  return createPortal(
    <div className="fixed inset-0 z-[88] flex justify-start" dir="rtl" role="dialog" aria-modal="true" aria-label={`ملاحظة المعلم — ${title}`}>
      <button aria-label="إغلاق" onClick={onClose} className="absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm" />
      <aside className="note-panel relative me-auto flex h-full w-full max-w-[520px] flex-col overflow-y-auto border-e border-white/10 bg-[#0b0e15] p-5 shadow-2xl">
        <div className="mb-4 flex items-center gap-2">
          <GraduationCap className="size-5 text-leaf" />
          <h2 className="font-display text-lg font-black text-white">ملاحظة المعلم</h2>
          <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11.5px] font-bold text-slate-300">{title}</span>
          <button onClick={onClose} aria-label="إغلاق الملاحظة" className="ms-auto grid size-8 cursor-pointer place-items-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10">
            <X className="size-4" />
          </button>
        </div>

        <h3 className="mb-2 text-[13px] font-black text-ember">ما يخطئ فيه الطلاب</h3>
        <ul className="space-y-2.5">
          {note.misconceptions.map((w) => {
            const item = quiz.find((q) => q.q === w.q);
            return (
              <li key={w.q} className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
                <p className="text-[13px] font-bold leading-relaxed text-slate-200">
                  <span className="text-rose-300">يقول الطالب: </span>{w.says}
                </p>
                <p className="mt-1.5 text-[12.5px] font-medium leading-relaxed text-slate-400">
                  <span className="text-leaf">والصحيح: </span>{item ? item.why : ""}
                </p>
              </li>
            );
          })}
        </ul>

        <h3 className="mt-4 mb-2 flex items-center gap-1.5 text-[13px] font-black text-ember">
          <MousePointerClick className="size-4" /> حركة في الصف
        </h3>
        <p className="text-[13px] font-medium leading-relaxed text-slate-300">{note.move}</p>

        <h3 className="mt-4 mb-2 flex items-center gap-1.5 text-[13px] font-black text-ember">
          <HelpCircle className="size-4" /> سؤال تختبر به الفهم
        </h3>
        <p className="text-[13px] font-medium leading-relaxed text-slate-300">{note.check}</p>

        <a href="#/quiz" onClick={onClose} className="mt-5 inline-flex items-center gap-1.5 self-start rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] font-bold text-slate-300 hover:bg-white/[0.08]">
          <ArrowLeft className="size-3.5" /> افتح الاختبار
        </a>
      </aside>
    </div>,
    document.body,
  );
}
