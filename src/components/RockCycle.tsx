import { SECTION } from "../data/copy.ts";
import { useEffect, useMemo, useState } from "react";
import { loadTab, saveTab } from "../utils/viewState";
import { RefreshCw, RotateCcw, CheckCircle2, Lightbulb, Footprints, Gem } from "lucide-react";
import { PageHeader, Panel, Badge } from "./ui";
import { blip } from "../audio";

// ---------- أنواع الصخور ----------
type RockId = "magma" | "igneous" | "metamorphic" | "sedimentary";

interface Rock {
  id: RockId;
  name: string;
  sub: string;
  color: string;
  how: string;
  examples: string[];
  time: string;
}

const ROCKS: Record<RockId, Rock> = {
  magma: {
    id: "magma",
    name: "الصهارة",
    sub: "صخر منصهر",
    color: "#ef4444",
    // المصدر: USGS — «Magma rises from the mantle … at temperatures of around 1500 °C»،
    // ويبرد في غرفة الصعود إلى نحو 1200 °C، ويتصلّب حول 1000 °C.
    // https://www.usgs.gov/news/volcano-watch-magma-whats-hot-and-whats-not
    // وكان قبل ذلك «بين 700 و1300°م في القشرة» — و700 حرارة التدفق البيروكلاستي لا
    // الماغما، فصحّحتُها إلى ما يقوله المصدر: الصعود 1500 والغرفة 1000-1200.
    how: "صخر موجود في حالة انصهار داخل الوشاح أو في عمق القشرة: يصعد من الوشاح بحرارة تقارب 1500°م، ويبرد في غرف القشرة إلى ما بين 1000 و1200°م قبل أن يتصلّب. كل دورة الصخور تبدأ من هنا وتعود إلى هنا.",
    examples: ["ماغما بازلتية (قاعدية)", "ماغما جرانيتية (حمضية)"],
    time: "لا تتكوّن — تبقى منصهرة حتى تبرد أو تثور",
  },
  igneous: {
    id: "igneous",
    name: "صخور نارية",
    sub: "تبريد وتبلور",
    color: "#f97316",
    how: "تتكوّن عندما تبرد الصهارة وتتبلور معادنها. التبريد البطيء في العمق يعطي بلورات كبيرة (جرانيت)، والتبريد السريع على السطح يعطي بلورات دقيقة (بازلت).",
    examples: ["جرانيت", "بازلت", "ريوليت", "جابرو"],
    time: "من أيام (على السطح) إلى ملايين السنين (في العمق)",
  },
  metamorphic: {
    id: "metamorphic",
    name: "صخور متحولة",
    sub: "حرارة وضغط",
    color: "#a78bfa",
    how: "صخور موجودة تتغيّر معادنها ونسيجها في الحالة الصلبة تحت حرارة وضغط مرتفعين، دون أن تنصهر. قد تصطف معادنها في نطاقات تُعرف بالتشقق الصخري.",
    examples: ["رخام (من الحجر الجيري)", "شيست", "نايس", "سليت"],
    time: "من ملايين إلى عشرات الملايين من السنين",
  },
  sedimentary: {
    id: "sedimentary",
    name: "صخور رسوبية",
    sub: "تجوية وترسيب",
    color: "#fbbf24",
    how: "تتكوّن من فتات صخور أقدم بعد التجوية والتعرية، أو من بقايا كائنات، أو من ترسّب أملاح. تتراكم طبقات ثم تُضغط وتتماسك.",
    examples: ["حجر رملي", "حجر جيري", "طفل (شيل)", "كونجلوميرات"],
    time: "من آلاف إلى ملايين السنين",
  },
};

// ---------- العمليات: حواف الدورة ----------
interface Edge { from: RockId; to: RockId; process: string; detail: string; d: string; lx: number; ly: number }

const EDGES: Edge[] = [
  {
    from: "magma", to: "igneous", process: "تبريد وتبلور",
    detail: "تفقد الصهارة حرارتها فتبدأ المعادن في التبلور. في العمق يبرد ببطء فتكبر البلورات، وعلى السطح يبرد سريعاً فتكون البلورات دقيقة.",
    d: "M 508 112 Q 645 138 752 242", lx: 637, ly: 158,
  },
  {
    from: "igneous", to: "sedimentary", process: "تجوية وتعرية",
    detail: "الصخر الناري على السطح يتفتت بفعل الماء والريح وتغيّر الحرارة، وتُحمَل الفتات بالمياه لتترسّب في حوض رسوبي طبقة فوق طبقة.",
    d: "M 752 312 Q 645 442 508 468", lx: 637, ly: 416,
  },
  {
    from: "sedimentary", to: "metamorphic", process: "حرارة وضغط",
    detail: "أشهر تحوّل في الجيولوجيا: الحجر الجيري يُدفن فيُضغط ويُسخَّن دون أن ينصهر، فتتبلور معادنه الكلسية من جديد ويتحول إلى رخام صلب لامع.",
    d: "M 392 468 Q 240 448 150 310", lx: 255, ly: 418,
  },
  {
    from: "metamorphic", to: "magma", process: "انصهار",
    detail: "عندما تُدفن الصخرة المتحولة أعمق فأعمق ترفع الحرارة حرارتها فوق نقطة انصهار معادنها، فتعود صهارةً تغذي البراكين أو تتبلور في العمق.",
    d: "M 150 242 Q 250 150 392 112", lx: 260, ly: 164,
  },
  {
    from: "igneous", to: "metamorphic", process: "حرارة وضغط مباشرة",
    detail: "قد تتحول الصخرة النارية دون أن تصبح رسوبية أولاً: قرب جسم صهاري أو تحت جبل متكوّن حديثاً يعيد الضغط والحرارة ترتيب معادنها في الحالة الصلبة.",
    d: "M 744 262 Q 450 226 156 262", lx: 450, ly: 244,
  },
  {
    from: "metamorphic", to: "sedimentary", process: "تجوية وترسيب",
    detail: "عندما ترتفع الصخرة المتحولة إلى السطح تتعرّض للتجوية، فتتفتت حبيباتها وتُحمل بالماء ثم تترسّب في الأحواض طبقة فوق طبقة.",
    d: "M 135 335 Q 300 380 405 450", lx: 243, ly: 370,
  },
  {
    from: "sedimentary", to: "magma", process: "انصهار عميق",
    detail: "في مناطق الغوص تُدفن الرواسب إلى أعماق تزيد فيها الحرارة حتى تنصهر، فتعود صهارةً من جديد — هذا هو محرك براكين الأقواس مثل اليابان وإندونيسيا.",
    d: "M 505 455 Q 610 290 505 128", lx: 557, ly: 291,
  },
];

const NODES: { id: RockId; x: number; y: number; r: number }[] = [
  { id: "magma", x: 450, y: 80, r: 64 },
  { id: "igneous", x: 810, y: 275, r: 66 },
  { id: "sedimentary", x: 450, y: 500, r: 66 },
  { id: "metamorphic", x: 90, y: 275, r: 66 },
];

// ---------- المهام ----------
interface Mission { from: RockId; to: RockId; text: string }

const MISSIONS: Mission[] = [
  { from: "magma", to: "sedimentary", text: "حوّل الصهارة إلى صخرة رسوبية" },
  { from: "sedimentary", to: "metamorphic", text: "حوّل الحجر الجيري إلى رخام" },
  { from: "igneous", to: "sedimentary", text: "حوّل الجرانيت إلى حجر رملي" },
  { from: "metamorphic", to: "magma", text: "أعد النايس إلى صهارة" },
];

/** أقصر مسار بين صخرتين (بحث بالعرض على حواف الدورة) */
function shortestPath(from: RockId, to: RockId): Edge[] {
  const q: { at: RockId; path: Edge[] }[] = [{ at: from, path: [] }];
  const seen = new Set<RockId>([from]);
  while (q.length) {
    const cur = q.shift()!;
    if (cur.at === to) return cur.path;
    for (const e of EDGES.filter((x) => x.from === cur.at)) {
      if (seen.has(e.to)) continue;
      seen.add(e.to);
      q.push({ at: e.to, path: [...cur.path, e] });
    }
  }
  return [];
}

interface RockSaved { current: RockId; log: { process: string; to: RockId }[]; missionIdx: number; solved: number[] }

// المهمة الجارية وسجلّ الخطوات والمهمات المحلولة عمل متراكم: sessionStorage لا الرابط
function loadRock(): RockSaved | null {
  return loadTab("rock", (s) => {
    const d = s as Partial<RockSaved> | null;
    const isRock = (x: unknown): x is RockId => typeof x === "string" && x in ROCKS;
    const inRange = (n: unknown) => Number.isInteger(n) && (n as number) >= 0 && (n as number) < MISSIONS.length;
    if (!d || !isRock(d.current) || !inRange(d.missionIdx) || !Array.isArray(d.log) || !Array.isArray(d.solved)) return null;
    if (!d.log.every((l) => l && typeof l.process === "string" && isRock(l.to)) || !d.solved.every(inRange)) return null;
    return { current: d.current, log: d.log, missionIdx: d.missionIdx as number, solved: d.solved };
  });
}

export default function RockCycle() {
  const [saved] = useState(loadRock);
  const [current, setCurrent] = useState<RockId>(saved?.current ?? "magma");
  const [log, setLog] = useState<{ process: string; to: RockId }[]>(saved?.log ?? []);
  const [missionIdx, setMissionIdx] = useState(saved?.missionIdx ?? 0);
  const [solved, setSolved] = useState<number[]>(saved?.solved ?? []);
  useEffect(() => { saveTab("rock", { current, log, missionIdx, solved }); }, [current, log, missionIdx, solved]);
  const [hint, setHint] = useState<Edge[] | null>(null);

  const mission = MISSIONS[missionIdx];
  const reached = current === mission.to;
  const rock = ROCKS[current];

  const available = useMemo(() => EDGES.filter((e) => e.from === current), [current]);

  const apply = (e: Edge) => {
    setCurrent(e.to);
    setLog((l) => [...l, { process: e.process, to: e.to }]);
    setHint(null);
    blip(e.to === mission.to ? 900 : 520);
    if (e.to === mission.to && !solved.includes(missionIdx)) setSolved((s) => [...s, missionIdx]);
  };

  const reset = (start: RockId) => {
    setCurrent(start);
    setLog([]);
    setHint(null);
  };

  const nextMission = () => {
    const i = (missionIdx + 1) % MISSIONS.length;
    setMissionIdx(i);
    reset(MISSIONS[i].from);
  };

  const showHint = () => {
    setHint(shortestPath(current, mission.to));
    blip(320);
  };

  return (
    <div className="anim-page h-full overflow-y-auto">
      <PageHeader
        icon={RefreshCw}
        title={SECTION.rockCycle}
        sub="الصخور لا تبقى على حالها: اضغط على سهم العملية لتحويل الصخرة الحالية إلى النوع التالي، وتابع كيف تدور المادة في الأرض بلا نهاية."
        accent="#a78bfa"
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        {/* مخطط الدورة */}
        <Panel className="rock-panel !p-2 md:!p-3 min-w-0">
          <div className="rock-vertical space-y-3" role="group" aria-label="دورة الصخور، أربع حالات وروابط التحول" aria-describedby="rock-desc">
            {(["magma", "igneous", "sedimentary", "metamorphic"] as RockId[]).map((id, ni) => {
              const r = ROCKS[id];
              return <div key={id}>
                <div data-node-shape={id} className="rounded-2xl border px-4 py-3 text-center" style={{ borderColor: r.color, background: `${r.color}12` }}>
                  <div data-node-label={id} data-drawing-label="node" className="inline-block">
                    <h3 className="text-[15px] font-black" style={{ color: r.color }}>{r.name}</h3>

                  </div>
                </div>
                <div className="mx-4 border-s border-slate-600 ps-3 pt-2 space-y-2">
                  {EDGES.filter((e) => e.from === id).map((e, i) => <button key={i} disabled={current !== id} onClick={() => apply(e)}
                    data-drawing-label="process" className="flex w-full flex-wrap items-center justify-between gap-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-[13px] font-bold text-slate-200 disabled:cursor-default disabled:text-slate-400">
                    <span>{e.process}</span>{e.to !== (["igneous", "sedimentary", "metamorphic", "magma"] as RockId[])[ni] && <span style={{ color: ROCKS[e.to].color }}>↻ إلى {ROCKS[e.to].name}</span>}
                  </button>)}
                  {ni < 3 && <div aria-hidden="true" className="text-center text-slate-400">↓</div>}
                </div>
              </div>;
            })}
          </div>
          <div className="rock-wide w-full">
          <div data-rock-canvas className="relative mx-auto" style={{ width: 900, height: 580, direction: "ltr" }}>
          <p id="rock-desc" className="sr-only">أربع عقد: الصهارة، صخور نارية، صخور رسوبية، صخور متحولة، تصل بينها أسهم عمليات مثل التبلور والتجوية والانصهار. كل سهم زر ينقل الصخرة الحالية إلى النوع التالي.</p>
          <svg viewBox="0 0 900 580" width={900} height={580} className="rock-diagram absolute inset-0" role="group" aria-label="مخطط دورة الصخور التفاعلي" aria-describedby="rock-desc">
            <defs>
              {EDGES.map((e, i) => (
                <marker key={i} id={`arw-${i}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 0 L 10 5 L 0 10 z" fill={hint?.includes(e) ? "#22d3ee" : "#94a3b8"} />
                </marker>
              ))}
              {NODES.map((n) => (
                <radialGradient key={n.id} id={`rg-${n.id}`} cx="35%" cy="30%" r="80%">
                  <stop offset="0%" stopColor={ROCKS[n.id].color} stopOpacity="0.42" />
                  <stop offset="100%" stopColor={ROCKS[n.id].color} stopOpacity="0.12" />
                </radialGradient>
              ))}
            </defs>

            {/* الحواف */}
            {EDGES.map((e, i) => {
              const on = e.from === current;
              const lit = hint?.includes(e);
              return (
                <g key={i} role="button" tabIndex={0} aria-label={`${e.process}: من ${ROCKS[e.from].name} إلى ${ROCKS[e.to].name}`}
                  aria-disabled={!on}
                  className={on ? "cursor-pointer" : "cursor-default"}
                  onClick={() => on && apply(e)}
                  onKeyDown={(ev) => { if (on && (ev.key === "Enter" || ev.key === " ")) { ev.preventDefault(); apply(e); } }}>
                  <path d={e.d} fill="none" stroke="transparent" strokeWidth={26} />
                  <path d={e.d} fill="none"
                    stroke={lit ? "#22d3ee" : on ? "#cbd5e1" : "#475569"}
                    strokeWidth={lit ? 3.4 : on ? 2.6 : 1.6}
                    strokeDasharray={on || lit ? undefined : "5 6"}
                    markerEnd={`url(#arw-${i})`} opacity={on || lit ? 1 : 0.55} />

                </g>
              );
            })}

            {/* العقد */}
            {NODES.map((n) => {
              const r = ROCKS[n.id];
              const here = n.id === current;
              return (
                <g key={n.id}>
                  {here && (
                    <circle cx={n.x} cy={n.y} r={n.r + 9} fill="none" stroke={r.color} strokeWidth={2} opacity={0.55}>
                      <animate attributeName="r" values={`${n.r + 6};${n.r + 13};${n.r + 6}`} dur="2.4s" repeatCount="indefinite" />
                      <animate attributeName="opacity" values="0.6;0.15;0.6" dur="2.4s" repeatCount="indefinite" />
                    </circle>
                  )}
                  <circle data-node-shape={n.id} cx={n.x} cy={n.y} r={n.r} fill={`url(#rg-${n.id})`} stroke={r.color} strokeWidth={here ? 2.6 : 1.4} opacity={here ? 1 : 0.78} />

                </g>
              );
            })}
          </svg>
          <div className="absolute inset-0 pointer-events-none" data-rock-label-layer>
            {EDGES.map((e, i) => {
              const on = e.from === current;
              const lit = hint?.includes(e);
              return <button key={i} data-drawing-label="process" disabled={!on} onClick={() => apply(e)}
                className="absolute pointer-events-auto whitespace-nowrap rounded-lg border px-2 py-1 text-[13px] font-extrabold disabled:cursor-default"
                style={{ left: e.lx, top: e.ly, transform: "translate(-50%, -50%)", direction: "rtl", background: "#0b0e14", color: lit ? "#67e8f9" : on ? "#f1f5f9" : "#94a3b8", borderColor: lit ? "#22d3ee" : on ? ROCKS[e.from].color : "#334155" }}>
                {e.process}
              </button>;
            })}
            {NODES.map((n) => <div key={n.id} data-node-label={n.id} data-drawing-label="node" className="absolute text-center whitespace-nowrap" style={{ left: n.x, top: n.y, transform: "translate(-50%, -50%)", direction: "rtl" }}>
              <div className="text-[15px] font-black leading-[1.5] text-white">{ROCKS[n.id].name}</div>
              {/* اللون نفسه على مسحة من نفسه يعطي 3.92؛ الصندوق والحلقة يحملان اللون
                    الصريح، والحبر نسخة أفتح منه بنفس الصبغة. */}
                <div className="text-[13px] font-bold leading-[1.5]" style={{ color: `color-mix(in oklab, ${ROCKS[n.id].color} 72%, white)` }}>{ROCKS[n.id].sub}</div>
            </div>)}
          </div>
          </div>
          </div>
          {/* شرح على الورق فقط: الحلقة الحمراء تعني «هذه هي الصخرة المعروضة» */}
          <p className="print-only mt-2 text-[13px] font-bold muted-ink">
            الحلقة الحمراء تحيط بالصخرة التي يعرضها المخطط الآن. كل سهم يمثل انتقالًا واحدًا بين نوعين من الصخور، ويُقرأ من الذيل إلى الرأس.
          </p>
        </Panel>

        {/* اللوحة الجانبية */}
        <div className="flex flex-col gap-4 lg:overflow-y-auto lg:pe-1">
          <Panel live title="الصخرة الحالية" icon={Gem}>
            <div className="rounded-2xl border p-3" style={{ borderColor: `${rock.color}55`, background: `${rock.color}12` }}>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-black" style={{ color: rock.color }}>{rock.name}</h3>
                <Badge color={rock.color}>{rock.sub}</Badge>
              </div>
              <p className="mt-2 text-[15px] leading-[1.9] text-slate-300">{rock.how}</p>
              <p className="mt-2 text-[13px] font-bold text-slate-400">أمثلة: <span className="text-slate-300">{rock.examples.join("، ")}</span></p>
              <p className="mt-1 text-[13px] font-bold muted-ink">زمن التكوّن: {rock.time}</p>
            </div>

            <div className="mt-3">
              <p className="mb-1.5 text-[13px] font-black text-slate-400">العمليات المتاحة من هنا</p>
              {available.length === 0 && <p className="text-[13px] muted-ink">لا توجد عملية — اختر مهمة جديدة.</p>}
              <div className="flex flex-col gap-1.5">
                {available.map((e, i) => (
                  <button key={i} onClick={() => apply(e)}
                    className="flex cursor-pointer items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.04] px-3 py-2 text-right transition-colors hover:border-white/20 hover:bg-white/[0.08]">
                    <span className="text-[13px] font-black text-slate-100">{e.process}</span>
                    <span className="text-[13px] font-bold muted-ink">← {ROCKS[e.to].name}</span>
                  </button>
                ))}
              </div>
            </div>

            {available[0] && (
              <p className="mt-3 rounded-xl bg-white/[0.03] px-3 py-2 text-[15px] leading-relaxed text-slate-400">
                {available[0].detail}
              </p>
            )}
          </Panel>

          <Panel title="المهمة" icon={Footprints}>
            <div className="flex items-start justify-between gap-2">
              <p className="text-[13px] font-black leading-relaxed text-slate-100">{mission.text}</p>
              {solved.includes(missionIdx) && <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-400" />}
            </div>
            <p className="mt-1.5 text-[13px] font-bold muted-ink">
              البداية: {ROCKS[mission.from].name} · الهدف: {ROCKS[mission.to].name} · خطواتك: {log.length}
            </p>

            {reached && (
              <div className="mt-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 px-3 py-2 text-[13px] font-black text-emerald-300" role="status">
                وصلت! {ROCKS[mission.to].name} في {log.length} {log.length === 1 ? "خطوة" : "خطوات"}.
              </div>
            )}

            {hint && hint.length > 0 && (
              <div className="mt-2 rounded-xl border border-cyan-400/30 bg-cyan-400/10 px-3 py-2">
                <p className="text-[13px] font-black text-cyan-300">المسار الأقصر ({hint.length} خطوة):</p>
                <p className="mt-1 text-[13px] font-bold leading-relaxed text-slate-200">
                  {ROCKS[current].name} ← {hint.map((e) => `${e.process} ← ${ROCKS[e.to].name}`).join(" ← ")}
                </p>
              </div>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={showHint} className="btn !px-3 !py-2 !text-[13px] bg-cyan-400/15 text-cyan-200 border border-cyan-400/30 hover:bg-cyan-400/25">
                <Lightbulb className="size-3.5" /> أرني المسار
              </button>
              <button onClick={() => reset(mission.from)} className="btn !px-3 !py-2 !text-[13px] bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10">
                <RotateCcw className="size-3.5" /> أعد من البداية
              </button>
              <button onClick={nextMission} className="btn !px-3 !py-2 !text-[13px] bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10">
                مهمة أخرى
              </button>
            </div>
          </Panel>

          <Panel title="مسارك" icon={RefreshCw}>
            {log.length === 0 ? (
              <p className="text-[13px] muted-ink">لم تتحرك بعد — اضغط على سهم عملية على المخطط.</p>
            ) : (
              <ol className="space-y-1.5">
                {log.map((s, i) => (
                  <li key={i} className="flex items-center gap-2 text-[13px]">
                    <span className="grid size-5 shrink-0 place-items-center rounded-md bg-white/[0.07] text-[10px] font-black text-slate-400">{i + 1}</span>
                    <span className="font-bold text-slate-300">{s.process}</span>
                    <span className="text-slate-600">→</span>
                    <span className="font-black" style={{ color: ROCKS[s.to].color }}>{ROCKS[s.to].name}</span>
                  </li>
                ))}
              </ol>
            )}
            <p className="mt-2 text-[13px] font-bold muted-ink">مهام مكتملة: {solved.length} من {MISSIONS.length}</p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
