import { useEffect, useMemo, useState } from "react";
import { readParam, writeParam, loadTab, saveTab } from "../utils/viewState";
import { Clock, Search, Sparkles, ArrowLeft, Layers3 } from "lucide-react";
import { PageHeader, Panel, Badge } from "./ui";
import { blip } from "../audio";

// ---------- البيانات: الأعمار بالمليون سنة (Ma) ----------
interface Unit {
  id: string;
  name: string;
  en: string;
  start: number;
  end: number;
  color: string;
  level: "eon" | "era" | "period";
  parent?: string;
  life: string;
  facts: string[];
}

// مصادر الأرقام في حقائق هذه الوحدات (كل رقم في نصّ يقرأه زائر يُتبَّع إلى مصدره):
// 541 مليون ← بداية دهر الحياة الظاهرة · https://en.wikipedia.org/wiki/Phanerozoic
// 470 مليون ← أولى النباتات البرية في الأوردوفيشي الأوسط · https://en.wikipedia.org/wiki/Evolutionary_history_of_plants
// 165 مليون ← مدى حكم الديناصورات · https://en.wikipedia.org/wiki/Dinosaur
// 20 مليون  ← مدّة الانفجار الكامبري · https://en.wikipedia.org/wiki/Cambrian_explosion
// 35% و70 سم ← ذروة أكسجين الكربوني وجناح الميغانيورا · https://en.wikipedia.org/wiki/Carboniferous · https://en.wikipedia.org/wiki/Meganeura
// 300 ألف و12 ألف ← الإنسان العاقل والزراعة · https://en.wikipedia.org/wiki/Homo_sapiens · https://en.wikipedia.org/wiki/History_of_agriculture
// 96% ← انقراض البرمي-الترياسي · https://en.wikipedia.org/wiki/Permian%E2%80%93Triassic_extinction_event
const UNITS: Unit[] = [
  {
    id: "hadean", name: "الجهنمي", en: "Hadean", start: 4600, end: 4000, color: "#7f1d1d", level: "eon",
    life: "لا حياة معروفة",
    facts: [
      "تشكّلت الأرض قبل نحو 4.54 مليار سنة من تجمّع الغبار والصخور حول الشمس.",
      "اصطدم بها جسم بحجم المريخ (ثيا) فانفصلت منه الصخور مكوّنة القمر.",
      "سطحها كان محيطاً من صهارة تبرد ببطء، والمطر لم يبدأ إلا بعد أن بردت القشرة.",
    ],
  },
  {
    id: "archean", name: "السحيق", en: "Archean", start: 4000, end: 2500, color: "#9a3412", level: "eon",
    life: "بكتيريا بدائية",
    facts: [
      "أقدم صخور معروفة على الأرض (أكاستا في كندا) عمرها نحو 4 مليارات سنة.",
      "ظهرت أول كائنات حية دقيقة في المحيطات، وبنَت الستروماتوليت.",
      "الغلاف الجوي كان بلا أكسجين تقريباً، والسماء بلون برتقالي من غاز الميثان.",
    ],
  },
  {
    id: "proterozoic", name: "البدائي", en: "Proterozoic", start: 2500, end: 541, color: "#c2410c", level: "eon",
    life: "طحالب وخلايا حقيقية النواة",
    facts: [
      "أكسدة الغلاف الجوي الكبرى قبل 2.4 مليار سنة: الأكسجين بدأ يتراكم بعد التمثيل الضوئي.",
      "تجمّعت القارات في كتلة عملاقة (رودينيا) ثم تفككت.",
      "شهد أطول وأقسى عصور جليدية، حتى وصل الجليد إلى خط الاستواء.",
    ],
  },
  {
    id: "phanerozoic", name: "الحياة الظاهرة", en: "Phanerozoic", start: 541, end: 0, color: "#0369a1", level: "eon",
    life: "حياة ظاهرة بالعين",
    facts: [
      "تبدأ بانفجار الكامبري حين ظهرت الكائنات ذات الأصداف والهياكل.",
      "كل الحياة الظاهرة بالعين المجردة تقع في هذا الدهر — أقل من 12% من عمر الأرض.",
      "انقسمت إلى ثلاث حقب: القديمة والوسطى والحديثة.",
    ],
  },
  {
    id: "paleozoic", name: "الحياة القديمة", en: "Paleozoic", start: 541, end: 252, color: "#0e7490", level: "era", parent: "phanerozoic",
    life: "أسماك، ثم برمائيات، ثم أول غابات",
    facts: [
      "بدأت بانفجار كامبري وانتهت بأكبر انقراض في التاريخ.",
      "خرجت الحياة من الماء: أولى النباتات البرية قبل 470 مليون سنة.",
      "تشكّلت بانجيا في نهايتها، وارتفعت جبال الأبالاش.",
    ],
  },
  {
    id: "mesozoic", name: "الحياة الوسطى", en: "Mesozoic", start: 252, end: 66, color: "#15803d", level: "era", parent: "phanerozoic",
    life: "ديناصورات وزواحف وبذور وأزهار",
    facts: [
      "عصر الديناصورات: حكمت الأرض 165 مليون سنة.",
      "تفككت بانجيا وفتح المحيط الأطلسي.",
      "انتهت بضربة كويكب تشيككسولوب قبل 66 مليون سنة.",
    ],
  },
  {
    id: "cenozoic", name: "الحياة الحديثة", en: "Cenozoic", start: 66, end: 0, color: "#a16207", level: "era", parent: "phanerozoic",
    life: "ثدييات، ثم البشر",
    facts: [
      "عصر الثدييات: امتلأت الأرض بالأنواع بعد انقراض الديناصورات.",
      "اصطدمت الهند بآسيا فرفعت الهيمالايا، وارتفعت جبال الألب.",
      "في آخر 2.6 مليون سنة تتابعت العصور الجليدية وظهر جنس هومو.",
    ],
  },
  // ---------- العصور ----------
  { id: "cambrian", name: "الكامبري", en: "Cambrian", start: 541, end: 485, color: "#155e75", level: "period", parent: "paleozoic", life: "ثلاثيات الفصوص، أولى الحبليات", facts: ["انفجار كامبري: ظهرت معظم شعب الحيوانات في نحو 20 مليون سنة فقط.", "أول عيون مركّبة وأصداف كلسية."] },
  { id: "ordovician", name: "الأوردوفيشي", en: "Ordovician", start: 485, end: 444, color: "#0e7490", level: "period", parent: "paleozoic", life: "مرجانيات، أول نباتات برية", facts: ["أولى النباتات البرية البدائية على أطراف المياه.", "انتهى بعصر جليدي قصير قتل كثيراً من الأحياء البحرية."] },
  { id: "silurian", name: "السيلوري", en: "Silurian", start: 444, end: 419, color: "#0891b2", level: "period", parent: "paleozoic", life: "أولى النباتات الوعائية وأول فقاريات برية", facts: ["نباتات وعائية قصيرة بدأت تغطي السهول الطينية.", "أول مفصلية (مثل عقارب صغيرة) تخرج إلى البر."] },
  { id: "devonian", name: "الديفوني", en: "Devonian", start: 419, end: 359, color: "#06b6d4", level: "period", parent: "paleozoic", life: "أسماك دروع، أولى البرمائيات، أولى الغابات", facts: ["يسمى عصر الأسماك: تنوّعت الأسماك الفكية بشكل هائل.", "أول غابات حقيقية من نباتات عالية."] },
  { id: "carboniferous", name: "الكربوني", en: "Carboniferous", start: 359, end: 299, color: "#22d3ee", level: "period", parent: "paleozoic", life: "غابات سرخسية وحشرات عملاقة", facts: ["معظم فحم العالم تكوّن من غابات مستنقعات هذا العصر.", "الأكسجين وصل إلى 35% فكبرت الحشرات: يعسوب بجناح 70 سم."] },
  { id: "permian", name: "البرمي", en: "Permian", start: 299, end: 252, color: "#67e8f9", level: "period", parent: "paleozoic", life: "زواحف ثديية الشكل، ثم انقراض شامل", facts: ["انقراض البرمي-الترياسي: اختفى نحو 96% من الأنواع البحرية.", "سببته ثورانات سيبيريا الضخمة وارتفاع حرارة الأرض."] },
  { id: "triassic", name: "الترياسي", en: "Triassic", start: 252, end: 201, color: "#166534", level: "period", parent: "mesozoic", life: "أولى الديناصورات والثدييات", facts: ["ظهرت أولى الديناصورات وأولى الثدييات الصغيرة في الوقت نفسه.", "بدأت بانجيا تتصدع."] },
  { id: "jurassic", name: "الجوراسي", en: "Jurassic", start: 201, end: 145, color: "#15803d", level: "period", parent: "mesozoic", life: "ديناصورات عملاقة", facts: ["عصر السوروبود والستيجوصور، وغابات صنوبرية واسعة.", "فتح المحيط الأطلسي واستقلال أمريكا الشمالية عن أفريقيا."] },
  { id: "cretaceous", name: "الطباشيري", en: "Cretaceous", start: 145, end: 66, color: "#4ade80", level: "period", parent: "mesozoic", life: "أزهار، نحل، تيرانوصور", facts: ["ظهرت النباتات الزهرية وانتشرت بسرعة مذهلة.", "انتهى بضربة كويكب عرضه 10 كم في تشيككسولوب بالمكسيك."] },
  { id: "paleogene", name: "الباليوجين", en: "Paleogene", start: 66, end: 23, color: "#a16207", level: "period", parent: "cenozoic", life: "إشعاع الثدييات، أولى الرئيسيات", facts: ["امتلأت الأرض بالثدييات بعد فراغ تركته الديناصورات.", "ظهرت الحيتان الأولى برياً ثم عادت إلى الماء."] },
  { id: "neogene", name: "النيوجين", en: "Neogene", start: 23, end: 2.6, color: "#ca8a04", level: "period", parent: "cenozoic", life: "أعشاب، قرود، أسلاف البشر", facts: ["انتشرت السهول العشبية، وهي التي دفعت أسلاف البشر للوقوف على قدمين.", "أُغلقت قناة بنما وربطت الأمريكتين."] },
  { id: "quaternary", name: "الرباعي", en: "Quaternary", start: 2.6, end: 0, color: "#facc15", level: "period", parent: "cenozoic", life: "هومو سابينس، ثم الحضارة", facts: ["تتابعت عصور جليدية كل نحو 100 ألف سنة.", "ظهر الإنسان العاقل قبل نحو 300 ألف سنة، والزراعة قبل 12 ألف سنة."] },
];

const EVENTS: { at: number; text: string }[] = [
  { at: 4540, text: "تشكّل الأرض" },
  { at: 4400, text: "أول محيطات سائلة" },
  { at: 3800, text: "أقدم صخور معروفة" },
  { at: 3500, text: "أقدم آثار حياة (ستروماتوليت)" },
  { at: 2400, text: "أكسدة الغلاف الجوي الكبرى" },
  { at: 2100, text: "أول خلايا حقيقية النواة" },
  { at: 720, text: "عصر جليد أرضي كامل" },
  { at: 541, text: "انفجار الكامبري" },
  { at: 470, text: "أول نباتات برية" },
  { at: 375, text: "أول رباعيات الأقدام" },
  { at: 252, text: "انقراض البرمي-الترياسي (96%)" },
  { at: 230, text: "أولى الديناصورات" },
  { at: 66, text: "انقراض الديناصورات" },
  { at: 2.6, text: "بداية العصور الجليدية الحديثة" },
  { at: 0.3, text: "ظهور الإنسان العاقل" },
  { at: 0.012, text: "بداية الزراعة" },
];

const TOTAL = 4600;
// الوحدة تُختار بالحجم، والصفحة نفسها تكتب عمر الأرض «4.6 مليار سنة» في ترويستها.
// كانت القائمة والبطاقة تكتبانه «4600 مليون سنة»: المقدار واحد على الشاشة الواحدة
// بوحدتين، والطالب يحوّل ذهنياً ليقارن سطراً بسطر.
const fmt = (ma: number) => {
  if (ma === 0) return "الآن";
  if (ma < 1) return `${Math.round(ma * 1000)} ألف سنة`;
  if (ma < 100) return `${ma.toFixed(ma < 10 ? 1 : 0)} مليون سنة`;
  if (ma < 1000) return `${Math.round(ma)} مليون سنة`;
  // منزلتان لا منزلة: 4600 ← «4.6» و4540 ← «4.54». بمنزلة واحدة كان سطر
  // «تشكّل الأرض» يقول 4.5 بينما الصفحة نفسها تقول 4.54 في سطر آخر — التقريب
  // يخترع خلافًا بين رقمين متفقين.
  const s = (ma / 1000).toFixed(2).replace(/\.?0+$/, "");
  return `${s.includes(".") ? s : `${s}.0`} مليار سنة`;
};

/** موضع الزمن على الشريط: خطي لكل عمر الأرض، أو مكبّر لدهر الحياة الظاهرة فقط */
function scaleAt(ma: number, zoom: boolean): number {
  if (zoom) {
    // 0 لا 100: الشريط يُقرأ من اليمين (الأقدم) إلى اليسار (الآن)، فالعمر 541 —
    // وهو حدّ النافذة نفسه، والعمر الذي يحمله «الكامبري» — يجب أن يقف عند الطرف
    // الأقدم. كان يعيد 100 فيقفز المؤشر إلى طرف «الآن»: قِيس 0.185% عند 540
    // و100% عند 541، أي أن مليون سنة واحدة تحرّك المؤشر عرض الشريط كله.
    if (ma >= 541) return 0;
    return ((541 - ma) / 541) * 100;
  }
  return ((TOTAL - ma) / TOTAL) * 100;
}

export default function TimeScale() {
  const [zoom, setZoom] = useState(() => loadTab("time-zoom", (s) => (typeof s === "boolean" ? s : null)) ?? false);
  useEffect(() => { saveTab("time-zoom", zoom); }, [zoom]);
  // ?era= : وحدة قابلة للمشاركة. قيمة غريبة تسقط إلى الافتراضي نفسه (الرباعي)، وهو اختيار التطبيق لا اختيار الرابط.
  const linked = UNITS.find((u) => u.id === readParam("era"));
  const [selected, setSelected] = useState<string>(linked?.id ?? "quaternary");
  const [age, setAge] = useState(linked?.start ?? 0);

  // رابط آخر إلى حقبة أخرى والصفحة مركّبة: الاختيار يتبع الرابط
  useEffect(() => {
    const onHash = () => {
      const u = UNITS.find((x) => x.id === readParam("era"));
      if (!u) return;
      setSelected((cur) => (cur === u.id ? cur : u.id));
      setAge(u.start);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const unit = UNITS.find((u) => u.id === selected) ?? UNITS[0];

  // عرض شريط الوحدات بالبكسل: اسم الوحدة يُرسم فقط إن اتسع له المقطع فعلًا.
  // الشريط نسبي (عرض المقطع = مدة الوحدة)، فعلى الهاتف يصير مقطع «الحياة الظاهرة»
  // 43px ويُقصّ الاسم في منتصفه. الاسم الكامل يظهر في بطاقة التفاصيل عند اللمس.
  const [barPx, setBarPx] = useState(0);
  useEffect(() => {
    const read = () => {
      const el = document.querySelector<HTMLElement>("[data-timebar]");
      if (el) setBarPx(el.clientWidth);
    };
    read();
    window.addEventListener("resize", read);
    window.addEventListener("orientationchange", read);
    return () => {
      window.removeEventListener("resize", read);
      window.removeEventListener("orientationchange", read);
    };
  }, [zoom]);

  const rows = useMemo(() => {
    const vis = (u: Unit) => (zoom ? u.end <= 541 && u.start >= 0 : true);
    const clampStart = (u: Unit) => (zoom ? Math.min(u.start, 541) : u.start);
    const width = (u: Unit) => {
      const s = clampStart(u);
      const e = u.end;
      if (zoom && u.start > 541) return 0;
      const span = zoom ? 541 : TOTAL;
      return ((s - e) / span) * 100;
    };
    return {
      eons: UNITS.filter((u) => u.level === "eon").map((u) => ({ u, w: width(u), vis: vis(u) })),
      eras: UNITS.filter((u) => u.level === "era").map((u) => ({ u, w: width(u), vis: vis(u) })),
      periods: UNITS.filter((u) => u.level === "period").map((u) => ({ u, w: width(u), vis: vis(u) })),
    };
  }, [zoom]);

  const pick = (u: Unit) => {
    setSelected(u.id);
    setAge(u.start);
    writeParam("era", u.id); // replaceState: انظر viewState.ts
    blip(600);
  };

  const ageUnit = useMemo(() => {
    const p = UNITS.find((u) => u.level === "period" && age <= u.start && age >= u.end);
    const e = UNITS.find((u) => u.level === "era" && age <= u.start && age >= u.end);
    const on = UNITS.find((u) => u.level === "eon" && age <= u.start && age >= u.end);
    return { period: p, era: e, eon: on };
  }, [age]);

  const nearEvents = useMemo(() => {
    return [...EVENTS].sort((a, b) => Math.abs(a.at - age) - Math.abs(b.at - age)).slice(0, 3);
  }, [age]);

  return (
    <div className="anim-page h-full overflow-y-auto">
      <PageHeader
        icon={Clock}
        title="المقياس الزمني الجيولوجي"
        sub="4.6 مليار سنة في شريط واحد: اضغط أي وحدة لقراءة ما حدث فيها، أو اسحب مؤشر الزمن لتسافر بين العصور."
        accent="#38bdf8"
      />

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="flex flex-col gap-4">
          <Panel title="الشريط الزمني" icon={Layers3}>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <button onClick={() => setZoom(false)} className={`btn !px-3 !py-1.5 !text-[12px] ${!zoom ? "bg-sky-400/20 text-sky-200 border border-sky-400/40" : "bg-white/5 text-slate-400 border border-white/10"}`}>
                كامل عمر الأرض
              </button>
              <button onClick={() => { setZoom(true); setAge((a) => Math.min(a, 541)); }} className={`btn !px-3 !py-1.5 !text-[12px] ${zoom ? "bg-sky-400/20 text-sky-200 border border-sky-400/40" : "bg-white/5 text-slate-400 border border-white/10"}`}>
                تكبير دهر الحياة الظاهرة
              </button>
              <span className="text-[13px] font-bold muted-ink">
                {zoom ? "541 مليون سنة → الآن" : "4.6 مليار سنة → الآن"}
              </span>
            </div>

            <p id="time-desc" className="sr-only">شريط أفقي عرض كل وحدة فيه بنسبة مدة الوحدة الحقيقية من عمر الأرض. اضغط أي وحدة لقراءة تفاصيلها، أو استخدم زر تكبير دهر الحياة الظاهرة.</p>
            {/* شرائط الدهور والحقب والعصور */}
            <div className="space-y-1.5">
              {((zoom
                ? [{ key: "eons", h: "h-[46px]", label: "الدهر" }, { key: "eras", h: "h-[46px]", label: "الحقبة" }, { key: "periods", h: "h-[46px]", label: "العصر" }]
                : [{ key: "eons", h: "h-[46px]", label: "الدهر" }]
              ) as { key: "eons" | "eras" | "periods"; h: string; label: string }[]).map((row) => (
                <div key={row.key} className="flex items-center gap-2">
                  <span className="w-10 shrink-0 text-[13px] font-black muted-ink">{row.label}</span>
                  <div data-timebar role="img" aria-label={`شريط ${row.label} بنسب مدتها الحقيقية`} aria-describedby="time-desc" className={`flex flex-1 ${row.h} overflow-hidden rounded-lg border border-white/[0.07] bg-black/30`}>
                    {(rows[row.key] as { u: Unit; w: number; vis: boolean }[]).filter((r) => r.vis && r.w > 0).map(({ u, w }) => {
                      const on = u.id === selected;
                      return (
                        <button key={u.id} onClick={() => pick(u)} title={`${u.name} — ${fmt(u.start)} إلى ${fmt(u.end)}`}
                          style={{ width: `${w}%`, background: `${u.color}${on ? "ff" : "cc"}`, boxShadow: on ? "inset 0 0 0 2px #fff" : undefined }}
                          className="group relative h-full cursor-pointer overflow-hidden border-s border-black/40 transition-all hover:brightness-125">
                          {w > 6 && (w / 100) * barPx >= 40 && (
                            <span className="block truncate px-1 text-[13px] font-black leading-none text-white/95" style={{ direction: "rtl" }}>{u.name}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {!zoom && (
              <p className="mt-2 rounded-lg bg-amber-400/10 px-2.5 py-1.5 text-[15px] font-bold leading-relaxed text-amber-200/90">
                في هذا المقياس تتكدّس الحقب والعصور كلها في آخر 12% من الشريط. اضغط «تكبير دهر الحياة الظاهرة» لرؤيتها.
              </p>
            )}

            {/* مؤشر الزمن */}
            <div className="mt-4">
              <div className="mb-1 flex items-center justify-between text-[12px]">
                <span className="font-black text-slate-300">مؤشر الزمن</span>
                <span className="scene-tag text-ember">{fmt(age)}</span>
              </div>
              <div className="relative h-6">
                <div className="absolute inset-x-0 top-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-gradient-to-l from-sky-400/70 to-sky-400/20" style={{ width: `${scaleAt(age, zoom)}%`, marginInlineStart: 0 }} />
                </div>
                <div className="absolute top-0 h-6 w-0.5 bg-sky-300 shadow-[0_0_10px_#38bdf8]" style={{ insetInlineStart: `calc(${scaleAt(age, zoom)}% - 1px)` }} />
              </div>
              <input type="range" dir="ltr" min={0} max={zoom ? 541 : TOTAL} step={1} value={Math.min(age, zoom ? 541 : TOTAL)}
                onChange={(e) => setAge(parseInt(e.target.value, 10))}
                aria-label="عمر بالماليين السنين" aria-valuetext={fmt(age)} className="geo-slider mt-1 w-full" />
              <div dir="ltr" className="flex justify-between text-[13px] font-bold muted-ink">
                {zoom
                  ? <><span>الآن</span><span>270 مليون</span><span>541 مليون سنة</span></>
                  : <><span>الآن</span><span>2.5 مليار</span><span>4.6 مليار سنة</span></>}
              </div>
            </div>

            <div className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3">
              <p className="text-[15px] font-black text-slate-200">
                قبل {fmt(age)}: <span className="text-sky-300">{ageUnit.eon?.name}</span> ← <span className="text-emerald-300">{ageUnit.era?.name ?? "—"}</span> ← <span className="text-amber-300">{ageUnit.period?.name ?? "—"}</span>
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {nearEvents.map((e) => (
                  <span key={e.text} className="rounded-lg bg-white/[0.06] px-2 py-1 text-[13px] font-bold text-slate-300">
                    {fmt(e.at)}: {e.text}
                  </span>
                ))}
              </div>
            </div>
          </Panel>
        </div>

        {/* تفاصيل الوحدة */}
        <div className="flex flex-col gap-4">
          <Panel live title="الوحدة المختارة" icon={Search}>
            <div className="rounded-2xl border p-3" style={{ borderColor: `${unit.color}66`, background: `${unit.color}14` }}>
              <div className="flex items-center justify-between gap-2">
                <h3 data-selected-unit className="font-display text-lg font-black text-white">{unit.name}</h3>
                <Badge color={unit.color}>{unit.level === "eon" ? "دهر" : unit.level === "era" ? "حقبة" : "عصر"}</Badge>
              </div>
              <p className="mt-0.5 text-[15px] font-bold text-slate-400" dir="ltr">{unit.en}</p>
              <p className="mt-2 text-[15px] font-bold text-slate-200">
                من {fmt(unit.start)} إلى {fmt(unit.end)}
              </p>
              <p className="text-[15px] font-bold muted-ink">
                المدة: {unit.start - unit.end >= 10 ? `${Math.round(unit.start - unit.end)} مليون سنة` : unit.start - unit.end >= 1 ? `${(unit.start - unit.end).toFixed(1)} مليون سنة` : `${Math.round((unit.start - unit.end) * 1000)} ألف سنة`}
              </p>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-300">
                <span className="font-black text-slate-400">الحياة: </span>{unit.life}
              </p>
            </div>
            <ul className="mt-3 space-y-2">
              {unit.facts.map((f) => (
                <li key={f} className="flex gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-[12px] leading-[1.85] text-slate-300">
                  <Sparkles className="mt-1 size-3.5 shrink-0 text-sky-300" />{f}
                </li>
              ))}
            </ul>
            <button onClick={() => setAge(unit.start)} className="btn mt-3 w-full !px-3 !py-2 !text-[12px] bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10">
              <ArrowLeft className="size-3.5" /> اذهب إلى بداية هذه الوحدة
            </button>
          </Panel>

          <Panel title="لماذا التكبير مهم؟" icon={Clock}>
            <p className="text-[15px] leading-[1.9] text-slate-300">
              في الشريط الكامل يبدو دهر الحياة الظاهرة شريطاً رفيعاً لا يكاد يُرى، مع أن كل الديناصورات والبشر والنباتات وُجدوا فيه. جرّب زر التكبير: آخر 541 مليون سنة فقط — أي 12% من عمر الأرض — تحتوي كل تاريخ الحياة الظاهرة.
            </p>
            <p className="mt-2 text-[15px] font-bold muted-ink">
              كل عرض زمني جيولوجي يواجه هذه المشكلة: نصف عمر الأرض يقع في الدهرين الجهنمي والسحيق قبل أي حياة معروفة.
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
