import { useEffect, useMemo, useRef, useState } from "react";
import { useLanding } from "../utils/landing";
import { createPortal } from "react-dom";
import { X, ChevronRight, ChevronLeft, Eye } from "lucide-react";
import { quiz } from "../data/content";
import { ALL } from "../data/copy";

// عرض على الشاشة: سؤال واحد يملأ الشاشة كما يُعرض في الفصل. مفتاحان لا واحد:
// مسافة أو Enter يكشف الإجابة وشرحها، والسهم الأيمن ينتقل — والانتقال يعمل سواء
// كُشفت الإجابة أم لا، حتى يتخطّى المعلّم سؤالًا أو ينتقل بعد نقاش.
//
// كل الأسئلة يجب أن تتّسع بلا تمرير، لا عيّنة منها: السؤال الذي يفيض هو الذي
// سيُفتح أمام فصل. البوّابة (scripts/check-present.mjs) تقيس الثلاثة والثمانين.

const LETTERS = ["أ", "ب", "ج", "د"];

// الوزن 700 لا 900: عند 43px على 720p، الوزن 900 المُصنَّع (الخطّ لا يحمل وزنًا
// بهذا الثقل) يُركِّب الحروف فوق بعضها داخل الكلمة — «ما الإجراء» تُرسم كتلة واحدة.
// الإطار أظهرها وكل الأرقام كانت خضراء، فالثقل هنا قرار مقيس بالعين.

export default function Present({ onClose }: { onClose: () => void }) {
  const cats = useMemo(() => [ALL, ...Array.from(new Set(quiz.map((q) => q.cat)))], []);
  // التصنيف يصل من الرابط: صفحة الاختبار تعرف ما اختاره المعلّم، فتمرّره هنا
  // حتى لا يختار مرّتين. الرابط هو المصدر، والشرائح تكتبه من جديد عند التغيير.
  const catFromHash = (): string => {
    const m = window.location.hash.match(/^#\/present\b\??(.*)$/i);
    const c = m ? new URLSearchParams(m[1]).get("c") : null;
    return c && cats.includes(c) ? c : ALL;
  };
  const [cat, setCat] = useState<string>(catFromHash);
  const list = useMemo(() => (cat === ALL ? quiz : quiz.filter((q) => q.cat === cat)), [cat]);
  const headRef = useRef<HTMLHeadingElement | null>(null);
  useLanding(`عرض على الشاشة — ${cat}`, headRef);
  // رابط آخر إلى تصنيف آخر والشرائح مفتوحة: التصنيف يتبع الرابط
  useEffect(() => {
    const onHash = () => setCat(catFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [idx, setIdx] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const q = list[Math.min(idx, list.length - 1)];

  const goTo = (i: number) => {
    setIdx(Math.max(0, Math.min(list.length - 1, i)));
    setRevealed(false);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { onClose(); return; }
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); setRevealed(true); return; }
      if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown") { e.preventDefault(); goTo(idx + 1); return; }
      if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") { e.preventDefault(); goTo(idx - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [idx, list.length, onClose]);

  useEffect(() => {
    const want = cat === ALL ? "#/present" : `#/present?c=${encodeURIComponent(cat)}`;
    if (window.location.hash !== want) window.history.replaceState(null, "", want);
  }, [cat]);

  // خطّاف للبوّابة: تضع السؤال الذي تريده وتكشفه، ثم تقرأ الفيض من الصفحة نفسها
  useEffect(() => {
    (window as unknown as Record<string, unknown>).__presentSet = (i: number, rev: boolean) => { setIdx(i); setRevealed(!!rev); };
    (window as unknown as Record<string, unknown>).__presentCats = () => cats;
    return () => { delete (window as unknown as Record<string, unknown>).__presentSet; delete (window as unknown as Record<string, unknown>).__presentCats; };
  }, [cats]);

  if (!q) return null;

  return createPortal(
    <div className="present fixed inset-0 z-[90] flex flex-col bg-[#05070d] text-slate-100" dir="rtl">
      <div className="no-print flex flex-wrap items-center gap-2 border-b border-white/10 px-3 py-2">
        <h1 ref={headRef} className="text-[13.5px] font-black text-slate-400">عرض على الشاشة — {cat}</h1>
        <span className="text-[13.5px] font-bold text-slate-500">{idx + 1} / {list.length}</span>
        <span className="hidden text-[12.5px] font-bold text-slate-500 xl:inline">مسافة: اكشف · ← →: تنقّل</span>
        <div className="ms-auto flex flex-wrap items-center gap-1">
          {cats.map((c) => (
            <button key={c} onClick={() => { setCat(c); setIdx(0); setRevealed(false); }}
              className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-[14px] font-bold transition-colors ${cat === c ? "bg-amber-400/20 text-amber-200" : "text-slate-400 hover:bg-white/10"}`}>
              {c}
            </button>
          ))}
          <button onClick={() => goTo(idx - 1)} aria-label="السؤال السابق" className="ms-2 cursor-pointer rounded-lg p-2 text-slate-400 hover:bg-white/10"><ChevronRight className="size-5" /></button>
          <button onClick={() => setRevealed((v) => !v)} aria-label="اكشف الإجابة" className="cursor-pointer rounded-lg p-2 text-slate-400 hover:bg-white/10"><Eye className="size-5" /></button>
          <button onClick={() => goTo(idx + 1)} aria-label="السؤال التالي" className="cursor-pointer rounded-lg p-2 text-slate-400 hover:bg-white/10"><ChevronLeft className="size-5" /></button>
          <button onClick={onClose} aria-label="إغلاق العرض" className="cursor-pointer rounded-lg p-2 text-slate-400 hover:bg-white/10"><X className="size-5" /></button>
        </div>
      </div>
      {/* الجسم: الارتفاع محصور بالشاشة، والبوّابة تقيس الفيض على هذا العنصر نفسه */}
      <div className="present-body flex min-h-0 flex-1 flex-col justify-center overflow-hidden px-[3.5vw] py-[2.5vh]">
        <p className="present-q font-display font-bold leading-snug text-white" style={{ fontSize: "clamp(24px, 3.4vw, 64px)" }}>{q.q}</p>
        <div className="mt-[1.6vh] grid gap-[1.1vh]">
          {q.opts.map((o, i) => {
            const on = revealed && i === q.a;
            const dim = revealed && i !== q.a;
            return (
              <div key={i}
                className={`flex items-center gap-3 rounded-2xl border px-[1.4vw] py-[1.1vh] transition-colors ${on ? "border-emerald-400/60 bg-emerald-400/10" : dim ? "border-white/[0.06] bg-white/[0.02] opacity-45" : "border-white/10 bg-white/[0.04]"}`}>
                <span className={`grid size-[3.2vh] min-h-6 min-w-6 shrink-0 place-items-center rounded-lg text-center font-black ${on ? "bg-emerald-400/25 text-emerald-200" : "bg-white/10 text-slate-300"}`} style={{ fontSize: "clamp(14px, 1.8vw, 32px)" }}>{LETTERS[i]}</span>
                <span className="leading-snug text-slate-100" style={{ fontSize: "clamp(16px, 2.2vw, 40px)" }}>{o}</span>
              </div>
            );
          })}
        </div>
        {revealed && (
          <div className="present-why mt-[1.6vh] rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] px-[1.4vw] py-[1.2vh]">
            <p className="leading-relaxed text-amber-50/90" style={{ fontSize: "clamp(14px, 1.7vw, 30px)" }}>{q.why}</p>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
