import { useMemo, useState } from "react";
import { earthLayers, type EarthLayer } from "../data/content";
import type { Interior } from "./InteriorLab";

// مخطط المقطع: قرص مسطّح، أشرطة متحدة المركز عند حدودها الحقيقية في العمق،
// والقشرة وحدها مرسومة أعرض كي تُرى — والرقم مطبوع.
// لماذا SVG: الكرة تُرى بميل، والميل يضغط كل شريط بنسبة واحدة فيبدو المقطع
// بيضاويًا وتُقرأ النواة الداخلية كرةً مضغوطة. هنا لا ميل ولا منظور: النسب
// كما هي في الجدول، والحدود هي ما يُقرأ.
const R_KM = 6371;
const CRUST_EXTRA_KM = 191; // 0.3 من وحدة نصف القطر (10 وحدات = 6371 كم)
const R_PX = 185;
const CX = 352;
const CY = 230;
const PX = R_PX / R_KM;

type Band = { layer: EarthLayer; rOuter: number; rInner: number; drawOuter: number; drawInner: number };

export default function CrossSection({
  selected,
  onSelect,
  interior,
}: {
  selected: EarthLayer | null;
  onSelect: (l: EarthLayer | null) => void;
  interior: Interior;
}) {
  const [active, setActive] = useState<EarthLayer | null>(null);

  const bands = useMemo<Band[]>(() => {
    // نفس النموذج الذي ترسمه الكرة: ما يبنيه الطالب في المختبر يغيّر الحدّين
    const km = (u: number) => u * (R_KM / 10);
    const cmb = R_KM - interior.cmbDepth;
    const icb = R_KM - interior.icbDepth;
    const override: Record<string, { rOuter?: number; rInner?: number }> = {
      "lower-mantle": { rInner: cmb },
      "outer-core": { rOuter: cmb, rInner: icb },
      "inner-core": { rOuter: icb },
    };
    return earthLayers.map((layer) => {
      const rOuter = override[layer.id]?.rOuter ?? km(layer.rOuter);
      const rInner = override[layer.id]?.rInner ?? km(layer.rInner);
      // القشرة تُضخّم إلى الداخل: حافة القرص تبقى عند 6371 كم، فيبقى المقياس صادقًا
      const drawOuter = rOuter;
      const drawInner = layer.id === "crust" ? Math.max(0, rInner - CRUST_EXTRA_KM) : rInner;
      return { layer, rOuter, rInner, drawOuter, drawInner };
    });
  }, [interior]);

  const crust = bands[0];
  const crustFactor = crust ? (crust.drawOuter - crust.drawInner) / (crust.rOuter - crust.rInner) : 1;
  const shown = active ?? selected;

  // مقياس العمق على نصف قطر رأسي: 0 عند الحافة، 6371 في المركز
  const depthY = (depthKm: number) => CY - R_PX + depthKm * PX;
  // العلامات من نفس القيم التي تُرسم بها الأشرطة: حدّ الوشاحين من الجدول،
  // وحدّا اللب من المختبر. علامة مكتوبة بيد وحدّ يتحرّك بمنزلق = مقياس يكذب
  // على رسمه. (35 كم أُسقطت: تبعد 18 بكسلًا عن 660، وتخالف رسمها المضخَّم.)
  const ticks = [660, interior.cmbDepth, interior.icbDepth, 6371];

  const ring = (b: Band) => {
    const rMid = ((b.drawOuter + b.drawInner) / 2) * PX;
    const w = Math.max(0.6, (b.drawOuter - b.drawInner) * PX);
    const isOn = shown?.id === b.layer.id;
    return (
      <g
        key={b.layer.id}
        role="button"
        tabIndex={0}
        aria-label={`${b.layer.name}: العمق ${b.layer.depthKm}، الحرارة ${b.layer.temp}، ${b.layer.state}`}
        aria-pressed={selected?.id === b.layer.id}
        data-band-id={b.layer.id}
        data-r-outer-km={b.drawOuter.toFixed(1)}
        data-r-inner-km={b.drawInner.toFixed(1)}
        data-true-outer-km={b.rOuter.toFixed(1)}
        data-true-inner-km={b.rInner.toFixed(1)}
        className="cursor-pointer outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
        onMouseEnter={() => setActive(b.layer)}
        onMouseLeave={() => setActive(null)}
        onFocus={() => setActive(b.layer)}
        onBlur={() => setActive(null)}
        onClick={() => onSelect(selected?.id === b.layer.id ? null : b.layer)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect(selected?.id === b.layer.id ? null : b.layer);
          }
        }}
      >
        {/* شريط مسطّح بلون واحد: لا تدرّج داخل الشريط، فالحدّ هو المعلومة */}
        <circle
          cx={CX}
          cy={CY}
          r={rMid}
          fill="none"
          stroke={b.layer.color}
          strokeWidth={w}
          strokeOpacity={shown && !isOn ? 0.62 : 1}
        />
        {isOn && (
          <circle cx={CX} cy={CY} r={rMid} fill="none" stroke="#ffffff" strokeWidth={w} strokeOpacity={0.16} />
        )}
      </g>
    );
  };

  return (
    <section className="anim-page rounded-2xl border border-white/[0.07] bg-[#05060a] p-3 md:p-4" aria-labelledby="xs-title">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="xs-title" className="font-display text-sm font-black text-white">مقطع الأرض بمقياسه الحقيقي</h2>
        <p className="text-[11px] font-bold text-slate-400">
          نصف القطر 6371 كم · القشرة مرسومة {crustFactor.toFixed(1)}× سماكتها الحقيقية ({crust?.rOuter ? (crust.rOuter - crust.rInner).toFixed(0) : 35} كم ← {(crust ? crust.drawOuter - crust.drawInner : 35).toFixed(0)} كم على المقياس)
          {Math.abs(interior.cmbDepth - 2891) > 10 || Math.abs(interior.icbDepth - 5150) > 10
            ? ` · وحدّا اللب كما ضبطتهما في المختبر: ${interior.cmbDepth} و${interior.icbDepth} كم — لا القيم المرجعية`
            : " · حدّا اللب عند القيم المرجعية (2891 و5150 كم)"}
        </p>
      </div>

      <div className="grid items-center gap-4 md:mx-auto md:max-w-[940px] md:grid-cols-[minmax(0,560px)_minmax(0,340px)]">
        <svg viewBox="0 0 560 460" className="w-full" role="group" aria-label="مقطع نصفي لطبقات الأرض — خمس طبقات، كل واحدة قابلة للاختيار بلوحة المفاتيح">
          {/* خلفية القرص: يملأ الفراغ بين الأشرطة فيبقى القرص قرصًا لا حلقات */}
          <circle cx={CX} cy={CY} r={R_PX} fill="#0b0a09" />
          {[...bands].reverse().map(ring)}
          <circle cx={CX} cy={CY} r={R_PX} fill="none" stroke="#ffffff" strokeOpacity={0.18} strokeWidth={1} />

          {/* مقياس العمق: نصف قطر رأسي خارج القرص، بعلامات عند الحدود الحقيقية */}
          <g aria-hidden="true">
            <line x1={CX - R_PX - 26} y1={CY - R_PX} x2={CX - R_PX - 26} y2={CY} stroke="#ffffff" strokeOpacity={0.25} strokeWidth={1} />
            {ticks.map((d) => (
              <g key={d}>
                <line data-tick-km={d} x1={CX - R_PX - 26} y1={depthY(d)} x2={CX - R_PX - 18} y2={depthY(d)} stroke="#ffffff" strokeOpacity={d === 6371 ? 0.45 : 0.3} strokeWidth={1} />
                <text
                  x={CX - R_PX - 31}
                  y={depthY(d) + 3.2}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-bold"
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {d === 6371 ? "6371 كم" : String(d)}
                </text>
              </g>
            ))}
          </g>
        </svg>

        <div className="min-h-[92px]">
          <div
            data-testid="stage-hover"
            className="rounded-xl border border-white/10 bg-[#0b0d12]/95 px-3 py-2 text-[12px] leading-relaxed"
          >
            {shown ? (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-block size-2.5 rounded-full" style={{ background: shown.color }} />
                <b className="font-black text-white">{shown.name}</b>
                <span className="text-slate-300">العمق {shown.depthKm}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-300">حرارة {shown.temp}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-300">{shown.state}</span>
              </span>
            ) : (
              <span className="text-slate-400">مرّر على شريط أو انتقل إليه بلوحة المفاتيح لقراءته؛ انقر لاختياره.</span>
            )}
          </div>
          <ul className="mt-2 space-y-1">
            {bands.map((b) => (
              <li key={b.layer.id} className="flex items-center gap-2 text-[11px] font-bold">
                <span className="size-2.5 shrink-0 rounded-full" style={{ background: b.layer.color }} />
                <span className="text-slate-300">{b.layer.name}</span>
                <span className="text-slate-500" data-row-depth={`${Math.round(R_KM - b.rOuter)}–${Math.round(R_KM - b.rInner)}`}>— {Math.round(R_KM - b.rOuter)}–{Math.round(R_KM - b.rInner)} كم · {b.layer.temp}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
