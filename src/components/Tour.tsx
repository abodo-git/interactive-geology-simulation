import { SECTION } from "../data/copy.ts";
import { useEffect, useState } from "react";
import { Compass, ArrowLeft, ArrowRight, X, Check } from "lucide-react";
import type { PageId } from "../App";
import { blip } from "../audio";

interface Step { page: PageId; title: string; text: string }

const STEPS: Step[] = [
  { page: "home", title: "مرحباً في جيولاب", text: "محاكي علوم الأرض: كل وحدة هنا نموذج حقيقي تتحكم فيه بنفسك — لا فيديو ولا صور ثابتة. الجولة تأخذك في ست محطات، دقيقة واحدة." },
  { page: "layers", title: SECTION.layers, text: "كرة مقطّعة تكشف القشرة والوشاح والنواة. اسحب مؤشر التفكيك لترى الطبقات تنفصل، وراقب الحرارة والضغط عند كل عمق." },
  { page: "quake", title: SECTION.quakeSim, text: "اختر نوع الفالق وقوة الزلزال ثم أطلقها: المباني تتشقق وتسقط بحسب القوة، والسيزموجراف يرسم الموجات لحظياً." },
  { page: "volcano", title: "مختبر البراكين", text: "نسبة السيليكا وضغط الغاز يحددان كل شيء: حمم سائلة تتدفق بهدوء، أو انفجار يقذف الرماد والقنابل البركانية." },
  { page: "waves", title: "مختبر الموجات", text: "ثلاث محطات رصد تعطيك فارق الزمن بين موجتي P وS. ارسم الدوائر بنفسك حتى تتقاطع — هكذا تحدد الشبكات موقع المركز السطحي." },
  { page: "quiz", title: "اختبر نفسك", text: "أسئلة مع شرح فوري لكل إجابة. وأنت في أي صفحة، زر المستشار الجيولوجي في الأسفل يجيب عن أسئلتك." },
];

export default function Tour({ go, onClose }: { go: (p: PageId) => void; onClose: () => void }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];

  useEffect(() => {
    go(step.page);
  }, [i, step.page, go]);

  // Escape يُنهي الجولة: البطاقة تغطي الصفحة، ومن فتحها بلوحة المفاتيح يجب أن
  // يخرج منها بالمفتاح نفسه الذي يخرجه من كل شيء آخر. كان الإغلاق بالزرّ وحده.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const next = () => {
    if (i === STEPS.length - 1) { blip(880); onClose(); return; }
    blip(600);
    setI((n) => n + 1);
  };
  const prev = () => { if (i > 0) { blip(480); setI((n) => n - 1); } };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[84px] z-[60] flex justify-center px-3 md:bottom-6" role="dialog" aria-live="polite" aria-label="جولة تعريفية">
      <div className="pointer-events-auto w-full max-w-lg rounded-2xl border border-sky-400/25 bg-[#0b0e14]/95 p-4 shadow-2xl backdrop-blur-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="grid size-8 place-items-center rounded-xl bg-sky-400/15" style={{ boxShadow: "inset 0 0 0 1px rgba(56,189,248,.4)" }}>
              <Compass className="size-4 text-sky-300" />
            </span>
            <div>
              <p className="text-[11px] font-black text-sky-300">المحطة {i + 1} من {STEPS.length}</p>
              <h3 className="font-display text-[15px] font-black text-white leading-tight">{step.title}</h3>
            </div>
          </div>
          <button onClick={onClose} aria-label="إنهاء الجولة" className="cursor-pointer rounded-lg p-1 muted-ink transition-colors hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        </div>

        <p className="mt-2.5 text-[13.5px] leading-[1.95] text-slate-300">{step.text}</p>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1">
            {STEPS.map((s, n) => (
              <button key={s.page} onClick={() => { blip(520); setI(n); }} aria-label={`المحطة ${n + 1}`}
                className={`h-1.5 cursor-pointer rounded-full transition-all ${n === i ? "w-5 bg-sky-400" : "w-1.5 bg-white/20 hover:bg-white/40"}`} />
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={prev} disabled={i === 0}
              className="btn !px-3 !py-1.5 !text-[12px] bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 disabled:opacity-40">
              <ArrowRight className="size-3.5" /> السابق
            </button>
            <button onClick={next} className="btn !px-3.5 !py-1.5 !text-[12px] bg-sky-400/20 text-sky-100 border border-sky-400/40 hover:bg-sky-400/30">
              {i === STEPS.length - 1 ? <><Check className="size-3.5" /> إنهاء</> : <>التالي <ArrowLeft className="size-3.5" /></>}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
