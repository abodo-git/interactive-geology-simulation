import { useEffect, useRef, useState } from "react";
import { useLanding } from "../utils/landing";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { NAV } from "../nav";
import type { PageId } from "../nav";
import { modulesWithQuestions, questionsFor, mixedQuestions, MODULE_CAT, buildSheet, simFor } from "../data/worksheet";
import { arCount, QUESTION_FORMS } from "../utils/ar";

const LETTERS = ["أ", "ب", "ج", "د"];

type Mix = { mods: PageId[]; per: number };

export default function Worksheet({ module, withKey, mix, onClose }: { module: PageId | "mix"; withKey: boolean; mix?: Mix; onClose: () => void }) {
  const [page, setPage] = useState<PageId | "mix">(module);
  const [mixed, setMixed] = useState<Mix | undefined>(mix);
  // الافتراضي ورقة للطلاب بلا مفتاح؛ المعلم يُظهر المفتاح عند الحاجة
  const [key, setKey] = useState(withKey);
  const isMix = page === "mix" && !!mixed;
  const list = buildSheet(isMix ? mixedQuestions(mixed!.mods, mixed!.per) : questionsFor(page as PageId));
  const meta = NAV.find((n) => n.id === page);
  const headRef = useRef<HTMLHeadingElement | null>(null);
  useLanding(`ورقة عمل — ${isMix ? "مختلطة" : meta?.label ?? ""}`, headRef);
  // الرابط يعيد الورقة نفسها: كل تغيير في التركيب يُكتب في الهاش فورًا
  useEffect(() => {
    if (!isMix) return;
    const q = `#/worksheet/mix${key ? "/key" : ""}?m=${mixed!.mods.join(",")}&n=${mixed!.per}`;
    if (window.location.hash !== q) window.history.replaceState(null, "", q);
  }, [isMix, key, mixed]);
  // الورقة الطويلة تُقسَّم على صفحات متوازنة بدل أن تترك سؤالًا وحيداً في صفحة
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
      ? { head: "mb-2.5 pb-2", h1: "text-[19px]", gap: "space-y-1.5", optGap: "gap-y-0.5", q: "text-[12.5px]", opt: "text-[11px] leading-snug", ans: "mt-0 text-[11px]" }
      : list.length === 7
      ? { head: "mb-4 pb-3", h1: "text-[22px]", gap: "space-y-2.5", optGap: "gap-y-1", q: "text-[13px]", opt: "text-[12px] leading-relaxed", ans: "mt-0.5 text-[11px]" }
      : { head: "mb-6 pb-4", h1: "text-[26px]", gap: "space-y-5", optGap: "gap-y-1.5", q: "text-[13.5px]", opt: "text-[12.5px] leading-relaxed", ans: "mt-1.5 text-[11px]" };

  // الرابط قد يتغيّر والورقة مفتوحة (/key أو تركيب مختلف): الحالة تتبع الخاصية،
  // وuseState لا يقرأ الخاصية بعد التركيب
  useEffect(() => { setKey(withKey); }, [withKey]);
  // الرابط قد يتغيّر والورقة مفتوحة: صفحة أخرى أو «مختلطة» بدل وحدة. بلا هذا،
  // يبقى `page` على الوحدة الأولى فتُطبع ورقة الوحدة القديمة تحت رابط جديد.
  useEffect(() => { setPage(module); }, [module]);
  useEffect(() => { if (mix) setMixed(mix); }, [mix]);

  useEffect(() => {
    document.body.classList.add("ws-open");
    return () => document.body.classList.remove("ws-open");
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const today = new Date().toLocaleDateString("ar-EG-u-nu-latn", { year: "numeric", month: "long", day: "numeric" });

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
        {isMix ? (
          <div className="flex flex-wrap items-center gap-1">
            {modulesWithQuestions().map((id) => {
              const on = mixed!.mods.includes(id);
              return (
                <button key={id} aria-pressed={on}
                  onClick={() => {
                    const next = on ? mixed!.mods.filter((m) => m !== id) : [...mixed!.mods, id];
                    if (next.length) setMixed({ ...mixed!, mods: next });
                  }}
                  className={`cursor-pointer rounded-lg border px-2 py-1 text-[11.5px] font-bold ${on ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 text-neutral-700 hover:bg-neutral-100"}`}>
                  {NAV.find((n) => n.id === id)?.short}
                </button>
              );
            })}
            <select value={mixed!.per} onChange={(e) => setMixed({ ...mixed!, per: Number(e.target.value) })}
              className="rounded-lg border border-neutral-300 bg-white px-2 py-1 text-[11.5px] font-bold text-neutral-800">
              {[2, 4, 6, 8].map((n) => <option key={n} value={n}>{n} لكل وحدة</option>)}
            </select>
          </div>
        ) : (
          <select value={page} onChange={(e) => setPage(e.target.value as PageId)}
            className="rounded-lg border border-neutral-300 bg-white px-2 py-1.5 text-[12px] font-bold text-neutral-800">
            {modulesWithQuestions().map((id) => (
              <option key={id} value={id}>{NAV.find((n) => n.id === id)?.label} — {MODULE_CAT[id]}</option>
            ))}
          </select>
        )}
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
                    <h1 ref={ci === 0 ? headRef : undefined} className={`mt-1 ${S.h1} font-black leading-tight text-black`}>
                      ورقة عمل: {isMix ? "مختلطة" : meta?.label ?? ""}
                      {ci > 0 && <span className="ms-2 rounded border border-neutral-400 px-1.5 align-middle text-[11px] font-black text-neutral-600">تابع</span>}
                    </h1>
                    <p className="mt-1 text-[12.5px] font-bold text-neutral-600">
                      {isMix ? mixed!.mods.map((m) => NAV.find((n) => n.id === m)?.short ?? m).join(" + ") : MODULE_CAT[page as PageId]} · {arCount(list.length, QUESTION_FORMS)} اختيار من متعدد{key ? " · مفتاح الإجابة في نهاية الورقة" : ""}
                    </p>
                  </div>
                  <div className="min-w-0 shrink text-left text-[11px] font-bold text-neutral-500">
                    <p>{today}</p>
                    <p className="break-all">abodo-git.github.io/interactive-geology-simulation</p>
                  </div>
                </div>
                <div className="ws-cols mt-3 grid grid-cols-2 gap-4 text-[12px] font-bold text-neutral-700">
                  <p>الاسم: <span className="inline-block w-[70%] border-b border-dashed border-neutral-400 align-bottom">&nbsp;</span></p>
                  <p>الفصل: <span className="inline-block w-[70%] border-b border-dashed border-neutral-400 align-bottom">&nbsp;</span></p>
                </div>
                <p className="mt-2 text-[11.5px] font-bold text-neutral-600">
                  اقرأ السؤال ثم ضع دائرة حول الحرف الصحيح. جرّب المحاكاة في الموقع قبل الإجابة:
                </p>
                <p dir="ltr" className="mt-0.5 break-all text-right text-[11px] font-black tracking-tight text-neutral-800">
                  abodo-git.github.io/interactive-geology-simulation/{isMix ? `#/worksheet/mix?m=${mixed!.mods.join(",")}&n=${mixed!.per}` : `#/${page}`}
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
                          <span className="ms-1 whitespace-nowrap text-[11px] font-bold text-neutral-500">
                            (المحاكاة: {NAV.find((n) => n.id === q.sim?.page)?.label} —{" "}
                            <span dir="ltr" className="font-black text-neutral-700">{simFor(q)?.hash}</span>)
                          </span>
                        )}
                      </p>
                    </div>
                    <div className={`ws-cols mt-2 grid grid-cols-2 gap-x-6 ps-8 ${S.optGap}`}>
                      {opts.map((o, k) => (
                        <p key={k} className={`${S.opt} font-bold text-neutral-800`}>
                          <span className="me-1 inline-grid size-5 place-items-center rounded-full border border-neutral-400 text-[11px] font-black">{LETTERS[k]}</span>{" "}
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
            <p className="mt-1 text-[11.5px] font-bold text-neutral-600">
              {isMix ? `ورقة مختلطة: ${mixed!.mods.map((m) => NAV.find((n) => n.id === m)?.short ?? m).join(" + ")}` : meta?.label} — {arCount(list.length, QUESTION_FORMS)}
            </p>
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
          <footer className="mt-8 border-t border-neutral-300 pt-3 text-[11px] font-bold text-neutral-500">
            ورقة عمل من جيولاب — تُولَّد من بنك أسئلة الموقع نفسه، فتظل متطابقة مع الاختبار.
          </footer>
        )}
      </div>
    </div>,
    document.body,
  );
}
