import { useEffect } from "react";
import { createPortal } from "react-dom";
import { X, GraduationCap, ArrowLeft, Printer } from "lucide-react";
import { teachingNotes } from "../data/teaching";
import { CAT } from "../data/copy";

// فهرس الأخطاء الشائعة: كل أخطاء الوحدات مجموعةً في ورقة واحدة يقرأها المعلم قبل
// الحصة، بعد أن كانت تُقرأ وحدةً وحدةً فقط. العدد لا يُكتب هنا: الشارة أعلاه تجمعه
// من الملاحظات نفسها، لأن العدد المكتوب في تعليق يتقادم بصمت — كتب هذا التعليق
// «واحد وعشرون خطأً في سبع وحدات» وبقيت الجملة كذلك بعد أن صارت سبعًا وعشرين.
//
// النصّ هنا هو نفسه في بيانات الملاحظات (لا نسخة ثانية)، والرابط يقود إلى
// الملاحظة التي تحمل التصحيح والحركة. والورقة تُطبع على A4 واحدة: البوّابة
// (scripts/check-misconceptions-print.mjs) ترفض أن تتجاوز صفحة.

export default function Misconceptions({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const total = teachingNotes.reduce((n, t) => n + t.misconceptions.length, 0);
  const label = (p: string) => (CAT as Record<string, string>)[p] ?? p;
  return createPortal(
    <div className="fixed inset-0 z-[88] flex justify-start" dir="rtl" role="dialog" aria-modal="true" aria-label="الأخطاء الشائعة — كل الوحدات">
      <button aria-label="إغلاق" onClick={onClose} className="note-backdrop absolute inset-0 cursor-pointer bg-black/60 backdrop-blur-sm" />
      <aside className="note-panel mis-panel relative me-auto flex h-full w-full max-w-[560px] flex-col overflow-y-auto border-e border-white/10 bg-[#0b0e15] p-5 shadow-2xl">
        <div className="mb-3 flex items-center gap-2">
          <GraduationCap className="size-5 text-leaf" />
          <h2 className="font-display text-lg font-black text-white">الأخطاء الشائعة</h2>
          <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[11.5px] font-bold text-slate-300">{total} خطأً · {teachingNotes.length} وحدات</span>
          <button onClick={() => window.print()} className="ms-auto inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11.5px] font-bold text-slate-300 hover:bg-white/[0.08]">
            <Printer className="size-3.5" /> طباعة
          </button>
          <button onClick={onClose} aria-label="إغلاق" className="grid size-8 cursor-pointer place-items-center rounded-lg border border-white/10 text-slate-300 hover:bg-white/10">
            <X className="size-4" />
          </button>
        </div>
        <p className="mb-3 text-[12px] font-medium leading-relaxed text-slate-400">
          ما يقوله الطالب خطأً في كل وحدة، منسوبًا إلى السؤال الذي يكشفه. التصحيح والحركة الصفّية في ملاحظة الوحدة.
        </p>
        <div className="mis-mods space-y-2.5">
          {teachingNotes.map((n) => (
            <section key={n.page}>
              <div className="mb-1 flex items-center gap-2">
                <h3 className="text-[12.5px] font-black text-ember">{label(n.page)}</h3>
                <a href={`#/note/${n.page}`} className="ms-auto inline-flex items-center gap-1 rounded-md border border-leaf/25 bg-leaf/10 px-2 py-0.5 text-[11px] font-bold text-leaf hover:bg-leaf/20">
                  الملاحظة والحركة <ArrowLeft className="size-3" />
                </a>
              </div>
              <ul className="space-y-1">
                {n.misconceptions.map((w) => (
                  <li key={w.q} className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5 text-[11.5px] font-bold leading-relaxed text-slate-200">
                    «{w.says}»
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </aside>
    </div>,
    document.body,
  );
}
