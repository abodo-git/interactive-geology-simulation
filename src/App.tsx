import { lazy, Suspense, useEffect, useState } from "react";
import { Home as HomeIcon, Layers, Flame, Activity, Globe2, BrainCircuit, BookOpenText, ScrollText, ShieldCheck, Volume2, VolumeX, Mountain, Loader2, Radio, RefreshCw, Clock } from "lucide-react";
import Home from "./components/Home";
import Quiz from "./components/Quiz";
import Glossary from "./components/Glossary";
import History from "./components/History";
import Safety from "./components/Safety";
import SeismicLab from "./components/SeismicLab";
import RockCycle from "./components/RockCycle";
import TimeScale from "./components/TimeScale";
import Tour from "./components/Tour";
import AIExpert from "./components/AIExpert";
import ErrorBoundary from "./components/ErrorBoundary";
import { initAudio, setMuted, isMuted } from "./audio";

// الوحدات الثقيلة (Three.js) تُحمَّل عند فتحها فقط، فلا يدفع الزائر الأول ثمنها
const EarthLayers = lazy(() => import("./components/EarthLayers"));
const Volcano = lazy(() => import("./components/Volcano"));
const Earthquake = lazy(() => import("./components/Earthquake"));
const Plates = lazy(() => import("./components/Plates"));

export type PageId = "home" | "layers" | "volcano" | "quake" | "plates" | "waves" | "rock" | "time" | "quiz" | "glossary" | "history" | "safety";

const NAV: { id: PageId; label: string; icon: typeof Layers; accent: string; title: string }[] = [
  { id: "home", label: "الرئيسية", icon: HomeIcon, accent: "#e2e8f0", title: "جيولاب | محاكي علوم الأرض التفاعلي" },
  { id: "layers", label: "طبقات الأرض", icon: Layers, accent: "#fb923c", title: "طبقات الأرض — جيولاب" },
  { id: "volcano", label: "البراكين", icon: Flame, accent: "#f97316", title: "البراكين والانفجارات — جيولاب" },
  { id: "quake", label: "الزلازل", icon: Activity, accent: "#ef4444", title: "الزلازل والموجات — جيولاب" },
  { id: "plates", label: "الصفائح", icon: Globe2, accent: "#38bdf8", title: "الصفائح التكتونية — جيولاب" },
  { id: "waves", label: "الموجات", icon: Radio, accent: "#22d3ee", title: "مختبر الموجات الزلزالية — جيولاب" },
  { id: "rock", label: "الصخور", icon: RefreshCw, accent: "#a78bfa", title: "دورة الصخور — جيولاب" },
  { id: "time", label: "الزمن", icon: Clock, accent: "#38bdf8", title: "المقياس الزمني الجيولوجي — جيولاب" },
  { id: "quiz", label: "الاختبار", icon: BrainCircuit, accent: "#fbbf24", title: "اختبار المفاهيم — جيولاب" },
  { id: "glossary", label: "الموسوعة", icon: BookOpenText, accent: "#4ade80", title: "الموسوعة الجيولوجية — جيولاب" },
  { id: "history", label: "الكوارث", icon: ScrollText, accent: "#c084fc", title: "الكوارث التاريخية — جيولاب" },
  { id: "safety", label: "السلامة", icon: ShieldCheck, accent: "#34d399", title: "دليل السلامة — جيولاب" },
];

const PAGES = NAV.map((n) => n.id);
const LAST_PAGE_KEY = "geo_last_page";

function isPageId(v: string): v is PageId {
  return (PAGES as string[]).includes(v);
}

/** يقرأ القسم من الهاش (#/quake) حتى تكون كل وحدة رابطاً قابلاً للمشاركة */
function pageFromHash(): PageId | null {
  const raw = window.location.hash.replace(/^#\/?/, "").split(/[?&]/)[0].trim().toLowerCase();
  return raw && isPageId(raw) ? raw : null;
}

function initialPage(): PageId {
  const fromHash = pageFromHash();
  if (fromHash) return fromHash;
  try {
    const saved = localStorage.getItem(LAST_PAGE_KEY);
    if (saved && isPageId(saved)) return saved;
  } catch { /* التخزين قد يكون معطلاً */ }
  return "home";
}

function PageFallback() {
  return (
    <div className="grid h-full place-items-center text-slate-500" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="size-7 animate-spin text-magma" />
        <span className="text-[12px] font-bold">جارٍ تحميل المحاكاة…</span>
      </div>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<PageId>(initialPage);
  const [muted, setMutedState] = useState(isMuted());
  const [tour, setTour] = useState(false);

  // التنقل عبر الهاش: زر الرجوع في المتصفح يعمل، والرابط يفتح الوحدة نفسها
  useEffect(() => {
    const onHash = () => {
      const next = pageFromHash();
      if (next) setPage(next);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // اجعل الرابط الحالي مطابقاً للقسم المعروض (بدون إضافة خطوة إلى سجل المتصفح)
  useEffect(() => {
    const target = `#/${page}`;
    if (window.location.hash !== target) {
      window.history.replaceState(null, "", target);
    }
    const meta = NAV.find((n) => n.id === page);
    if (meta) document.title = meta.title;
    try { localStorage.setItem(LAST_PAGE_KEY, page); } catch { /* لا شيء */ }
  }, [page]);

  const go = (id: PageId) => {
    if (id === page) return;
    if (pageFromHash() === id) {
      setPage(id);
      return;
    }
    window.location.hash = `#/${id}`;
    setPage(id);
  };

  useEffect(() => {
    const onFirst = () => initAudio();
    window.addEventListener("pointerdown", onFirst, { once: true });
    return () => window.removeEventListener("pointerdown", onFirst);
  }, []);

  const toggleMute = () => {
    const m = !muted;
    setMutedState(m);
    setMuted(m);
  };

  return (
    <div className="h-screen w-full overflow-hidden bg-abyss">
      <a href="#main-content" className="skip-link">تخطَّ إلى المحتوى</a>

      {/* شريط التنقل — سطح المكتب */}
      <nav aria-label="أقسام جيولاب" className="fixed right-0 top-0 bottom-0 z-50 hidden w-[76px] flex-col items-center border-l border-white/[0.07] bg-[#0a0c11]/90 py-4 backdrop-blur-xl md:flex">
        <div className="mb-5 grid size-11 place-items-center rounded-2xl bg-magma/15" style={{ boxShadow: "inset 0 0 0 1px rgba(249,115,22,.45), 0 0 24px rgba(249,115,22,.2)" }}>
          <Mountain className="size-5 text-magma" />
        </div>
        <div className="flex flex-1 flex-col items-center gap-1.5 overflow-y-auto w-full px-2 py-1">
          {NAV.map((n) => {
            const on = page === n.id;
            return (
              <button key={n.id} onClick={() => go(n.id)} title={n.label} aria-label={n.label} aria-current={on ? "page" : undefined}
                className={`group relative grid size-12 w-full place-items-center rounded-xl transition-all duration-200 cursor-pointer ${on ? "bg-white/[0.08]" : "hover:bg-white/[0.05]"}`}>
                <n.icon className="size-[18px] transition-transform duration-200 group-hover:scale-110" style={{ color: on ? n.accent : "#64748b" }} aria-hidden="true" />
                {on && <span className="absolute right-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full" style={{ background: n.accent, boxShadow: `0 0 10px ${n.accent}` }} />}
                <span className={`mt-1 text-[8.5px] font-bold leading-none ${on ? "text-slate-200" : "text-slate-600"}`}>{n.label}</span>
              </button>
            );
          })}
        </div>
        <button onClick={toggleMute} title={muted ? "تشغيل الصوت" : "كتم الصوت"} aria-label={muted ? "تشغيل الصوت" : "كتم الصوت"} aria-pressed={!muted}
          className="mt-2 grid size-11 cursor-pointer place-items-center rounded-xl bg-white/[0.05] text-slate-400 transition-colors hover:bg-white/10 hover:text-white">
          {muted ? <VolumeX className="size-[18px]" /> : <Volume2 className="size-[18px] text-ember" />}
        </button>
      </nav>

      {/* شريط سفلي — الجوال */}
      <nav aria-label="أقسام جيولاب" className="fixed bottom-0 left-0 right-0 z-50 flex items-center gap-1 overflow-x-auto border-t border-white/[0.08] bg-[#0a0c11]/95 px-2 py-2 backdrop-blur-xl md:hidden">
        {NAV.map((n) => {
          const on = page === n.id;
          return (
            <button key={n.id} onClick={() => go(n.id)} aria-label={n.label} aria-current={on ? "page" : undefined}
              className={`flex shrink-0 cursor-pointer flex-col items-center gap-1 rounded-xl px-3 py-1.5 ${on ? "bg-white/[0.09]" : ""}`}>
              <n.icon className="size-[18px]" style={{ color: on ? n.accent : "#64748b" }} aria-hidden="true" />
              <span className={`text-[9px] font-bold ${on ? "text-slate-200" : "text-slate-600"}`}>{n.label}</span>
            </button>
          );
        })}
        <button onClick={toggleMute} aria-label={muted ? "تشغيل الصوت" : "كتم الصوت"} aria-pressed={!muted} className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl bg-white/[0.05] text-slate-400">
          {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4 text-ember" />}
        </button>
      </nav>

      {/* المحتوى */}
      <main id="main-content" className="h-full pb-[74px] md:pb-0 md:pr-[76px]">
        <div className="h-full p-3 md:p-5" key={page}>
          <ErrorBoundary key={page}>
          <Suspense fallback={<PageFallback />}>
            {page === "home" && <Home go={go} startTour={() => setTour(true)} />}
            {page === "layers" && <EarthLayers />}
            {page === "volcano" && <Volcano />}
            {page === "quake" && <Earthquake />}
            {page === "plates" && <Plates />}
            {page === "waves" && <SeismicLab />}
            {page === "rock" && <RockCycle />}
            {page === "time" && <TimeScale />}
            {page === "quiz" && <Quiz />}
            {page === "glossary" && <Glossary />}
            {page === "history" && <History />}
            {page === "safety" && <Safety />}
          </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {tour && <Tour go={go} onClose={() => setTour(false)} />}
      <AIExpert />
    </div>
  );
}
