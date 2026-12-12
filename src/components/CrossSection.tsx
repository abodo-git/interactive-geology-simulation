import { useEffect, useMemo, useState } from "react";
import { earthLayers, coreBoundaries, type EarthLayer } from "../data/content";
import type { Interior } from "./InteriorLab";

// مخطط المقطع: قرص مسطّح، أشرطة متحدة المركز عند حدودها الحقيقية في العمق،
// والقشرة وحدها مرسومة أعرض كي تُرى — والرقم مطبوع.
// لماذا SVG: الكرة تُرى بميل، والميل يضغط كل شريط بنسبة واحدة فيبدو المقطع
// بيضاويًا وتُقرأ النواة الداخلية كرةً مضغوطة. هنا لا ميل ولا منظور: النسب
// كما هي في الجدول، والحدود هي ما يُقرأ.
const R_KM = 6371;
const CRUST_EXTRA_KM = 191; // 0.3 من وحدة نصف القطر (10 وحدات = 6371 كم)
const R_PX = 185;
const CX = 646;
const CY = 235;
const PX = R_PX / R_KM;
// أرضية اللمس 44 بكسل على الشاشة. أصغر مقياس مقيس للـSVG هو 0.7406 (314 بكسل
// عرضًا لـviewBox عرضه 424 على 360، قياس 2026-12-10)، فقرص 44 بكسل = 44/0.7406
// = 59.4 وحدة viewBox. على شاشة أعرض يكبر القرص مع الرسم، فلا يصغر عن 44 أبدًا.
const HIT_MIN_U = 44 / 0.7406;
// شريط المقياس: طوله مشتقّ من نصف القطر المرسوم، لا رقم بالبكسل. القرص يكبر
// ويصغر مع الإطار، وشريط مكتوب يدويًا يصير كاذبًا في أول تصغير.
const SCALE_BAR_KM = 1000;
const SCALE_BAR_UNITS = R_PX * (SCALE_BAR_KM / R_KM);
const LEGEND_RIGHT = 350;
const LEGEND_Y = 146;
// نقطة على حافة القشرة عند 150°: أعلى يسار القرص، حيث يخرج الخط الدالّ
const CRUST_ANCHOR: [number, number] = [CX - R_PX * Math.cos(Math.PI / 9), CY - R_PX * Math.sin(Math.PI / 9)];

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
  // على شاشة ضيّقة يُقصّ الإطار حول القرص وحده، وتُعرض الصفوف نصًّا عاديًا:
  // رسم بعرض 1150 داخل 320 بكسل يجعل النصّ 4 بكسل، والخط الدالّ خطًّا باهتًا.
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    // الحدّ مقيس لا مستدير: عند 1120 بكسل يصير اسم الطبقة 10 بكسل، وهو
    // أصغر مقروء مقبول؛ فوقه يكبر، تحته يهبط إلى 9.1 عند 1024 و7.8 عند 900.
    const mq = window.matchMedia("(max-width: 1119px)");
    const on = () => setCompact(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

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
  const ticks = [0, 660, interior.cmbDepth, interior.icbDepth, 6371];
  // مدى العمق من الشريط المرسوم لا من نصّ الطبقة: نصّ `depthKm` هو المرجع
  // الثابت، والشريط يتحرّك مع منزلق المختبر. ثلاثة أسطح تقرأ هذا الرقم —
  // الأسطورة، واسم الشريط لقارئ الشاشة، ولوحة التفاصيل — فتُقرأ من دالّة
  // واحدة، وإلا قرأ الطالب 2750 في الأسطورة و2891 في اللوحة تحتها.
  const depthText = (b: Band) => `${Math.round(R_KM - b.rOuter)}–${Math.round(R_KM - b.rInner)}`;
  const bandOf = (id: string | undefined) => bands.find((b) => b.layer.id === id) ?? null;

  // شريط أصغر من 44 بكسل على الشاشة يحتاج قرص لمس شفّافًا، ويحتاج أن يُرسم
  // أخيرًا كي يعلو جيرانه (انظر ترتيب الرسم في الـsvg).
  const needsHitDisc = (b: Band) => ((b.drawOuter + b.drawInner) / 2) * PX * 2 < HIT_MIN_U;

  const ring = (b: Band) => {
    const rMid = ((b.drawOuter + b.drawInner) / 2) * PX;
    const w = Math.max(0.6, (b.drawOuter - b.drawInner) * PX);
    const isOn = shown?.id === b.layer.id;
    return (
      <g
        key={b.layer.id}
        role="button"
        tabIndex={0}
        aria-label={`${b.layer.name}: العمق ${depthText(b)} كم، الحرارة ${b.layer.temp}، ${b.layer.state}`}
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
        {/* قرص لمس شفّاف حين يكون الشريط المرسوم أصغر من 44 بكسل: النواة الداخلية
            وحدها اليوم (26.257 على 360). الشريط نفسه لا يكبر — الرسم معلومة،
            والمقاس المعلومة الأخرى. القرص لا يُرسم: fill=none وpointer-events=all
            فيصير صندوق المجموعة 44 دون أن يتغيّر بكسل واحد على الشاشة.
            وما لا يفعله: الأشرطة المحيطة تُرسم بعده فتعلوه حيث تتقاطع، فالنواة
            تظلّ أصغر من 44 في اتجاه الجيران، والصندوق 44 صادق في الاتجاه الذي
            لا يزاحمها فيه أحد. هذا حدّ القياس بالصندوق على أشكال متحدة المركز،
            وهو مكتوب هنا لا متروك ليُكتشف. */}
        {rMid * 2 < HIT_MIN_U && (
          <circle cx={CX} cy={CY} r={HIT_MIN_U / 2} fill="none" pointerEvents="all" />
        )}
        {/* الشريط المرسوم نفسه يحمل اسمًا: الحلقة التي تُقاس. القرص الشفّاف
            فوقه ليس رسمًا، ومَن يأخذ أوّل <circle> في المجموعة يأخذ القرص حين
            يوجد ويقرأ شريطًا سماكته صفر. الاسم يجعل القياس يتبع ما يُرسم. */}
        <circle
          data-band-ring=""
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
    <section className="anim-page order-2 rounded-2xl border border-white/[0.07] bg-[#05060a] p-3 md:p-4" aria-labelledby="xs-title">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="xs-title" className="font-display text-sm font-black text-white">مقطع الأرض بمقياسه الحقيقي</h2>
        <p className="text-[15px] font-bold text-slate-400">
          مقطع كامل من السطح إلى المركز، والخمس طبقات بحدودها الحقيقية في العمق. القشرة وحدها مرسومة أعرض من الحقيقة كي تُرى، ورقمها عند شريطها.
          {Math.abs(interior.cmbDepth - coreBoundaries.cmbDepth) > 10 || Math.abs(interior.icbDepth - coreBoundaries.icbDepth) > 10
            ? ` · وحدّا اللب كما ضبطتهما في المختبر: ${interior.cmbDepth} و${interior.icbDepth} كم`
            : ""}
        </p>
      </div>

      <svg viewBox={compact ? `${CX - 212} ${CY - 212} 424 480` : "0 0 1150 470"} className={compact ? "mx-auto w-full" : "w-full"} style={compact ? { maxWidth: "min(100%, 48vh, 480px)" } : undefined} role="group" aria-label="مقطع نصفي لطبقات الأرض — خمس طبقات، كل واحدة قابلة للاختيار بلوحة المفاتيح">
        {/* خلفية القرص: يملأ الفراغ بين الأشرطة فيبقى القرص قرصًا لا حلقات */}
        <circle cx={CX} cy={CY} r={R_PX} fill="#0b0a09" />
        {/* ترتيب الرسم: الأكبر أولًا كما كان. والأشرطة التي قرص لمسها شفّاف
            (النواة اليوم) تُرسم أخيرًا، لأن القرص الشفّاف يُصيب ما تحته: لو
            رُسمت النواة أولًا لعلت الأشرطةُ المحيطةُ قرصَها، فلم يصل الإصبع
            إليها في اتجاه جيرانها — 44 في الصندوق و26 في الإصبع. */}
        {[...bands].reverse().filter((b) => !needsHitDisc(b)).map(ring)}
        {[...bands].reverse().filter(needsHitDisc).map(ring)}
        <circle cx={CX} cy={CY} r={R_PX} fill="none" stroke="#ffffff" strokeOpacity={0.18} strokeWidth={1} />

        {/* شريط المقياس: ألف كيلومتر بالطول الذي يستحقّه على هذا القرص */}
        <g data-scale-bar={SCALE_BAR_KM} data-scale-units={SCALE_BAR_UNITS.toFixed(2)}>
          <line data-scale-bar-line="" x1={CX - SCALE_BAR_UNITS / 2} y1={CY + R_PX + (compact ? 40 : 24)} x2={CX + SCALE_BAR_UNITS / 2} y2={CY + R_PX + (compact ? 40 : 24)} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={1.4} />
          <line x1={CX - SCALE_BAR_UNITS / 2} y1={CY + R_PX + (compact ? 36 : 20)} x2={CX - SCALE_BAR_UNITS / 2} y2={CY + R_PX + (compact ? 44 : 28)} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={1.4} />
          <line x1={CX + SCALE_BAR_UNITS / 2} y1={CY + R_PX + (compact ? 36 : 20)} x2={CX + SCALE_BAR_UNITS / 2} y2={CY + R_PX + (compact ? 44 : 28)} stroke="#ffffff" strokeOpacity={0.55} strokeWidth={1.4} />
          <text data-scale-bar-label="" x={CX + SCALE_BAR_UNITS / 2 + 10} y={CY + R_PX + (compact ? 43.6 : 27.6)} textAnchor="start" direction="ltr" className={`font-bold ${compact ? "fill-slate-300 text-[15px]" : "fill-slate-900 text-[15px]"}`} style={{ fontVariantNumeric: "tabular-nums", paintOrder: "stroke", stroke: "#05060a", strokeWidth: 3, strokeLinejoin: "round" }}>{SCALE_BAR_KM} كم</text>
        </g>

        {/* القشرة: سماكتها الحقيقية عند شريطها نفسه. التضخيم يخصّها وحدها،
            فنقول الرقم عندها لا في سطر بعيد. على الشاشة الضيّقة لا يبقى لها
            موضع خارج القرص، فتُكتب تحت شريط المقياس بدلًا من خط دالّ. */}
        {compact ? null : (
          <g aria-hidden="true">
            <line x1={CX - R_PX * Math.cos(Math.PI / 4)} y1={CY + R_PX * Math.sin(Math.PI / 4)} x2={CX - R_PX * Math.cos(Math.PI / 4) - 34} y2={CY + R_PX * Math.sin(Math.PI / 4) + 26} stroke="#ffffff" strokeOpacity={0.3} strokeWidth={1} />
            <circle cx={CX - R_PX * Math.cos(Math.PI / 4)} cy={CY + R_PX * Math.sin(Math.PI / 4)} r={2.2} fill="#ffffff" fillOpacity={0.5} />
            <text data-crust-note={true} x={CX - R_PX * Math.cos(Math.PI / 4) - 40} y={CY + R_PX * Math.sin(Math.PI / 4) + 29} textAnchor="start" direction="rtl" className={`text-[15px] font-bold ${compact ? "fill-slate-300" : "fill-slate-900"}`}>
              القشرة {(crust ? crust.rOuter - crust.rInner : 35).toFixed(0)} كم، مرسومة {crustFactor.toFixed(1)} أضعافها
            </text>
          </g>
        )}

        {/* مقياس العمق: نصف قطر رأسي خارج القرص، بعلامات عند الحدود الحقيقية */}
        <g aria-hidden="true" className={compact ? "hidden" : ""}>
          {/* الوحدة والاتجاه على المحور نفسه: أربعة أرقام بلا وحدة تُقرأ
              ارتفاعًا، والخطّ يقيس نصف قطر إلى الداخل من السطح. */}
          <text x={CX + R_PX + 33} y={CY - R_PX - 12} textAnchor="start" direction="ltr" className="fill-slate-400 text-[15px] font-bold" style={{ paintOrder: "stroke", stroke: "#05060a", strokeWidth: 3, strokeLinejoin: "round" }}>العمق من السطح (كم)</text>
          <text x={CX + R_PX + 33} y={CY + 26} textAnchor="start" direction="ltr" className="fill-slate-500 text-[15px] font-bold" style={{ paintOrder: "stroke", stroke: "#05060a", strokeWidth: 3, strokeLinejoin: "round" }}>المركز</text>
          <line x1={CX + R_PX + 26} y1={CY - R_PX} x2={CX + R_PX + 26} y2={CY} stroke="#ffffff" strokeOpacity={0.25} strokeWidth={1} />
          {ticks.map((d) => (
            <g key={d}>
              <line data-tick-km={d} x1={CX + R_PX + 26} y1={depthY(d)} x2={CX + R_PX + 18} y2={depthY(d)} stroke="#ffffff" strokeOpacity={d === 6371 ? 0.45 : 0.3} strokeWidth={1} />
              <text
                x={CX + R_PX + 33}
                y={depthY(d) + 3.2}
                textAnchor="start"
                className="fill-slate-400 text-[15px] font-bold"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {String(d)}
              </text>
            </g>
          ))}
        </g>

        {/* أسطورة داخل المخطط: الصفوف جزء من الرسم لا عمود منفصل عنه، وخط دالّ
            يصل القشرة بصفها. aria-hidden: الأشرطة نفسها تحمل الاسم والعمق
            والحرارة والحالة، فالقارئ الصوتي يسمعها مرة واحدة لا مرتين. */}
        <g aria-hidden="true" className={compact ? "hidden" : ""}>
          <line x1={CRUST_ANCHOR[0]} y1={CRUST_ANCHOR[1]} x2={LEGEND_RIGHT + 14} y2={LEGEND_Y - 3} stroke="#ffffff" strokeOpacity={0.3} strokeWidth={1} />
          <circle cx={CRUST_ANCHOR[0]} cy={CRUST_ANCHOR[1]} r={2.2} fill="#ffffff" fillOpacity={0.5} />
          {bands.map((b, i) => {
            const y = LEGEND_Y + i * 42;
            return (
              <g key={b.layer.id}>
                <rect x={LEGEND_RIGHT} y={y - 9} width={9} height={9} rx={2} fill={b.layer.color} />
                <text x={LEGEND_RIGHT - 14} y={y} textAnchor="start" direction="rtl" className="fill-slate-200 text-[15px] font-black">{b.layer.name}</text>
                {/* المدى سطر مستقلّ باتجاه LTR: خلطه بنص عربي في سطر واحد
                    يعيد ترتيبه فيُقرأ «35–0» بدل «0–35» */}
                <text data-row-depth={depthText(b)} x={LEGEND_RIGHT - 14} y={y + 13} textAnchor="start" direction="ltr" className="fill-slate-400 text-[15px] font-bold" style={{ fontVariantNumeric: "tabular-nums", paintOrder: "stroke", stroke: "#05060a", strokeWidth: 4, strokeLinejoin: "round" }}>
                  {Math.round(R_KM - b.rOuter)}–{Math.round(R_KM - b.rInner)} كم
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      {compact && (
        <ul className="mx-auto mt-1 w-full max-w-[420px] space-y-1">
          {bands.map((b) => (
            <li key={b.layer.id} className="flex flex-wrap items-center gap-2 text-[12px] font-bold">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: b.layer.color }} />
              <span className="text-slate-200">{b.layer.name}</span>
              <span data-row-depth={depthText(b)} className="text-slate-400">
                <span dir="ltr">{Math.round(R_KM - b.rOuter)}–{Math.round(R_KM - b.rInner)}</span> كم
              </span>
              {b.layer.id === "crust" && (
                <span data-crust-note={true} className="muted-ink">· مرسومة {crustFactor.toFixed(1)} أضعافها</span>
              )}
            </li>
          ))}
        </ul>
      )}

      <div
        data-testid="stage-hover"
        className="mt-1 rounded-xl border border-white/10 bg-[#0b0d12]/95 px-3 py-2 text-[12px] leading-relaxed"
      >
        {shown ? (
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="inline-block size-2.5 rounded-full" style={{ background: shown.color }} />
            <b className="font-black text-white">{shown.name}</b>
            <span className="text-slate-300">العمق {bandOf(shown.id) ? `${depthText(bandOf(shown.id)!)} كم` : shown.depthKm}</span>
            <span className="muted-ink">·</span>
            <span className="text-slate-300">حرارة {shown.temp}</span>
            <span className="muted-ink">·</span>
            <span className="text-slate-300">{shown.state}</span>
          </span>
        ) : (
          <span className="text-slate-400">مرّر على شريط أو انتقل إليه بلوحة المفاتيح لقراءته؛ انقر لاختياره.</span>
        )}
      </div>
    </section>
  );
}
