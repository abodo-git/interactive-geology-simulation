import { useEffect, useMemo, useRef, useState } from "react";
import { useLanding } from "../utils/landing";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { glossary } from "../data/content";
import { ALL, CAT } from "../data/copy";
import { arCount, TERM_FORMS } from "../utils/ar";
import { teachingNotes } from "../data/teaching";

// ورقة مراجعة ورقية لكل تصنيف في الموسوعة: المصطلح وتعريفه ومثاله، تُطبع على A4.
// كل بطاقة `break-inside: avoid` فلا ينشقّ مصطلح بين صفحتين، والبوّابة تتأكّد أن
// كل بطاقة تتّسع في صفحة واحدة وأن الورقة لا تفيض عرضًا.

export default function Handout({ onClose }: { onClose: () => void }) {
  const cats = useMemo(() => [ALL, ...Array.from(new Set(glossary.map((g) => g.cat)))], []);
  const [cat, setCat] = useState<string>(ALL);
  const headRef = useRef<HTMLHeadingElement | null>(null);
  useLanding(`ورقة مراجعة — ${cat}`, headRef);
  const list = useMemo(() => (cat === ALL ? glossary : glossary.filter((g) => g.cat === cat)), [cat]);
  const today = new Date().toLocaleDateString("ar-EG-u-nu-latn", { year: "numeric", month: "long", day: "numeric" });
  // سطر المعلم على الورقة نفسها: خطأ واحد منسوب إلى سؤال في بيانات الاختبار، لا
  // نصًّا مكتوبًا لهذه الورقة. التصنيف يقود إلى وحدته، والوحدة تحمل خطأها الأوّل.
  const note = useMemo(() => {
    const page = (Object.keys(CAT) as (keyof typeof CAT)[]).find((k) => CAT[k] === cat);
    return page ? teachingNotes.find((n) => n.page === page) ?? null : null;
  }, [cat]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => {
    document.body.classList.add("ws-open");
    return () => document.body.classList.remove("ws-open");
  }, []);

  // خطّاف للبوّابة: تختار التصنيف وتقرأ ما رُسم
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__handoutSet = (c: string) => setCat(c);
    (window as unknown as Record<string, unknown>).__handoutCats = () => cats;
    return () => { delete (window as unknown as Record<string, unknown>).__handoutSet; delete (window as unknown as Record<string, unknown>).__handoutCats; };
  }, [cats]);

  return createPortal(
    <div className="handout fixed inset-0 z-[85] overflow-y-auto bg-white text-[#111]" dir="rtl">
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-white/95 px-4 py-2.5 backdrop-blur">
        <span className="text-[12px] font-black text-neutral-700">ورقة مراجعة:</span>
        <div className="flex flex-wrap items-center gap-1">
          {cats.map((c) => (
            <button key={c} onClick={() => setCat(c)}
              className={`cursor-pointer rounded-lg border px-2 py-1 text-[11.5px] font-bold ${cat === c ? "border-neutral-800 bg-neutral-900 text-white" : "border-neutral-300 text-neutral-700 hover:bg-neutral-100"}`}>
              {c}
            </button>
          ))}
        </div>
        <span className="text-[11px] font-bold text-neutral-500">{arCount(list.length, TERM_FORMS)}</span>
        <div className="ms-auto flex items-center gap-2">
          <button onClick={() => window.print()} className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-[12px] font-bold text-neutral-800 hover:bg-neutral-100">
            <Printer className="size-4" /> طباعة أو حفظ PDF
          </button>
          <button onClick={onClose} aria-label="إغلاق" className="cursor-pointer rounded-lg p-1.5 text-neutral-500 hover:bg-neutral-100">
            <X className="size-4" />
          </button>
        </div>
      </div>

      <div className="mx-auto max-w-[820px] px-6 py-6">
        <header className="mb-4 border-b-2 border-neutral-900 pb-3">
          <p className="text-[11px] font-black tracking-wide text-neutral-500">جيولاب — محاكي علوم الأرض</p>
          <h1 ref={headRef} className="mt-1 text-[24px] font-black leading-tight text-black">ورقة مراجعة: {cat}</h1>
          <div className="mt-1 flex items-center justify-between text-[12px] font-bold text-neutral-600">
            <span>{arCount(list.length, TERM_FORMS)} · التعريف والمثال مع كل مصطلح</span>
            <span>{today}</span>
          </div>
          {note && (
            <p className="note-teacher mt-2 rounded-md border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-[11.5px] font-bold leading-relaxed text-neutral-800 [break-inside:avoid]">
              <span className="text-neutral-500">ملاحظة المعلم — من الأخطاء الشائعة في هذه الوحدة: </span>
              «{note.misconceptions[0].says}»
            </p>
          )}
        </header>
        <div className="space-y-3">
          {list.map((g, i) => (
            <section key={g.t} className="handout-item rounded-lg border border-neutral-300 p-3 [break-inside:avoid]">
              <h2 className="text-[15px] font-black text-black">
                <span className="me-1.5 text-neutral-500">{i + 1}.</span>{g.t}
              </h2>
              <p className="mt-1 text-[13px] leading-relaxed text-neutral-800">{g.d}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-neutral-600"><span className="font-black text-neutral-800">مثال: </span>{g.ex}</p>
            </section>
          ))}
        </div>
        <p className="mt-4 border-t border-neutral-300 pt-2 text-[11px] font-bold text-neutral-500">
          abodo-git.github.io/interactive-geology-simulation — {cat}
        </p>
      </div>
    </div>,
    document.body,
  );
}
