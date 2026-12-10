import { ALL } from "../data/copy.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { BrainCircuit, CheckCircle2, XCircle, RotateCcw, Trophy, Lightbulb, Shuffle, ListChecks, ClipboardList } from "lucide-react";
import { quiz, type Question } from "../data/content";
import { simFor } from "../data/worksheet";
import { NAV } from "../nav";
import { MonitorPlay } from "lucide-react";
import { PageHeader, Badge } from "./ui";
import { blip } from "../audio";

const BEST_KEY = "geo_quiz_best";
// الجولة الجارية في sessionStorage لا localStorage: الجولة ملك التبويب. فتح المحاكاة
// من رابط السؤال والرجوع بزر الخلف كان يمحو الجولة كلها (السؤال 4 يعود 1 بترتيب
// جديد). أمّا أفضل نتيجة فتبقى في localStorage لأنها تخصّ المستخدم عبر الجلسات.
// النسخة تُكتب مع الحالة: أي شكل لا يطابق يُسقط ولا يُستعاد نصف مفهوم.
const RUN_KEY = "geo_quiz_run";
const RUN_VERSION = 1;

const CATS = [ALL, ...Array.from(new Set(quiz.map((q) => q.cat)))];

interface Item {
  q: Question;
  opts: string[];
  a: number;
}

interface Answer {
  item: Item;
  picked: number;
}

// الترتيب عشوائي، لكنه قابل لإعادة الإنتاج عبر ?seed=N: بالبذرة نفسها يخرج
// الترتيب نفسه، فيستطيع القياس أن يثبّت ترتيبًا معروفًا بدل أن يقيس ترتيبًا
// جديدًا في كل تشغيل. بلا بذرة يبقى السلوك كما هو للمستخدم.
const SEED: number | null = (() => {
  if (typeof location === "undefined") return null;
  const raw = new URLSearchParams(location.search).get("seed");
  if (raw === null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n >>> 0 : null;
})();

function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(list: T[]): T[] {
  const rand = SEED === null ? Math.random : seededRandom(SEED);
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** يبني جولة: أسئلة القسم مخلوطة، وخيارات كل سؤال مخلوطة أيضاً */
function makeRun(cat: string): Item[] {
  const pool = quiz.filter((q) => cat === ALL || q.cat === cat);
  return shuffled(pool).map((q) => {
    const pairs = q.opts.map((o, i) => ({ o, i }));
    const sh = shuffled(pairs);
    return { q, opts: sh.map((p) => p.o), a: sh.findIndex((p) => p.i === q.a) };
  });
}

interface Saved { run: Item[]; cat: string; idx: number; picked: number | null; answers: Answer[]; streak: number; done: boolean }

function saveRun(st: Saved) {
  try {
    sessionStorage.setItem(RUN_KEY, JSON.stringify({
      v: RUN_VERSION, cat: st.cat, idx: st.idx, picked: st.picked, streak: st.streak, done: st.done,
      items: st.run.map((it) => ({ q: it.q.q, o: it.opts.map((o) => it.q.opts.indexOf(o)) })),
      answers: st.answers.map((a) => ({ i: st.run.indexOf(a.item), p: a.picked })),
    }));
  } catch { /* لا شيء */ }
}

function loadRun(): Saved | null {
  try {
    const raw = sessionStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!d || d.v !== RUN_VERSION || !CATS.includes(d.cat) || !Array.isArray(d.items) || d.items.length === 0 || !Array.isArray(d.answers)) return null;
    const run: Item[] = [];
    for (const it of d.items) {
      const q = quiz.find((x) => x.q === it?.q);
      if (!q || !Array.isArray(it.o) || it.o.length !== q.opts.length) return null;
      const sorted = [...it.o].sort((x: number, y: number) => x - y);
      if (!sorted.every((v: number, i: number) => v === i)) return null;
      run.push({ q, opts: it.o.map((i: number) => q.opts[i]), a: it.o.findIndex((i: number) => i === q.a) });
    }
    const okIdx = (n: unknown, max: number) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < max;
    if (!okIdx(d.idx, run.length) || !(d.picked === null || okIdx(d.picked, run[d.idx].opts.length)) || !Number.isInteger(d.streak) || typeof d.done !== "boolean") return null;
    const answers: Answer[] = [];
    for (const a of d.answers) {
      if (!okIdx(a?.i, run.length) || !okIdx(a?.p, run[a.i].opts.length)) return null;
      answers.push({ item: run[a.i], picked: a.p });
    }
    return { run, cat: d.cat, idx: d.idx, picked: d.picked, answers, streak: d.streak, done: d.done };
  } catch {
    return null;
  }
}

function readBest(): number {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

export default function Quiz() {
  const [saved] = useState(loadRun);
  const [cat, setCat] = useState(saved?.cat ?? ALL);
  const [run, setRun] = useState<Item[]>(() => saved?.run ?? makeRun(ALL));
  const [idx, setIdx] = useState(saved?.idx ?? 0);
  const [picked, setPicked] = useState<number | null>(saved?.picked ?? null);
  const [answers, setAnswers] = useState<Answer[]>(saved?.answers ?? []);
  const [streak, setStreak] = useState(saved?.streak ?? 0);
  const [best, setBest] = useState(readBest);
  const [done, setDone] = useState(saved?.done ?? false);
  useEffect(() => { saveRun({ run, cat, idx, picked, answers, streak, done }); }, [run, cat, idx, picked, answers, streak, done]);

  const item = run[idx];
  const score = answers.filter((a) => a.picked === a.item.a).length;
  const total = run.length;
  const pct = total ? Math.round((score / total) * 100) : 0;
  const wrong = useMemo(() => answers.filter((a) => a.picked !== a.item.a), [answers]);

  const start = (nextCat: string) => {
    setCat(nextCat);
    setRun(makeRun(nextCat));
    setIdx(0);
    setPicked(null);
    setAnswers([]);
    setStreak(0);
    setDone(false);
  };

  // على هاتف 360x764 يقيس الجواب نتيجته ثم يترك الشرح وزرّ «التالي» تحت الشاشة:
  // قيس على البناء المنشور — الشرح يبدأ عند 765 من 764، والزرّ عند 919. فيرى
  // الطالب تغيّر لون الخيار فقط ولا شيء يدلّه على أن تحت الشاشة شرحًا. الزرّ
  // نفسه هو هدف التمرير: block:"nearest" لا يحرّك شيئًا على سطح يتّسع لهما.
  const nextRef = useRef<HTMLButtonElement | null>(null);
  const pickedHere = useRef(false);
  useEffect(() => {
    if (!pickedHere.current || picked === null) return;
    pickedHere.current = false;
    const reduce = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    nextRef.current?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }, [picked]);

  const pick = (i: number) => {
    if (picked !== null) return;
    pickedHere.current = true;
    setPicked(i);
    setAnswers((a) => [...a, { item, picked: i }]);
    if (i === item.a) { setStreak((s) => s + 1); blip(880); }
    else { setStreak(0); blip(220); }
  };

  const next = () => {
    setPicked(null);
    if (idx + 1 >= total) {
      setDone(true);
      const finalPct = Math.round(((score) / total) * 100);
      if (finalPct > best) {
        setBest(finalPct);
        try { localStorage.setItem(BEST_KEY, String(finalPct)); } catch { /* لا شيء */ }
      }
    } else {
      setIdx(idx + 1);
    }
  };

  const chips = (
    <div className="mb-4 flex flex-wrap items-center gap-1.5">
      {CATS.map((c) => (
        <button key={c} onClick={() => start(c)}
          className={`rounded-lg border px-3 py-1.5 text-[12px] font-bold transition-all cursor-pointer ${cat === c ? "border-wave/50 bg-wave/15 text-sky-200" : "border-white/10 bg-white/[0.04] text-slate-400 hover:bg-white/[0.08]"}`}>
          {c}
          {c !== ALL && <span className="ms-1 text-[13px] muted-ink">{quiz.filter((q) => q.cat === c).length}</span>}
        </button>
      ))}
      <button onClick={() => start(cat)} className="ms-auto inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-[12px] font-bold text-slate-300 transition-colors hover:bg-white/[0.08] cursor-pointer">
        <Shuffle className="size-3.5" /> خلط من جديد
      </button>
      {/* عرض على الشاشة: أيقونة بلا كلمة — الكلمة نفسها كانت تدفع نصًّا إلى القصّ على 360 */}
      <a href={cat === ALL ? "#/present" : `#/present?c=${encodeURIComponent(cat)}`} aria-label="عرض على الشاشة" title="عرض على الشاشة (سؤال واحد يملأ الشاشة)"
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-lg border border-amber-400/30 bg-amber-400/10 text-amber-200 transition-colors hover:bg-amber-400/20">
        <MonitorPlay className="size-4" />
      </a>
    </div>
  );

  if (done) {
    const tone = pct >= 70 ? "#4ade80" : pct >= 40 ? "#fbbf24" : "#ef4444";
    return (
      <div className="anim-page h-full overflow-y-auto pb-4">
        <PageHeader icon={BrainCircuit} title="اختبار المفاهيم الجيولوجية" sub={`النتيجة النهائية — ${cat === ALL ? "كل الفئات" : cat}`} accent="#fbbf24" />
        <div className="mx-auto max-w-2xl pb-10">
          <div className="glass rounded-3xl p-8 text-center">
            <div className="mx-auto mb-4 grid size-20 place-items-center rounded-full" style={{ background: `${tone}1c`, boxShadow: `inset 0 0 0 2px ${tone}66` }}>
              <Trophy className="size-9" style={{ color: tone }} />
            </div>
            <div className="font-display text-5xl font-black text-white mb-1">{pct}%</div>
            <div className="text-slate-400 mb-1">أجبت بشكل صحيح على {score} من {total}</div>
            <p className="text-sm text-slate-400 mb-2">
              {pct >= 80 ? "ممتاز! أنت جيولوجي بامتياز — عقلك صخري صلب كالنواة الداخلية." : pct >= 50 ? "جيد جداً! راجع الأسئلة التي أخطأت فيها وارجع أقوى." : "البداية جيدة — استكشف الموسوعة والمحاكاة ثم أعد المحاولة."}
            </p>
            {best > 0 && <p className="mb-4 text-[15px] font-bold text-ember">أفضل نتيجة لك: {best}%</p>}
            <div className="flex flex-wrap justify-center gap-2">
              <button className="btn btn-primary" onClick={() => start(cat)}><RotateCcw className="size-4" /> إعادة الاختبار</button>
              <button className="btn btn-ghost" onClick={() => start(ALL)}><ListChecks className="size-4" /> كل الأسئلة ({quiz.length})</button>
              <a className="btn btn-ghost" href="#/summary"><ClipboardList className="size-4" /> ملخص المحاولات</a>
            </div>
          </div>

          {wrong.length > 0 && (
            <div className="mt-5 glass rounded-3xl p-5">
              <h2 className="mb-3 flex items-center gap-2 font-display text-[15px] font-black text-white">
                <Lightbulb className="size-4 text-ember" /> راجع ما أخطأت فيه ({wrong.length})
              </h2>
              <div className="space-y-3">
                {wrong.map((a, i) => (
                  <div key={i} className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4">
                    <div className="mb-2 flex items-start gap-2">
                      <XCircle className="mt-0.5 size-4 shrink-0 text-magma2" />
                      <p className="text-[15px] font-bold leading-relaxed text-slate-100">{a.item.q.q}</p>
                    </div>
                    <p className="mb-1 text-[15px] text-slate-400">إجابتك: <span className="text-red-300">{a.item.opts[a.picked]}</span></p>
                    <p className="mb-2 text-[15px] text-slate-300">الصحيحة: <span className="font-bold text-emerald-300">{a.item.opts[a.item.a]}</span></p>
                    <p className="rounded-xl bg-wave/[0.07] px-3 py-2 text-[15px] leading-relaxed text-slate-300">{a.item.q.why}</p>
                    {(() => {
                      const sp = simFor(a.item.q);
                      if (!sp) return null;
                      const lbl = NAV.find((n) => n.id === sp.page)?.label ?? "";
                      return (
                        <a href={sp.hash} className="mt-2 inline-flex items-center gap-1 text-[13px] font-bold text-amber-300/90 hover:text-amber-200">
                          شاهد ذلك في المحاكاة: {lbl} ↗
                        </a>
                      );
                    })()}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="anim-page h-full overflow-y-auto pb-4">
      <PageHeader icon={BrainCircuit} title="اختبار المفاهيم الجيولوجية" sub={`سؤال ${idx + 1} من ${total} — سلسلة صحيحة: ${streak}`} accent="#fbbf24" />
      <div className="mx-auto max-w-2xl pb-8">
        {chips}
        <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div className="h-full rounded-full bg-ember transition-all duration-500" style={{ width: `${((idx + (picked !== null ? 1 : 0)) / total) * 100}%` }} />
        </div>
        <div key={`${cat}-${idx}`} className="anim-fade-up glass rounded-3xl p-6 md:p-8">
          <div className="mb-2 flex items-center gap-2">
            <Badge color="#fbbf24">{item.q.cat}</Badge>
            {(() => {
              const sp = simFor(item.q);
              if (!sp) return null;
              const lbl = NAV.find((n) => n.id === sp.page)?.label ?? "";
              return (
                <a href={sp.hash} className="ms-auto text-[13px] font-bold text-amber-300/80 hover:text-amber-200">
                  جرّب المحاكاة: {lbl} ↗
                </a>
              );
            })()}
          </div>
          <h2 className="mb-5 font-display text-lg font-black leading-relaxed text-white md:text-xl">{item.q.q}</h2>
          <div className="space-y-2.5">
            {item.opts.map((o, i) => {
              const state = picked === null ? "idle" : i === item.a ? "right" : i === picked ? "wrong" : "dim";
              return (
                <button key={i} onClick={() => pick(i)} aria-label={o}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 text-right text-[14px] font-bold transition-all duration-200 ${
                    state === "idle" ? "border-white/10 bg-white/[0.04] text-slate-200 hover:-translate-y-0.5 hover:border-magma/40 hover:bg-white/[0.09]"
                    : state === "right" ? "border-leaf/60 bg-leaf/10 text-emerald-200"
                    : state === "wrong" ? "border-magma2/60 bg-magma2/10 text-red-200"
                    : "border-white/5 bg-white/[0.02] muted-ink"}`}>
                  <span>{o}</span>
                  {state === "right" && <CheckCircle2 className="size-5 shrink-0 text-leaf" />}
                  {state === "wrong" && <XCircle className="size-5 shrink-0 text-magma2" />}
                </button>
              );
            })}
          </div>
          {picked !== null && (
            <div className="anim-fade-up mt-4 rounded-2xl border border-wave/25 bg-wave/[0.06] p-4" role="status" aria-live="polite">
              <p className="text-[15px] leading-relaxed text-slate-200">
                <span className="ms-1 inline-flex items-center gap-1 font-black text-wave"><Lightbulb className="size-4" /> الشرح العلمي:{" "}</span>
                {item.q.why}
              </p>
            </div>
          )}
          {picked !== null && (
            <button ref={nextRef} onClick={next} className="btn btn-primary mt-4 w-full">
              {idx + 1 >= total ? "عرض النتيجة النهائية" : "السؤال التالي"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
