import { useEffect, useMemo, useState } from "react";
import { loadTab, saveTab } from "../utils/viewState";
import { EPICENTERS } from "../data/seismic";
import { Radio, Play, RotateCcw, CheckCircle2, Lightbulb, Target, Waves } from "lucide-react";
import { PageHeader, Panel, Badge } from "./ui";
import { blip } from "../audio";
import regionMap from "../assets/region.svg";
import { arDefCount, arCountWord, type DefCountForms } from "../utils/ar";

// جملة الإرشاد واحدة على السطحين: ما يُرسم تحت الخريطة وما يُعلنه قارئ الشاشة.
// كانت الحالة المخفيّة تقول «حرّك المحطات»، والمحطات ثابتة لا تُسحب — الذي يُحرَّك
// هو نصف قطر كل دائرة بالمنزلق، كما تقول الجملة المرئية. جملتان لشيء واحد تنحرف
// إحداهما بصمت، فصارتا ثابتًا واحدًا يُقرأ من هنا.


// ---------- إحداثيات الخريطة: 20 بكسل لكل درجة، من (15°شرقاً، 45°شمالاً) ----------
const LON0 = 15, LAT1 = 45, PX_PER_DEG = 20;
const px = (lon: number) => (lon - LON0) * PX_PER_DEG;
const py = (lat: number) => (LAT1 - lat) * PX_PER_DEG;
// الخريطة مسطّحة بدرجات متساوية (20 بكسل لكل درجة عرضًا وطولًا)، وخطّ طول عند
// 30° أقصر من خطّ عرض بالكيلومترات بمعامل cos(30)≈0.87. فدائرة أرضية نصف قطرها
// d كم تُرسم على هذه الخريطة **بيضاويًّا**: نصف قطرها الأفقي d/(111.32·cosφ)
// درجة، والرأسي d/111.32. رسمها دائرةً يجعلها صحيحة شمالًا-جنوبًا وقصيرة
// شرقًا-غربًا، فلا تمرّ بالمركز السطحي: قِيس على «وسط البحر الأحمر» أن الدوائر
// الثلاث تمرّ تحته بـ45 و64 و23 كم وهي تقول «حُدد الموقع».
// والبيضاوي بتقريب cos(خط عرض المحطة) يترك خطأً متبقّيًا: خط العرض يتغيّر على
// طول نصف القطر، فقِيس خطأ 1.1–1.3% (10–14 كم على أنصاف أقطار 1270–2200)
// والمركز يبقى داخل الدائرة قليلًا. فتُرسم الدائرة مضلّعًا من نقاط أرضية:
// لكل اتجاه، نقطة على مسافة d كم (الصيغة الجيوديسية المباشرة) ثم تُسقط بالدرجات.
const circlePoints = (lat: number, lon: number, km: number, n = 72) => {
  const out: string[] = [];
  const d = km / 6371;
  const f1 = (lat * Math.PI) / 180, l1 = (lon * Math.PI) / 180;
  for (let i = 0; i < n; i++) {
    const brg = (i / n) * 2 * Math.PI;
    const f2 = Math.asin(Math.sin(f1) * Math.cos(d) + Math.cos(f1) * Math.sin(d) * Math.cos(brg));
    const l2 = l1 + Math.atan2(Math.sin(brg) * Math.sin(d) * Math.cos(f1), Math.cos(d) - Math.sin(f1) * Math.sin(f2));
    out.push(`${px((l2 * 180) / Math.PI).toFixed(2)},${py((f2 * 180) / Math.PI).toFixed(2)}`);
  }
  return out.join(" ");
};

const VP = 6.0; // كم/ث للموجات الأولية
const VS = 3.5; // كم/ث للموجات الثانوية
// معامل تحويل فارق الزمن إلى مسافة: d = Δt / (1/VS − 1/VP). كان «8.4» مكتوبًا
// بيده في ثلاثة نصوص مرسومة، فإن تغيّر VP أو VS كذبت الجمل الثلاث بصمت.
// الآن تُشتقّ من المصدر نفسه الذي يحسب به التمرين.
const KM_PER_SEC = 1 / (1 / VS - 1 / VP);

interface Station { id: string; name: string; lat: number; lon: number; color: string }

const STATIONS: Station[] = [

  { id: "cairo", name: "القاهرة", lat: 30.04, lon: 31.24, color: "#38bdf8" },
  { id: "riyadh", name: "الرياض", lat: 24.71, lon: 46.68, color: "#4ade80" },
  { id: "ankara", name: "أنقرة", lat: 39.93, lon: 32.86, color: "#fbbf24" },
];
// صيغ العدد المعرّف للمحطات والدوائر: الرقم في النصّ يُشتقّ من STATIONS.length
// لا يُكتب كلمةً، ولو صار عدد المحطات أربعًا تغيّرت الجمل الأربع معه.
const STATION_FORMS: DefCountForms = {
  plain: "محطة", two: "محطتان", few: "محطات", many: "محطة",
  gender: "f", defFew: "المحطات", defPlain: "المحطة", defTwo: "المحطتان",
};
const CIRCLE_FORMS: DefCountForms = {
  plain: "دائرة", two: "دائرتان", few: "دوائر", many: "دائرة",
  gender: "f", defFew: "الدوائر", defPlain: "الدائرة", defTwo: "الدائرتان",
};
const CIRCLES = arDefCount(STATIONS.length, CIRCLE_FORMS);
const STATIONS_TEXT = arDefCount(STATIONS.length, STATION_FORMS);
const STATIONS_WORD = arCountWord(STATIONS.length, STATION_FORMS);

const HINT = `حرّك نصف قطر كل محطة حتى تتقاطع ${CIRCLES}`;



function distanceKm(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const R = 6371;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLon = ((bLon - aLon) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

const TOLERANCE_KM = 40;


export default function SeismicLab() {
  // رابط مباشر إلى بؤرة محددة: #/waves?epi=red-sea
  const [epiIdx, setEpiIdx] = useState(() => {
    const m = window.location.hash.match(/[?&]epi=([a-z-]+)/i);
    const i = m ? EPICENTERS.findIndex((e) => e.id === m[1]) : -1;
    return i >= 0 ? i : 0;
  });
  // العمل المتراكم (الجولات المحلولة وأنصاف الأقطار) في sessionStorage، والبؤرة وحدها في الرابط.
  // أنصاف الأقطار تخصّ بؤرة بعينها: لا تُستعاد إلا إن طابقت بؤرة الرابط.
  const [saved] = useState(() => loadTab("seismic", (s) => {
    const d = s as { epi?: string; radii?: number[]; checked?: boolean; solved?: boolean; rounds?: number; revealed?: boolean } | null;
    if (!d || typeof d.epi !== "string" || !Array.isArray(d.radii) || d.radii.length !== STATIONS.length) return null;
    if (!d.radii.every((r) => Number.isFinite(r) && r >= 0 && r <= 20000)) return null;
    if (!Number.isInteger(d.rounds) || (d.rounds as number) < 0 || typeof d.checked !== "boolean" || typeof d.solved !== "boolean" || typeof d.revealed !== "boolean") return null;
    return d as Required<typeof d>;
  }));
  const sameEpi = saved !== null && saved.epi === EPICENTERS[epiIdx].id;
  const [radii, setRadii] = useState<number[]>(sameEpi ? saved!.radii : STATIONS.map(() => 900));
  const [checked, setChecked] = useState(sameEpi ? saved!.checked : false);
  const [solved, setSolved] = useState(sameEpi ? saved!.solved : false);
  // الخريطة قد تفشل (شبكة/أصل محجوب): يُعلَن ذلك في موضعه، ويُخفى ما يرسمه
  // المتصفح مكان الصورة الفاشلة، فلا يبقى أثر ضبابي يُقرأ خريطةً معطوبة.
  const [mapFailed, setMapFailed] = useState(false);
  const [rounds, setRounds] = useState(saved?.rounds ?? 0);
  const [revealed, setRevealed] = useState(sameEpi ? saved!.revealed : false);
  useEffect(() => { saveTab("seismic", { epi: EPICENTERS[epiIdx].id, radii, checked, solved, rounds, revealed }); }, [epiIdx, radii, checked, solved, rounds, revealed]);

  // البؤرة المختارة تصبح جزءاً من الرابط، فيعود التحديث إلى الحالة نفسها
  useEffect(() => {
    const target = `#/waves?epi=${EPICENTERS[epiIdx].id}`;
    if (window.location.hash !== target) window.history.replaceState(null, "", target);
  }, [epiIdx]);

  // رابط آخر إلى بؤرة أخرى والوحدة مركّبة: الحالة تتبع الرابط. بلا هذا يبقى
  // المختبر على البؤرة الأولى بينما الرابط يقول بؤرة ثانية.
  useEffect(() => {
    const onHash = () => {
      const m = window.location.hash.match(/[?&]epi=([a-z-]+)/i);
      const i = m ? EPICENTERS.findIndex((e) => e.id === m[1]) : -1;
      if (i >= 0) setEpiIdx((cur) => (cur === i ? cur : i));
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const epi = EPICENTERS[epiIdx];

  const readings = useMemo(
    () =>
      STATIONS.map((s) => {
        const d = distanceKm(s.lat, s.lon, epi.lat, epi.lon);
        return { station: s, distance: d, tP: d / VP, tS: d / VS, dt: d / VS - d / VP };
      }),
    [epi],
  );

  const setRadius = (i: number, v: number) => {
    setRadii((r) => r.map((x, j) => (j === i ? v : x)));
    setChecked(false);
    setSolved(false);
  };

  const check = () => {
    setRevealed(false);
    const ok = readings.every((r, i) => Math.abs(radii[i] - r.distance) <= TOLERANCE_KM);
    setChecked(true);
    setSolved(ok);
    if (ok) { setRounds((n) => n + 1); blip(920); } else blip(240);
  };

  const reveal = () => {
    setRevealed(true);
    setRadii(readings.map((r) => Math.round(r.distance)));
    setChecked(true);
    setSolved(true);
  };

  const newRound = () => {
    setEpiIdx((i) => (i + 1 + Math.floor(Math.random() * (EPICENTERS.length - 1))) % EPICENTERS.length);
    setRadii(STATIONS.map(() => 900));
    setChecked(false);
    setSolved(false);
    setRevealed(false);
  };

  const W = 1000, H = 800;

  return (
    <div className="anim-page h-full overflow-y-auto">
      <PageHeader icon={Radio} title="مختبر الموجات الزلزالية" sub={`${STATIONS_WORD} رصد، فارق زمني بين الموجتين، وأنت من يحدد موقع المركز السطحي`} accent="#22d3ee" />
      <div className="mx-auto max-w-6xl pb-10">
        <div className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
          <div className="glass overflow-hidden rounded-2xl border border-white/[0.08] p-2">
            <p role="status" aria-live="polite" className="sr-only">{solved ? "حُدد موقع المركز السطحي بتقاطع {CIRCLES}" : `لم يُحدد موقع المركز السطحي بعد: ${HINT}`}</p>
            <p id="seis-desc" className="sr-only">خريطة عليها {STATIONS_WORD} رصد، حول كل محطة دائرة نصف قطرها مسافة وصول الموجة الزلزالية. تقاطع {CIRCLES} يحدد موقع المركز السطحي.</p>
            <div className="relative" style={{ aspectRatio: "5 / 4", direction: "ltr" }}>
            <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full rounded-xl" role="img" aria-label="خريطة محطات الرصد ودوائر المسافة" aria-describedby="seis-desc">
              <image href={regionMap} x="0" y="0" width={W} height={H} onError={() => setMapFailed(true)} style={mapFailed ? { display: "none" } : undefined} />
              {STATIONS.map((s, i) => (
                <polygon key={"c" + s.id} points={circlePoints(s.lat, s.lon, radii[i])}
                  fill="none" stroke={s.color} strokeWidth={2} strokeDasharray="7 5" opacity={0.85} />
              ))}
              {solved && (
                <g>
                  <circle cx={px(epi.lon)} cy={py(epi.lat)} r={12} fill="none" stroke="#f97316" strokeWidth={3} />
                  <circle cx={px(epi.lon)} cy={py(epi.lat)} r={4} fill="#f97316" />

                </g>
              )}
              {STATIONS.map((s) => (
                <g key={s.id}>
                  <circle cx={px(s.lon)} cy={py(s.lat)} r={7} fill={s.color} stroke="#0a1522" strokeWidth={2} />

                </g>
              ))}
            </svg>
            {STATIONS.map((s) => <span key={s.id} data-drawing-label="station" className="absolute whitespace-nowrap rounded bg-slate-950/85 px-1 text-[12px] font-bold text-slate-200" style={{ left: `${px(s.lon) / W * 100}%`, top: `${py(s.lat) / H * 100}%`, transform: "translate(8px, -50%)", direction: "rtl" }}>{s.name}</span>)}
            {mapFailed && (
              <p className="absolute inset-x-3 top-2 mx-auto w-fit rounded-lg border border-white/10 bg-[#0a0c11]/90 px-3 py-1.5 text-center text-[12px] font-bold text-slate-200">
                تعذّر تحميل الخريطة؛ المحطات والدوائر تعمل.
              </p>
            )}
            {solved && <span data-drawing-label="epicenter" className="absolute whitespace-nowrap rounded bg-slate-950/85 px-1 text-[12px] font-bold text-orange-300" style={{ left: `${px(epi.lon) / W * 100}%`, top: `${py(epi.lat) / H * 100}%`, transform: epi.lon > W / 2 ? "translate(calc(-100% - 8px), -100%)" : "translate(8px, -100%)", direction: "rtl" }}>المركز السطحي</span>}
            </div>
            <p className="mt-1 px-1 text-center text-[13px] font-bold text-slate-300">{HINT}</p>
          </div>

          <div className="space-y-3">
            <Panel title="قراءات المحطات" icon={Waves}>
              <div className="space-y-3">
                {readings.map((r, i) => {
                  const diff = Math.round(radii[i] - r.distance);
                  const near = Math.abs(diff) <= TOLERANCE_KM;
                  return (
                    <div key={r.station.id} className="rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="flex items-center gap-1.5 text-[12.5px] font-black text-white">
                          <span className="size-2.5 rounded-full" style={{ background: r.station.color }} />
                          {r.station.name}
                        </span>
                        <Badge color={r.station.color}>Δt = {r.dt.toFixed(1)} ث</Badge>
                      </div>
                      <div className="mb-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px] font-bold text-slate-400">
                        <span>P: {r.tP.toFixed(1)} ث</span>
                        <span>S: {r.tS.toFixed(1)} ث</span>
                        <span className="muted-ink">d ≈ Δt × {KM_PER_SEC.toFixed(1)}</span>
                      </div>
                      <input type="range" dir="ltr" className="geo-slider cool w-full" min={100} max={2500} step={10}
                        value={radii[i]} onChange={(e) => setRadius(i, Number(e.target.value))}
                        aria-label={`مسافة محطة ${r.station.name} بالكيلومتر`} aria-valuetext={`${radii[i]} كم`} />
                      <div className="mt-1 flex items-center justify-between text-[13px] font-bold">
                        <span className="text-slate-300">{radii[i]} كم</span>
                        {checked && (
                          <span className={near ? "text-emerald-300" : "text-red-300"}>
                            {near ? "مطابق" : diff > 0 ? `أبعد بـ ${diff} كم` : `أقرب بـ ${Math.abs(diff)} كم`}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Panel>

            <div className="flex flex-wrap gap-2">
              <button onClick={check} className="btn btn-primary flex-1"><Target className="size-4" /> تحقق من الحل</button>
              <button onClick={reveal} className="btn btn-ghost"><Lightbulb className="size-4" /> الحل</button>
              <button onClick={newRound} className="btn btn-ghost"><RotateCcw className="size-4" /> تمرين جديد</button>
            </div>

            {checked && (
              <div className={`anim-fade-up rounded-2xl border p-4 ${solved ? "border-leaf/40 bg-leaf/[0.08]" : "border-magma2/35 bg-magma2/[0.07]"}`} role="status" aria-live="polite">
                {solved ? (
                  <p className="flex items-center gap-2 text-[15px] font-black text-emerald-200">
                    <CheckCircle2 className="size-4" /> أحسنت — {CIRCLES} تتقاطع عند {epi.name}.{!revealed && ` تمارين محلولة: ${rounds}`}
                  </p>
                ) : (
                  <p className="text-[15px] leading-relaxed text-red-200">
                    الدوائر لا تتقاطع بعد. أعد ضبط نصف قطر كل محطة حتى تتقاطع {CIRCLES} في نقطة واحدة، مستعيناً بالفارق الزمني: المسافة ≈ الفارق × {KM_PER_SEC.toFixed(1)} كم.
                  </p>
                )}
              </div>
            )}

            <Panel title="كيف تعمل الطريقة؟" icon={Play}>
              <ol className="list-decimal space-y-1.5 pe-4 text-[13px] leading-relaxed text-slate-400">
                <li>الزلزال يرسل موجات P سريعة ({VP} كم/ث) وموجات S أبطأ ({VS} كم/ث). هذان رقمان تقريبيان لقشرة الأرض، فالمسافة المحسوبة تقدير لا قياس.</li>
                <li>المحطة تسجل فارق الوصول Δt؛ كلما بعدت المحطة كبر الفارق.</li>
                <li>المسافة ≈ Δt × {KM_PER_SEC.toFixed(1)} كم. ارسم دائرة بهذا النصف قطر حول المحطة.</li>
                <li>تقاطع {CIRCLES} من {STATIONS_TEXT} يحدد موقع المركز السطحي — وهذا ما تفعله شبكات الرصد الحقيقية.</li>
              </ol>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}
