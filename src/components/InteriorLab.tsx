// مختبر "ابنِ الداخل": الطالب يبني باطناً، يتوقّع ما تسجّله محطة، ثم يرى باطنه والسجل الحقيقي على حلقتين.
import { useEffect, useMemo, useRef, useState } from "react";
import { buildProfile, curve, rayPath, R_SURFACE, PREM_CMB, PREM_ICB } from "../utils/rays.mjs";
import { coreBoundaries } from "../data/content";
import { Panel, SliderRow } from "./ui";

const R_EARTH = 6371;
const ASK = 157;                     // المحطة التي نسأل عنها — خارج النطاق الظلي بكل النسخ المنشورة
const STATIONS = [20, 40, 60, 80, 100, 120, 140, 157, 170];
const P_P = [200, 235, 275, 320, 400, 520, 700, 900];
const P_S = [150, 210, 280, 360, 470, 620];

type Bin = { phase: "P" | "S"; branch: string; delta: number; tMin: number; n: number };
type Key = "PS" | "P" | "S" | "";

const arrivesAt = (bins: Bin[], delta: number) => {
  const near = bins.filter((b) => Math.abs(b.delta - delta) <= 1.6);
  return { p: near.some((b) => b.phase === "P"), s: near.some((b) => b.phase === "S") };
};
const keyOf = (a: { p: boolean; s: boolean }): Key => `${a.p ? "P" : ""}${a.s ? "S" : ""}` as Key;
const colorOf = (k: Key) => (k === "PS" ? "#a78bfa" : k === "P" ? "#60a5fa" : k === "S" ? "#f87171" : "#334155");
const labelOf = (k: Key) => (k === "PS" ? "P و S" : k === "P" ? "P فقط" : k === "S" ? "S فقط" : "لا شيء");

export type Interior = { cmbDepth: number; icbDepth: number; solid: boolean };

export default function InteriorLab(props: { interior?: Interior; onInterior?: (i: Interior) => void; onRun?: () => void }) {
  const [local, setLocal] = useState<Interior>({ ...coreBoundaries, solid: false });
  const interior = props.interior ?? local;
  const setInterior = props.onInterior ?? setLocal;
  const cmbDepth = interior.cmbDepth, icbDepth = interior.icbDepth, solid = interior.solid;
  const setCmbDepth = (v: number) => setInterior({ ...interior, cmbDepth: v });
  const setIcbDepth = (v: number) => setInterior({ ...interior, icbDepth: v });
  const setSolid = (v: boolean) => setInterior({ ...interior, solid: v });
  const [pred, setPred] = useState<Key | null>(null);
  const [ran, setRan] = useState(false);

  const rCmb = R_EARTH - cmbDepth;
  const rIcb = R_EARTH - icbDepth;
  const prof = useMemo(() => buildProfile(rCmb, rIcb, solid), [rCmb, rIcb, solid]);
  const bins = useMemo<Bin[]>(() => curve(prof) as Bin[], [prof]);
  const record = useMemo<Bin[]>(() => curve(buildProfile(PREM_CMB, PREM_ICB, false)) as Bin[], []);

  const stations = STATIONS.map((d) => ({ d, model: keyOf(arrivesAt(bins, d)), record: keyOf(arrivesAt(record, d)) }));
  const modelKey = keyOf(arrivesAt(bins, ASK));
  const truthKey = keyOf(arrivesAt(record, ASK));

  // الهندسة: نصف قطر الشكل 132 بكسل، الزاوية 0 عند القطب، والمسافة الزلزالية تقيس الزاوية من المصدر
  const SZ = 320, C = SZ / 2, R = 126;
  const pt = (deg: number, rKm: number, side = 1) => {
    const a = (deg * Math.PI) / 180;
    const r = (rKm / R_SURFACE) * R;
    return [C + side * r * Math.sin(a), C - r * Math.cos(a)];
  };
  const rays = useMemo(() => {
    const out: { d: string; dm: string; phase: "P" | "S"; total: number }[] = [];
    for (const [phase, list] of [["P", P_P], ["S", P_S]] as const) {
      for (const p of list) {
        const r = rayPath(prof, phase, p);
        if (!r || r.total > 176) continue;
        const d = r.path.map((p: number[]) => pt(p[0], p[1], 1).join(",")).join(" ");
        const dm = r.path.map((p: number[]) => pt(p[0], p[1], -1).join(",")).join(" ");
        out.push({ d, dm, phase, total: r.total });
      }
    }
    return out;
  }, [prof]);

  const verdict = (() => {
    if (!ran || pred === null) return null;
    const realInterior = Math.abs(cmbDepth - coreBoundaries.cmbDepth) <= 10 && Math.abs(icbDepth - coreBoundaries.icbDepth) <= 10 && !solid;
    const clashes = stations.filter((x) => x.model !== x.record).map((x) => x.d);
    if (pred === truthKey && !realInterior) {
      return {
        tone: "warn" as const,
        text: clashes.length
          ? `توقّعك صحيح، لكنه ليس نتيجة نموذجك: باطنك يعطي ${labelOf(modelKey)} عند ${ASK}°، والسجل يعطي ${labelOf(truthKey)}. الحلقتان تختلفان عند ${clashes.length} من ${stations.length} محطات، أولها ${clashes[0]}° — عرفت الجواب من السجل لا من باطنك.`
          : `توقّعك صحيح وباطنك ليس الباطن الحقيقي، والمحطات المرسومة لا تكشف الفرق: باطنك والسجل يتفقان عند ${stations.length} من ${stations.length} محطات. هذا حدّ الدليل الذي أمامك، لا برهان على أن نموذجك صحيح.`,
      };
    }
    if (modelKey !== truthKey) {
      return {
        tone: "bad" as const,
        text: solid
          ? `توقّعت ${labelOf(pred)} عند ${ASK}°، والسجل يعطي ${labelOf(truthKey)}. وبشكل منفصل، باطنك لا يفسّر هذا السجل: النواة الخارجية سائلة في الواقع، وموجات القص لا تعبر السائل، فباطنك يمرّر S حيث لم تُسجَّل. الحلقتان تختلفان عند ${clashes.length} من ${stations.length} محطات، أولها ${clashes[0]}°.`
          : `توقّعت ${labelOf(pred)} عند ${ASK}°، والسجل يعطي ${labelOf(truthKey)}. وبشكل منفصل، باطنك لا يطابق السجل: يعطي ${labelOf(modelKey)}. الحلقتان تختلفان عند ${clashes.length} من ${stations.length} محطات، أولها ${clashes[0]}°.`,
      };
    }
    if (pred !== modelKey)
      return { tone: "warn" as const, text: `باطنك صحيح ويطابق السجل (${labelOf(truthKey)}) عند ${ASK}°، والحلقتان متفقتان عند ${stations.length} من ${stations.length} محطات، لكن توقّعك كان ${labelOf(pred)}. الوصول الصحيح بتوقّع خاطئ يعني أن الاستدلال لم يُفهم بعد.` };
    return { tone: "good" as const, text: `توقّعك وباطنك والسجل متفقة عند ${ASK}°: ${labelOf(truthKey)}، والحلقتان متفقتان عند ${stations.length} من ${stations.length} محطات. هذا هو الاستدلال الذي بنى خريطة الباطن قبل أن يراها أحد.` };
  })();

  // الحكم هو سبب تشغيل المحاكاة كلها. إن ظهر خارج الشاشة فقد فُقد الدرس
  // وإن لم يكن في الصفحة عطل: الطالب يضغط «شغّل» فلا يرى ما حدث.
  // تحت 1120 ينزل العمودان فوق بعضهما، فلا يمكن أن يكون الحكم والمقطع
  // معًا على الشاشة؛ هنا الحكم أولى، وفوق 1120 يبقى الحكم ظاهرًا أصلًا
  // فينتقل المشهد إلى المقطع كما كان.
  const verdictRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!ran || !verdict) return;
    const el = verdictRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    if (r.top >= 0 && r.bottom <= window.innerHeight) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [ran, verdict?.text]);

  return (
    <Panel className="mb-5 print-split">
      <h2 className="font-display text-lg font-black text-white">ابنِ الداخل ثم اختبره بالزلزال</h2>
      <p className="mt-1.5 mb-3 text-[15px] leading-relaxed text-slate-400">
        لم ير أحد باطن الأرض. كل ما نعرفه عنه جاء من زمن وصول الموجات إلى محطات على السطح. ابنِ باطناً، توقّع ما تسجّله محطة على بُعد {ASK}°، ثم شغّل الزلزال وقارن باطنك بالسجل.
      </p>

      <div className="grid gap-4 md:grid-cols-[300px_1fr]">
        <div className="space-y-3">
          <SliderRow label="عمق حد اللب والوشاح" value={cmbDepth} display={`${cmbDepth} كم`} min={2700} max={3200} step={10} onChange={(v) => { setCmbDepth(v); setRan(false); }} />
          <SliderRow label="عمق حد اللب الداخلي" value={icbDepth} display={`${icbDepth} كم`} min={4900} max={5400} step={10} onChange={(v) => { setIcbDepth(v); setRan(false); }} />
          <div>
            <p className="mb-1.5 text-[13px] font-bold text-slate-300">حالة اللب الخارجي</p>
            <div className="flex gap-1.5">
              {[["سائل", false], ["صلب", true]].map(([label, val]) => (
                <button key={String(val)} onClick={() => { setSolid(val as boolean); setRan(false); }}
                  aria-pressed={solid === val}
                  className={`flex-1 rounded-lg border px-3 py-2 text-[12px] font-bold transition-all cursor-pointer ${solid === val ? "border-magma/60 bg-magma/15 text-orange-200" : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"}`}>
                  {label as string}
                </button>
              ))}
            </div>
          </div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-2.5">
            <p className="mb-1.5 text-[12px] font-bold text-slate-300">قبل أن تشغّل: ماذا تسجّل محطة على بُعد {ASK}°؟</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(["PS", "P", "S", ""] as Key[]).map((k) => (
                <button key={k || "none"} onClick={() => { setPred(k); setRan(false); }} aria-pressed={pred === k}
                  className={`rounded-lg border px-2 py-1.5 text-[11.5px] font-bold transition-all cursor-pointer ${pred === k ? "border-magma/60 bg-magma/15 text-orange-200" : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"}`}>
                  {labelOf(k)}
                </button>
              ))}
            </div>
          </div>
          <button disabled={pred === null} onClick={() => { setRan(true); if (window.innerWidth >= 1120) props.onRun?.(); }}
            className={`btn w-full ${pred !== null ? "btn-primary" : "btn-ghost cursor-not-allowed"}`}>
            شغّل الزلزال
          </button>
        </div>

        <div className="flex flex-col items-center gap-2">
          <svg viewBox={`0 0 ${SZ} ${SZ}`} className="w-full max-w-[330px]" role="img" data-testid="lab-stations"
            data-stations={JSON.stringify(stations)}
            aria-label={`مقطع باطنك: حد اللب على عمق ${cmbDepth} كم، حد اللب الداخلي ${icbDepth} كم، اللب الخارجي ${solid ? "صلب" : "سائل"}. الحلقة الداخلية ما يسجّله باطنك، والخارجية ما يسجّله السجل.`}>
            <circle cx={C} cy={C} r={R} fill="#0b1220" stroke="#334155" strokeWidth={1} />
            <circle cx={C} cy={C} r={(rCmb / R_SURFACE) * R} fill="#7c2d12" fillOpacity={0.55} stroke="#f97316" strokeWidth={1} />
            <circle cx={C} cy={C} r={(rIcb / R_SURFACE) * R} fill={solid ? "#fde68a" : "#fbbf24"} fillOpacity={solid ? 0.55 : 0.25} stroke="#fbbf24" strokeWidth={1} />
            {rays.map((r, i) => (
              <g key={i}>
                <polyline points={r.d} fill="none" stroke={r.phase === "P" ? "#60a5fa" : "#f87171"}
                  strokeWidth={1} strokeOpacity={0.5} strokeDasharray={r.phase === "S" ? "3 3" : undefined} />
                <polyline points={r.dm} fill="none" stroke={r.phase === "P" ? "#60a5fa" : "#f87171"}
                  strokeWidth={1} strokeOpacity={0.5} strokeDasharray={r.phase === "S" ? "3 3" : undefined} />
              </g>
            ))}
            <circle cx={C} cy={C - R} r={3} fill="#fbbf24" stroke="#0b1220" strokeWidth={1} />
            {(() => {
              const a = (ASK * Math.PI) / 180;
              const r1 = R * 1.16, r2 = R * 1.30;
              const x1 = C + r1 * Math.sin(a), y1 = C - r1 * Math.cos(a);
              const x2 = C + r2 * Math.sin(a), y2 = C - r2 * Math.cos(a);
              return (
                <g>
                  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#e2e8f0" strokeWidth={1} strokeOpacity={0.8} />
                  <circle cx={C + R * 1.06 * Math.sin(a)} cy={C - R * 1.06 * Math.cos(a)} r={7} fill="none" stroke="#e2e8f0" strokeWidth={1.6} />
                  <text x={x2} y={y2 + 5} fill="#e2e8f0" fontSize={13} fontWeight={800} textAnchor="middle">157°</text>
                </g>
              );
            })()}
            {stations.map(({ d, model: k, record: kt }) => {
              return [1, -1].map((side) => {
                const [sx, sy] = pt(d, R_SURFACE, side * 1.06);
                const [tx, ty] = pt(d, R_SURFACE, side * 1.13);
                return (
                  <g key={`${d}-${side}`}>
                    <circle cx={sx} cy={sy} r={4.5} fill={colorOf(k)} stroke="#0b1220" strokeWidth={1} />
                    <circle cx={tx} cy={ty} r={3} fill={colorOf(kt)} fillOpacity={0.85} stroke="#0b1220" strokeWidth={0.8} />

                  </g>
                );
              });
            })}
          </svg>
          <p data-testid="lab-ask" className="w-full rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-start text-[15px] leading-relaxed text-slate-300">
            عند المحطة <span dir="ltr" className="font-bold">157°</span>: باطنك يعطي{" "}
            <span className="font-bold" style={{ color: colorOf(modelKey) }}>{labelOf(modelKey)}</span>
            {" — "}والسجل يعطي{" "}
            <span className="font-bold" style={{ color: colorOf(truthKey) }}>{labelOf(truthKey)}</span>
            {modelKey === truthKey ? " (متفقان)" : " (مختلفان)"}
          </p>
          <div className="flex flex-wrap items-center justify-start gap-x-3 gap-y-1 text-[11px] font-bold text-slate-400">
            <span>الحلقة الداخلية: باطنك</span>
            <span>الخارجية: السجل</span>
            {(["PS", "P", "S", ""] as Key[]).map((k) => (
              <span key={k || "none"} className="flex items-center gap-1"><span className="size-2.5 rounded-full" style={{ background: colorOf(k) }} />{labelOf(k)}</span>
            ))}
          </div>
          {verdict && (
            <p ref={verdictRef} role="status" aria-live="polite" data-testid="lab-verdict" data-tone={verdict.tone}
              className={`w-full rounded-xl border p-2.5 text-[15px] leading-relaxed ${verdict.tone === "bad" ? "border-red-400/30 bg-red-400/[0.08] text-red-100" : verdict.tone === "warn" ? "border-amber-400/30 bg-amber-400/[0.08] text-amber-100" : "border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-100"}`}>
              {verdict.text}
            </p>
          )}
          <div className="w-full rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
            <p className="mb-1 text-[12px] font-bold text-slate-300">ما الخطوط الرقيقة التي تعبر النطاق الظلي؟</p>
            <p className="text-[15px] leading-relaxed text-slate-400">
            الخطوط البنفسجية الرقيقة التي تعبر النطاق الظلي هي موجات P تعبر اللب الداخلي الصلب (PKIKP) وتصل متأخرة وضعيفة؛ وجودها لا يعني أن النطاق الظلي انتهى، لأن النطاق يُعرّف بغياب الوصول المباشر القوي لا بغياب كل شيء.
            </p>
          </div>
        </div>
      </div>
    </Panel>
  );
}
