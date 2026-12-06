import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { NAV } from "../nav";
import type { PageId } from "../nav";
import { modulesWithQuestions, questionsFor, MODULE_CAT, buildSheet, simFor } from "../data/worksheet";
import { arCount, QUESTION_FORMS } from "../utils/ar";

const LETTERS = ["أ", "ب", "ج", "د"];

export default function Worksheet({ module, withKey, onClose }: { module: PageId; withKey: boolean; onClose: () => void }) {
  const [page, setPage] = useState<PageId>(module);
  // الافتراضي ورقة للطلاب بلا مفتاح؛ المعلم يُظهر المفتاح عند الحاجة
  const [key, setKey] = useState(withKey);
  const list = buildSheet(questionsFor(page));
  const meta = NAV.find((n) => n.id === page);
  // الورقة الطويلة تُقسَّم على صفحات متوازنة بدل أن تترك سؤالاً وحيداً في صفحة
  const chunkCount = Math.ceil(list.length / 8);
  const chunks: typeof list[] = [];
  if (chunkCount > 1) {
    let at = 0;
    for (let c = 0; c < chunkCount; c++) {
      const take = Math.ceil((list.length - at) / (chunkCount - c));
      chunks.push(list.slice(at, at + take));
      at += take;
    }
  } else {
    chunks.push(list);
  }
  // المفتاح يُقسَّم أيضاً حتى لا ينفصل عنوانه عن مدخلاته
  const keyPages = Math.max(1, Math.ceil(list.length / 12));
  const keyChunks: typeof list[] = [];
  {
    let at = 0;
    for (let c = 0; c < keyPages; c++) {
      const take = Math.ceil((list.length - at) / (keyPages - c));
      keyChunks.push(list.slice(at, at + take));
      at += take;
    }
  }
  // كلما كثرت أسئلة الوحدة ضُغطت الورقة قليلاً حتى لا تبقى صفحة شبه فارغة
  const S =
    list.length >= 8
      ? { head: "mb-2.5 pb-2", h1: "text-[19px]", gap: "space-y-1.5", optGap: "gap-y-0.5", q: "text-[12.5px]", opt: "text-[11px] leading-snug", ans: "mt-0 text-[10px]" }
      : list.length === 7
      ? { head: "mb-4 pb-3", h1: "text-[22px]", gap: "space-y-2.5", optGap: "gap-y-1", q: "text-[13px]", opt: "text-[12px] leading-relaxed", ans: "mt-0.5 text-[11px]" }
      : { head: "mb-6 pb-4", h1: "text-[26px]", gap: "space-y-5", optGap: "gap-y-1.5", q: "text-[13.5px]", opt: "text-[12.5px] leading-relaxed", ans: "mt-1.5 text-[11px]" };

  useEffect(() => {
    document.body.classList.add("ws-open");
    return () => document.body.classList.remove("ws-open");
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const today = new Date().toLocaleDateString("ar-EG", { year: "numeric", month: "long", day: "numeric" });

  // الطباعة تحتاج أن يكون المفتاح قد ظهر في الصفحة قبل فتح نافذة الطباعة، وإلا طُبعت النسخة السابقة
  const printAs = (withKeyPage: boolean) => {
    setKey(withKeyPage);
    window.setTimeout(() => window.print(), 150);
  };

  return createPortal(
    <div className="worksheet fixed inset-0 z-[80] overflow-y-auto bg-white text-[#111]">
      {/* شريط الأدوات — لا يُطبع */}
      <div className="no-print sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-neutral-200 bg-white/95 px-4 py-2.5 backdrop-blur">
        <span className="text-[12px] font-black text-neutral-700">ورقة عمل:</span>
        <select value={page} onChange={(e) => setPage(e.target.value as PageId)}
          className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-[12px] font-bold text-neutral-800">
          {modulesWithQuestions().map((id) => (
            <option key={id} value={id}>{NAV.find((n) => n.id === id)?.label} — {MODULE_CAT[id]}</option>
          ))}
        </select>
        <span className="text-[11px] font-bold text-neutral-500">{arCount(list.length, QUESTION_FORMS)}</span>
        <div className="ms-auto flex gap-2">
          {/* زرّان منفصلان: ورقة الطالب وحدها، أو الورقة ومعها المفتاح. لا يُطبع المفتاح مع ورقة الطلاب أبداً.
              الاثنان يفتحان حوار الطباعة (ومنه «حفظ كملف PDF»)، فلا يُسمّى الزر «تنزيلاً» وهو لا ينزّل ملفاً. */}          <button onClick={() => printAs(false)} className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-900 px-3 py-1.5 text-[12px] font-black text-white hover:bg-neutral-700">
            <Printer className="size-3.5" /> طباعة أو حفظ PDF
          </button>
          <button onClick={() => printAs(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-[12px] font-black text-neutral-700 hover:bg-neutral-100">
            <Printer className="size-3.5" /> طباعة أو حفظ PDF + المفتاح
          </button>
          <button onClick={onClose} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 px-3 py-1.5 text-[12px] font-black text-neutral-700 hover:bg-neutral-100">
            <X className="size-3.5" /> إغلاق
          </button>
        </div>
      </div>

      {/* الورقة */}
      <div className="mx-auto max-w-[820px] px-6 py-8 print:py-0">
        {chunks.map((chunk, ci) => {
          const offset = chunks.slice(0, ci).reduce((n, c) => n + c.length, 0);
          return (
            <div key={ci} className={ci < chunks.length - 1 ? "break-after-page" : ""}>
              {/* الترويسة تتكرر في أعلى كل صفحة، فورقة مفكوكة بلا ترويسة لا تُستخدم */}
              <header className={`${S.head} border-b-2 border-neutral-900`}>
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-black tracking-wide text-neutral-500">جيولاب — محاكي علوم الأرض</p>
                    <h1 className={`mt-1 ${S.h1} font-black leading-tight text-black`}>
                      ورقة عمل: {meta?.label ?? ""}
                      {ci > 0 && <span className="ms-2 rounded border border-neutral-400 px-1.5 align-middle text-[11px] font-black text-neutral-600">تابع</span>}
                    </h1>
                    <p className="mt-1 text-[12.5px] font-bold text-neutral-600">
                      {MODULE_CAT[page]} · {arCount(list.length, QUESTION_FORMS)} اختيار من متعدد{key ? " · مفتاح الإجابة في نهاية الورقة" : ""}
                    </p>
                  </div>
                  <div className="shrink-0 text-left text-[11px] font-bold text-neutral-500">
                    <p>{today}</p>
                    <p>abodo-git.github.io/interactive-geology-simulation</p>
                  </div>
                </div>
                <div className="ws-cols mt-3 grid grid-cols-2 gap-4 text-[12px] font-bold text-neutral-700">
                  <p>الاسم: <span className="inline-block w-[70%] border-b border-dashed border-neutral-400 align-bottom">&nbsp;</span></p>
                  <p>الفصل: <span className="inline-block w-[70%] border-b border-dashed border-neutral-400 align-bottom">&nbsp;</span></p>
                </div>
                <p className="mt-2 text-[11.5px] font-bold text-neutral-600">
                  اقرأ السؤال ثم ضع دائرة حول الحرف الصحيح. جرّب المحاكاة في الموقع قبل الإجابة:
                </p>
                <p dir="ltr" className="mt-0.5 text-right text-[10px] font-black tracking-tight text-neutral-800">
                  abodo-git.github.io/interactive-geology-simulation/#/{page}
                </p>
              </header>

              <ol className={S.gap}>
                {chunk.map(({ q, opts }, i) => (
                  <li key={q.q} className="break-inside-avoid">
                    <div className="flex gap-2">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full border border-neutral-900 text-[11px] font-black">{offset + i + 1}</span>
                      <p className={`${S.q} font-black leading-relaxed text-black`}>
                        {q.q}
                        {q.sim && q.sim.page !== page && (
                          <span className="ms-1 whitespace-nowrap text-[9.5px] font-bold text-neutral-500">
                            (المحاكاة: {NAV.find((n) => n.id === q.sim?.page)?.label} —{" "}
                            <span dir="ltr" className="font-black text-neutral-700">{simFor(q)?.hash}</span>)
                          </span>
                        )}
                      </p>
                    </div>
                    <div className={`ws-cols mt-2 grid grid-cols-2 gap-x-6 ps-8 ${S.optGap}`}>
                      {opts.map((o, k) => (
                        <p key={k} className={`${S.opt} font-bold text-neutral-800`}>
                          <span className="me-1 inline-grid size-5 place-items-center rounded-full border border-neutral-400 text-[10.5px] font-black">{LETTERS[k]}</span>
                          {o}
                        </p>
                      ))}
                    </div>
                    {/* سطر الإجابة صف مستقل بعرض الورقة، لا خلية خامسة في شبكة الخيارات */}
                    <div className={`${S.ans} flex items-center gap-2`}>
                      <span className="shrink-0 text-[11px] font-bold text-neutral-500">الإجابة:</span>
                      <span className="h-4 flex-1 border-b border-dashed border-neutral-400" />
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          );
        })}

        {/* مفتاح الإجابة — لا يظهر في ورقة الطالب */}
        {key && keyChunks.map((chunk, ci) => (
          <section key={ci} className={`${ci === 0 ? "mt-10 break-before-page border-t-2" : "mt-8 border-t"} border-neutral-900 pt-5`}>
            <h2 className="text-[18px] font-black text-black">
              مفتاح الإجابة (للمعلم)
              {ci > 0 && <span className="ms-2 rounded border border-neutral-400 px-1.5 align-middle text-[11px] font-black text-neutral-600">تابع</span>}
            </h2>
            <p className="mt-1 text-[11.5px] font-bold text-neutral-600">{meta?.label} — {arCount(list.length, QUESTION_FORMS)}</p>
            <ol className="mt-3 space-y-2">
              {chunk.map(({ q, a }, i) => (
                <li key={q.q} className="flex gap-2 break-inside-avoid text-[12px] leading-relaxed">
                  <span className="shrink-0 font-black text-neutral-900">{keyChunks.slice(0, ci).reduce((n, c) => n + c.length, 0) + i + 1}.</span>
                  <span className="shrink-0 rounded border border-neutral-900 px-1.5 font-black">{LETTERS[a]}</span>
                  <span className="font-bold text-neutral-700">{q.why}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}

        {key && (
          <footer className="mt-8 border-t border-neutral-300 pt-3 text-[10.5px] font-bold text-neutral-500">
            ورقة عمل من جيولاب — تُولَّد من بنك أسئلة الموقع نفسه، فتظل متطابقة مع الاختبار.
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
