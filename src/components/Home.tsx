import { SECTION } from "../data/copy.ts";
import { Layers, Flame, Activity, Globe2, BrainCircuit, BookOpenText, ScrollText, ShieldCheck, ArrowLeft, Sparkles, Volume2, MousePointer2, Move3d, Radio, RefreshCw, Clock, Compass, FileText, FileKey, GraduationCap, MonitorPlay, CalendarClock } from "lucide-react";
import type { PageId } from "../App";
import { questionsFor } from "../data/worksheet";
import { quiz, glossary, earthLayers, plates, quakeMaxMw, volcanoVeiMax } from "../data/content";
import { teachingNotes } from "../data/teaching";

const modules: { id: PageId; icon: typeof Layers; title: string; desc: string; accent: string; tag: string }[] = [
  { id: "layers", icon: Layers, title: SECTION.layers, desc: "كرة مقطعة تكشف النواة والوشاح مع مقياس تفكيك طبقي وبيانات حرارية حية", accent: "#fb923c", tag: "محاكاة 3D" },
  { id: "volcano", icon: Flame, title: "مختبر البراكين", desc: "تحكّم بالسيليكا وضغط الغاز وافجِر سحب الرماد والقنابل النارية وأنهار الحمم", accent: "#f97316", tag: "محاكاة فيزيائية" },
  { id: "quake", icon: Activity, title: SECTION.quakeSim, desc: "ثلاثة أنواع من الفوالق، مقياس العزم، مبانٍ تتشقق وتنهار واقعياً وسيزموجراف حي", accent: "#ef4444", tag: "محاكاة 3D" },
  { id: "plates", icon: Globe2, title: "الصفائح التكتونية", desc: "كرة أرضية بالحدود الفعلية للصفائح وأسهم الانجراف القاري وسرعاته", accent: "#38bdf8", tag: "نموذج تفاعلي" },
  { id: "waves", icon: Radio, title: "مختبر الموجات الزلزالية", desc: "ثلاث محطات رصد وفارق زمني بين P وS — حدّد موقع المركز السطحي بنفسك كما تفعل شبكات الرصد", accent: "#22d3ee", tag: "تمرين تفاعلي" },
  { id: "rock", icon: RefreshCw, title: SECTION.rockCycle, desc: "اضغط العمليات بنفسك: صهارة تتبلور، وجبل يتفتت، ورسوبيات تتحول — دورة لا تنتهي", accent: "#a78bfa", tag: "نموذج تفاعلي" },
  { id: "time", icon: Clock, title: "المقياس الزمني", desc: "4.6 مليار سنة في شريط واحد: تنقّل بين الدهور والعصور وشاهد ما كان يحدث", accent: "#38bdf8", tag: "خط زمني" },
  { id: "quiz", icon: BrainCircuit, title: "اختبار المفاهيم", desc: `${quiz.length} سؤالاً علمياً مع شرح فوري وتقييم ذكي لمستواك`, accent: "#fbbf24", tag: "تقييم" },
  { id: "glossary", icon: BookOpenText, title: "الموسوعة الجيولوجية", desc: `${glossary.length} مصطلحًا علميًا مع أمثلة واقعية وبحث فوري`, accent: "#4ade80", tag: "مرجع" },
  { id: "history", icon: ScrollText, title: "الكوارث التاريخية", desc: "من فيزوف إلى توهوكو — قصص الكوارث الكبرى ودروسها", accent: "#c084fc", tag: "قصص" },
  { id: "safety", icon: ShieldCheck, title: "دليل السلامة", desc: "إجراءات مثبتة تنقذ الأرواح قبل وأثناء وبعد الزلازل والبراكين", accent: "#34d399", tag: "إرشاد" },
];

export default function Home({ go, startTour, openSheet }: { go: (p: PageId) => void; startTour?: () => void; openSheet?: (p: PageId, withKey: boolean) => void }) {
  return (
    <div className="anim-page h-full overflow-y-auto">
      {/* البطل */}
      <div className="hero relative overflow-hidden rounded-3xl border border-white/[0.08]" style={{ minHeight: 420 }}>
        <picture>
          <source type="image/avif" srcSet={`./hero-800.avif 800w, ./hero-1600.avif 1600w`} sizes="100vw" />
          <source type="image/webp" srcSet={`./hero-800.webp 800w, ./hero-1600.webp 1600w`} sizes="100vw" />
          <img src="./hero-fallback.jpg" alt="ثوران بركاني" fetchPriority="high" decoding="async" className="absolute inset-0 h-full w-full object-cover" />
        </picture>
        <div className="hero-veil absolute inset-0" style={{ background: "rgba(8,9,13,0.52)" }} />
        <div className="hero-veil absolute inset-0" style={{ background: "radial-gradient(ellipse 90% 70% at 50% 110%, rgba(249,115,22,0.22), transparent 60%)" }} />
        <div className="relative z-10 flex min-h-[420px] flex-col items-center justify-center px-6 py-14 text-center">
          <div className="anim-fade-up mb-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-4 py-1.5 text-[12px] font-bold text-orange-200 backdrop-blur-md">
            <Sparkles className="size-3.5 text-ember" /> منصة علوم الأرض التفاعلية — نسخة ثلاثية الأبعاد
          </div>
          <h1 className="anim-fade-up font-display text-4xl md:text-6xl font-black text-white leading-[1.15]" style={{ animationDelay: "80ms" }}>
            جيـولاب
            <span className="block mt-2 text-2xl md:text-4xl font-black text-orange-300">رحلة إلى قلب الأرض الناري</span>
          </h1>
          <p className="anim-fade-up mt-4 max-w-2xl text-[15px] md:text-base font-medium leading-relaxed text-slate-300" style={{ animationDelay: "160ms" }}>
            محاكاة فيزيائية واقعية لطبقات الأرض والزلازل والبراكين والصفائح التكتونية — مع مؤثرات جزيئية حية، أصوات مولّدة فيزيائياً، ومستشار ذكي يجيب عن أسئلتك فوراً.
          </p>
          <div className="anim-fade-up mt-7 flex flex-wrap items-center justify-center gap-3" style={{ animationDelay: "240ms" }}>
            <button onClick={() => go("quake")} className="btn btn-danger !px-7 !py-3.5 !text-base">
              <Activity className="size-5" /> ابدأ بمحاكي الزلازل <ArrowLeft className="size-4" />
            </button>
            {startTour && (
              <button onClick={startTour} className="btn !px-7 !py-3.5 !text-base bg-white/10 text-white border border-white/20 hover:bg-white/20 backdrop-blur-md">
                <Compass className="size-5" /> جولة سريعة في المنصة
              </button>
            )}
            <button onClick={() => go("layers")} className="btn !px-7 !py-3.5 !text-base bg-white/10 text-white border border-white/20 hover:bg-white/20 backdrop-blur-md">
              <Layers className="size-5" /> استكشف طبقات الأرض
            </button>
          </div>
          <div className="anim-fade-up mt-8 grid grid-cols-2 md:grid-cols-4 gap-3 w-full max-w-3xl" style={{ animationDelay: "320ms" }}>
            {[
              { k: "layers", v: String(earthLayers.length), l: "طبقات أرضية قابلة للاستكشاف" },
              { k: "mw", v: String(quakeMaxMw), l: "أقصى قوة زلزال بالمحاكاة (Mw)" },
              { k: "plates", v: String(plates.length), l: "صفيحة تكتونية بحركتها الحقيقية" },
              { k: "vei", v: String(volcanoVeiMax), l: "أقصى مؤشر انفجار بركاني بالمحاكاة VEI" },
            ].map((s) => (
              <div key={s.l} className="rounded-2xl border border-white/12 bg-black/45 px-4 py-3 backdrop-blur-md">
                <div data-stat={s.k} className="font-display text-2xl font-black text-ember">{s.v}</div>
                <div className="mt-0.5 text-[11px] font-bold leading-snug text-slate-300">{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* أدوات المعلم: أربعة مخارج كان المعلم يصلها بكتابة رابط فقط */}
      <div className="mt-6 mb-2 flex items-center gap-2">
        <GraduationCap className="size-5 text-leaf" />
        <h2 className="font-display text-xl font-black text-white">أدوات المعلم</h2>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
        <a href="#/present" className="glass rounded-2xl border border-white/10 p-4 transition-colors hover:border-ember/40">
          <MonitorPlay className="size-5 text-ember" />
          <h3 className="mt-2 font-display text-[15px] font-black text-white">عرض على الشاشة</h3>
          <p className="mt-1 text-[12.5px] font-medium leading-relaxed text-slate-400">سؤال واحد يملأ الشاشة: مسافة تكشف الإجابة وشرحها، والسهم ينتقل.</p>
        </a>
        <a href="#/handout" className="glass rounded-2xl border border-white/10 p-4 transition-colors hover:border-leaf/40">
          <FileText className="size-5 text-leaf" />
          <h3 className="mt-2 font-display text-[15px] font-black text-white">ورقة مراجعة</h3>
          <p className="mt-1 text-[12.5px] font-medium leading-relaxed text-slate-400">مصطلحات الموسوعة بتعريفها ومثالها، لكل تصنيف، جاهزة للطباعة على A4.</p>
        </a>
        <a href="#/worksheet/mix?m=layers,volcano&n=4" className="glass rounded-2xl border border-white/10 p-4 transition-colors hover:border-wave/40">
          <Layers className="size-5 text-wave" />
          <h3 className="mt-2 font-display text-[15px] font-black text-white">ورقة مختلطة</h3>
          <p className="mt-1 text-[12.5px] font-medium leading-relaxed text-slate-400">أسئلة من أكثر من وحدة في ورقة واحدة، مع مفتاحها، ورابط يعيد الورقة نفسها.</p>
        </a>
        <button onClick={() => go("quiz")} className="glass cursor-pointer rounded-2xl border border-white/10 p-4 text-right transition-colors hover:border-ember/40">
          <BrainCircuit className="size-5 text-ember" />
          <h3 className="mt-2 font-display text-[15px] font-black text-white">اختبار المفاهيم</h3>
          <p className="mt-1 text-[12.5px] font-medium leading-relaxed text-slate-400">{quiz.length} سؤالًا بشرح لكل إجابة، مع تصحيح فوري ونتيجة محفوظة.</p>
        </button>
      </div>

      <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
        <a href="#/note" className="flex items-center gap-2 rounded-xl border border-leaf/25 bg-leaf/[0.06] px-3 py-2.5 text-[12.5px] font-bold text-leaf transition-colors hover:bg-leaf/15">
          <GraduationCap className="size-4 shrink-0" />
          ملاحظة المعلم لكل وحدة: ما يخطئ فيه الطلاب، وحركة صفّية، وسؤال للتحقق
          <ArrowLeft className="ms-auto size-3.5 shrink-0" />
        </a>
        <a href="#/misconceptions" className="flex items-center gap-2 rounded-xl border border-ember/25 bg-ember/[0.06] px-3 py-2.5 text-[12.5px] font-bold text-ember transition-colors hover:bg-ember/15">
          <GraduationCap className="size-4 shrink-0" />
          الأخطاء الشائعة في ورقة واحدة: {teachingNotes.reduce((n, t) => n + t.misconceptions.length, 0)} خطأً في {teachingNotes.length} وحدات، للطباعة
          <ArrowLeft className="ms-auto size-3.5 shrink-0" />
        </a>
        <a href="#/plan" className="flex items-center gap-2 rounded-xl border border-wave/25 bg-wave/[0.06] px-3 py-2.5 text-[12.5px] font-bold text-wave transition-colors hover:bg-wave/15">
          <CalendarClock className="size-4 shrink-0" />
          خطة حصة: 40 أو 45 أو 50 دقيقة لكل وحدة، من ملاحظتها، على ورقة واحدة
          <ArrowLeft className="ms-auto size-3.5 shrink-0" />
        </a>
      </div>

      {/* الوحدات */}
      <div className="mt-6 mb-2 flex items-center gap-2">
        <Move3d className="size-5 text-magma" />
        <h2 className="font-display text-xl font-black text-white">وحدات المختبر الجيولوجي</h2>
      </div>
      <div className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4 pb-8">
        {modules.map((m, i) => (
          <div key={m.id} role="button" tabIndex={0} onClick={() => go(m.id)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(m.id); } }}
            className="anim-fade-up card-hover group cursor-pointer rounded-3xl glass p-5 text-right border border-white/[0.07]"
            style={{ animationDelay: `${100 + i * 60}ms` }}>
            <div className="mb-3 flex items-center justify-between">
              <div className="grid size-12 place-items-center rounded-2xl transition-transform duration-300 group-hover:scale-110" style={{ background: `${m.accent}1c`, boxShadow: `inset 0 0 0 1px ${m.accent}50` }}>
                <m.icon className="size-6" style={{ color: m.accent }} />
              </div>
              <span className="rounded-md px-2 py-0.5 text-[11px] font-extrabold" style={{ color: m.accent, background: `${m.accent}14`, boxShadow: `inset 0 0 0 1px ${m.accent}35` }}>{m.tag}</span>
            </div>
            <h3 className="font-display text-[16px] font-black text-white mb-1">{m.title}</h3>
            <p className="text-[12px] leading-relaxed text-slate-400 mb-3">{m.desc}</p>
            <span className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[12px] font-black transition-all group-hover:gap-2" style={{ color: m.accent }}>
                افتح الوحدة <ArrowLeft className="size-3.5" />
              </span>
              {openSheet && questionsFor(m.id).length > 0 && (
                <span className="flex items-center gap-1.5">
                  <button onClick={(e) => { e.stopPropagation(); openSheet(m.id, false); }}
                    title="ورقة عمل للطلاب، بلا مفتاح الإجابة"
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-black text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                    <FileText className="size-3" /> ورقة عمل
                  </button>
                  <button onClick={(e) => { e.stopPropagation(); openSheet(m.id, true); }}
                    title="ورقة عمل مع مفتاح الإجابة، للمعلم: ملف واحد فيه الورقة والمفتاح"
                    className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2 py-1 text-[11px] font-black text-slate-300 transition-colors hover:bg-white/10 hover:text-white">
                    <FileKey className="size-3" /> ورقة + مفتاح
                  </button>
                </span>
              )}
            </span>
          </div>
        ))}
      </div>

      {/* شريط تلميحات */}
      <div className="mb-8 grid gap-3 md:grid-cols-3">
        <div className="glass-soft rounded-2xl p-4 flex items-center gap-3">
          <MousePointer2 className="size-5 text-wave shrink-0" />
          <p className="text-[12px] text-slate-300 leading-relaxed"><span className="font-black text-white">تحكم كامل:</span> اسحب للتدوير، عجلة الفأرة للتقريب، وانقر على الكائنات للمعلومات</p>
        </div>
        <div className="glass-soft rounded-2xl p-4 flex items-center gap-3">
          <Volume2 className="size-5 text-ember shrink-0" />
          <p className="text-[12px] text-slate-300 leading-relaxed"><span className="font-black text-white">صوتيات فيزيائية:</span> هدير منخفض وانفجارات مولّدة لحظياً — فعّل الصوت للتجربة الكاملة</p>
        </div>
        <div className="glass-soft rounded-2xl p-4 flex items-center gap-3">
          <Sparkles className="size-5 text-magma shrink-0" />
          <p className="text-[12px] text-slate-300 leading-relaxed"><span className="font-black text-white">مستشار ذكي:</span> زر الشرارة أسفل اليسار يفتح خبيراً يحلل حالة محاكاتك ويجيب عن أسئلتك</p>
        </div>
      </div>
    </div>
  );
}
