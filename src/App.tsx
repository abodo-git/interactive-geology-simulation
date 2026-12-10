import { lazy, Suspense, useEffect, useState } from "react";
import { Volume2, VolumeX, Mountain, Loader2, Search, Maximize2, Minimize2, Printer, FileText, FileKey, Sparkles, GraduationCap } from "lucide-react";
import { LAB_IDS, NAV, isPageId } from "./nav";
import type { PageId } from "./nav";
import Home from "./components/Home";
import Quiz from "./components/Quiz";
import Glossary from "./components/Glossary";
import History from "./components/History";
import Safety from "./components/Safety";
import SeismicLab from "./components/SeismicLab";
import RockCycle from "./components/RockCycle";
import TimeScale from "./components/TimeScale";
import Tour from "./components/Tour";
import GlobalSearch from "./components/GlobalSearch";
import Worksheet from "./components/Worksheet";
import Present from "./components/Present";
import Handout from "./components/Handout";
import TeachingNote, { noteFor } from "./components/TeachingNote";
import Misconceptions from "./components/Misconceptions";
import LessonPlan, { PERIODS } from "./components/LessonPlan";
import { planFor } from "./data/plan";
import AttemptSummary from "./components/AttemptSummary";
import { questionsFor } from "./data/worksheet";
import AIExpert from "./components/AIExpert";
import ErrorBoundary from "./components/ErrorBoundary";
import { initAudio, setMuted, isMuted } from "./audio";

// الوحدات الثقيلة (Three.js) تُحمَّل عند فتحها فقط، فلا يدفع الزائر الأول ثمنها
const EarthLayers = lazy(() => import("./components/EarthLayers"));
const Volcano = lazy(() => import("./components/Volcano"));
const Earthquake = lazy(() => import("./components/Earthquake"));
const Plates = lazy(() => import("./components/Plates"));

export type { PageId } from "./nav";

const LAST_PAGE_KEY = "geo_last_page";

/** يقرأ القسم من الهاش (#/quake) حتى تكون كل وحدة رابطاً قابلاً للمشاركة */
function pageFromHash(hash: string = window.location.hash): PageId | null {
  const raw = hash.replace(/^#\/?/, "").split(/[?&]/)[0].trim().toLowerCase();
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
    <div className="grid h-full place-items-center muted-ink" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-3">
        <Loader2 className="size-7 animate-spin text-magma" />
        <span className="text-[12px] font-bold">جارٍ التحميل…</span>
      </div>
    </div>
  );
}

// رابط الورقة هو مصدر الحقيقة: #/worksheet/quake[/key] أو #/worksheet/mix[/key]?m=…&n=…
// يُقرأ عند التحميل وعند كل تغيير في الهاش، فتعديل الرابط بيد المعلم يفتح ما يقول.
// #/note/<وحدة> يفتح ملاحظة تلك الوحدة، و#/note يفتح قائمتها. مسار واحد لكل
// أدوات المعلم، فلا يصل المعلم إلى أداة بطريقة تختلف عن أختها.
// #/plan/<وحدة>?m=<فهرس> يفتح الخطة على خطأ شائع بعينه: هذا ما يربط ورقة
// «ما أخطأ فيه الصفّ» بالخطة التي تُدرَّس غدًا. وبلا m تبقى الخطة على خطأها
// الأول كما تُفتح من الرئيسية، وهو المسار الأكثر استعمالًا.
function planFromHash(hash: string): { page: PageId | "list"; mis: number | null; period: number | null } | null {
  const m = hash.match(/^#\/plan(?:\/([a-z-]+))?(?:\?([^#]*))?$/i);
  if (!m) return null;
  const q = new URLSearchParams(m[2] || "");
  const mi = Number(q.get("m"));
  const pi = Number(q.get("p"));
  return {
    page: m[1] && isPageId(m[1]) && planFor(m[1] as PageId) ? (m[1] as PageId) : "list",
    mis: q.has("m") && Number.isInteger(mi) && mi >= 0 ? mi : null,
    // طول الحصة في الرابط: يُختار داخل اللوحة، ويُفتح بالرابط كما يُفتح الخطأ.
    period: q.has("p") && (PERIODS as readonly number[]).includes(pi) ? pi : null,
  };
}

function noteFromHash(hash: string): PageId | "list" | null {
  const m = hash.match(/^#\/note(?:\/([a-z]+))?\/?$/i);
  if (!m) return null;
  // وحدة بلا ملاحظة (#/note/quiz) تعود إلى القائمة، فلا رابط يفتح لوحة فارغة
  return m[1] && isPageId(m[1]) && noteFor(m[1] as PageId) ? (m[1] as PageId) : "list";
}

function sheetFromHash(hash: string): { page: PageId | "mix"; withKey: boolean; mix?: { mods: PageId[]; per: number } } | null {
  const mix = hash.match(/^#\/worksheet\/mix(\/key)?\?(.*)$/i);
  if (mix) {
    const params = new URLSearchParams(mix[2]);
    const mods = (params.get("m") || "").split(",").filter((x) => isPageId(x)) as PageId[];
    const per = Math.max(1, Math.min(20, Number(params.get("n")) || 4));
    return mods.length ? { page: "mix", withKey: !!mix[1], mix: { mods, per } } : null;
  }
  const m = hash.match(/^#\/worksheet\/([a-z]+)(\/key)?/i);
  return m && isPageId(m[1]) ? { page: m[1] as PageId, withKey: !!m[2] } : null;
}

// الموجّه الوحيد: كل ما يعرفه التطبيق عن الهاش في مكان واحد.
//
// كان في الملف ثلاث نسخ من الجدول: واحدة في التركيب، وواحدة في مستمع الهاش،
// وواحدة في تأثير المزامنة كقائمة أسماء مكتوبة بيد لستّة مسارات. افترقت عن
// الموجّه عند أوّل مسار جديد: #/summary كان يفتح لوحته في المستمع، لكن تأثير
// المزامنة لم يجده في نسخته فكتب #/home فوقه في اللحظة نفسها، فطالب يفتح
// الرابط المباشر يُرمى إلى الرئيسية — والخطأ يظهر على التحميل البارد وحده،
// فيُقرأ عيبًا عابرًا. النسخة الثانية من الجدول هي العيب، لا المسار الغائب عنه.
//
// والقاعدة الآن معكوسة: الرابط يُحفظ ما دام هذا الموجّه يفهمه، والاستبدال لا
// يقع إلا على هاش لا يحلّه (فارغ أو مجهول). فمسار جديد صحيح بحكم الافتراضي،
// والخطأ الوحيد الممكن هو إضافة مسار لا يعرفه الموجّه، وهو خطأ ظاهر.
type PlanRoute = NonNullable<ReturnType<typeof planFromHash>>;
type SheetRoute = NonNullable<ReturnType<typeof sheetFromHash>>;
const PANEL_ROUTES = ["present", "handout", "misconceptions", "summary"] as const;
type PanelRoute = (typeof PANEL_ROUTES)[number];
type HashRoute =
  | { kind: "panel"; panel: PanelRoute }
  | { kind: "plan"; plan: PlanRoute }
  | { kind: "note"; note: PageId | "list" }
  | { kind: "sheet"; sheet: SheetRoute }
  | { kind: "page"; page: PageId };

function routeFromHash(hash: string): HashRoute | null {
  const panel = PANEL_ROUTES.find((name) => new RegExp(`^#\\/${name}\\b`, "i").test(hash));
  if (panel) return { kind: "panel", panel };
  const plan = planFromHash(hash);
  if (plan) return { kind: "plan", plan };
  const note = noteFromHash(hash);
  if (note) return { kind: "note", note };
  const sheet = sheetFromHash(hash);
  if (sheet) return { kind: "sheet", sheet };
  const page = pageFromHash(hash);
  if (page) return { kind: "page", page };
  return null;
}

export default function App() {
  const [page, setPage] = useState<PageId>(initialPage);
  const [muted, setMutedState] = useState(isMuted());
  const [tour, setTour] = useState(false);
  const [search, setSearch] = useState(false);
  const [focus, setFocus] = useState(false);
  // الورقة تُقرأ من الهاش بعد التركيب لا أثناء الرسم: قراءة location داخل مُهيّئ الحالة تجعل الرسم غير نقي
  const [sheet, setSheet] = useState<{ page: PageId | "mix"; withKey: boolean; mix?: { mods: PageId[]; per: number } } | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [present, setPresent] = useState(false);
  const [handout, setHandout] = useState(false);
  // ملاحظة المعلم: تُفتح بزرّ في الوحدة، ولا مسار لها — ليست سطحًا يُشارَك
  const [note, setNote] = useState<PageId | "list" | null>(null);
  // فهرس الأخطاء الشائعة: ورقة واحدة تجمع أخطاء الوحدات السبع
  const [mis, setMis] = useState(false);
  // خطة الحصة: مسار لكل وحدة، ومسار بلا وحدة يعرض القائمة
  const [plan, setPlan] = useState<{ page: PageId | "list"; mis: number | null; period: number | null } | null>(null);
  // ملخص المحاولات: يقرأ جولة الاختبار من sessionStorage ولا يكتب شيئًا
  const [summary, setSummary] = useState(false);
  // لوحة واحدة تُفتح من مسارها: تُسمّى مرة، فلا تبقى أربع نسخ من الشرط نفسه
  // تفترق عن بعضها عند أوّل لوحة جديدة.
  const applyPanel = (panel: PanelRoute) => {
    if (panel === "present") setPresent(true);
    else if (panel === "handout") setHandout(true);
    else if (panel === "misconceptions") setMis(true);
    else setSummary(true);
  };
  useEffect(() => {
    // روابط مباشرة: #/worksheet/quake (ورقة الطالب) و#/worksheet/quake/key (مع المفتاح)،
    // وعرض على الشاشة (#/present)، وملاحظة (#/note)، وخطة (#/plan)، وملخص (#/summary):
    // كلها من الموجّه الواحد، فلا نسخة ثانية من الجدول تفترق عنه.
    const r = routeFromHash(window.location.hash);
    if (!r) return;
    if (r.kind === "sheet") setSheet(r.sheet);
    else if (r.kind === "panel") applyPanel(r.panel);
    else if (r.kind === "plan") setPlan(r.plan);
    else if (r.kind === "note") setNote(r.note);
  }, []);

  // التنقل عبر الهاش: زر الرجوع في المتصفح يعمل، والرابط يفتح الوحدة نفسها
  useEffect(() => {
    const onHash = () => {
      const r = routeFromHash(window.location.hash);
      // كل مسار يفتح لوحته وحدها: لوحة تُترك مفتوحة تحجب اللوحة التي جاء
      // الرابط من أجلها، فينقر المعلم «خطة الحصة» في الملخص ولا يرى شيئًا.
      setPresent(false);
      setHandout(false);
      setMis(false);
      setSummary(false);
      setPlan(null);
      setNote(null);
      if (!r) return;
      if (r.kind !== "sheet") setSheet(null);
      if (r.kind === "panel") applyPanel(r.panel);
      else if (r.kind === "plan") setPlan(r.plan);
      else if (r.kind === "note") setNote(r.note);
      else if (r.kind === "sheet") setSheet(r.sheet);
      else setPage(r.page);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  // اجعل الرابط الحالي مطابقاً للقسم المعروض (بدون إضافة خطوة إلى سجل المتصفح)
  useEffect(() => {
    // نحافظ على معاملات الرابط (#/waves?epi=aden) حتى يبقى الرابط قابلاً للمشاركة وإعادة التحميل
    const hash = window.location.hash;
    const query = pageFromHash() === page && hash.includes("?") ? hash.slice(hash.indexOf("?")) : "";
    const target = `#/${page}${query}`;
    // الافتراضي: الرابط يبقى. كل مسار يعرفه الموجّه يُترك كما جاء — رابط الورقة
    // والعرض والملاحظة والخطة والملخص كلها ليست صفحات، واستبدالها برابط الصفحة
    // يمحوها قبل أن ينسخها المعلم أو يعيد تحميلها. والاستبدال لا يقع إلا على هاش
    // لا يحلّه الموجّه: فارغ عند أوّل زيارة، أو مجهول لا يفتح شيئًا.
    if (routeFromHash(hash) === null && hash !== target) {
      window.history.replaceState(null, "", target);
    }
    const meta = NAV.find((n) => n.id === page);
    // العنوان والوصف يتبعان الصفحة معاً: وصف واحد للرابط كله كان يوصف صفحة
    // الوحدة بكلمات الرئيسية، فلا يصف ما فُتح ولا يسمّي وحدته.
    if (meta) {
      document.title = meta.title;
      const tag = document.querySelector('meta[name="description"]');
      if (tag && tag.getAttribute("content") !== meta.desc) tag.setAttribute("content", meta.desc);
    }
    try { localStorage.setItem(LAST_PAGE_KEY, page); } catch { /* لا شيء */ }
  }, [page]);

  // إغلاق الورقة يعيد الرابط إلى صفحة الوحدة، فلا يبقى الرابط يقول "ورقة" بعد إغلاقها
  const closeSheet = () => {
    const open = sheet;
    setSheet(null);
    if (open && /^#\/worksheet\//i.test(window.location.hash)) {
      const back = open.page === "mix" ? (open.mix?.mods[0] ?? "quiz") : open.page;
      setPage(back as PageId);
      window.history.replaceState(null, "", `#/${back}`);
    }
  };

  // إغلاق العرض يعيد الرابط إلى صفحة الوحدة، فلا يبقى الرابط يقول "عرض" بعد إغلاقه
  const closePresent = () => {
    setPresent(false);
    if (/^#\/present\b/i.test(window.location.hash)) window.history.replaceState(null, "", `#/${page}`);
  };

  const closeHandout = () => {
    setHandout(false);
    if (/^#\/handout\b/i.test(window.location.hash)) window.history.replaceState(null, "", `#/${page}`);
  };

  // إغلاق الملاحظة يعيد الرابط إلى صفحة الوحدة، فلا يبقى الرابط يقول "ملاحظة" بعد إغلاقها
  const closeNote = () => {
    setNote(null);
    if (/^#\/note\b/i.test(window.location.hash)) window.history.replaceState(null, "", `#/${page}`);
  };

  const closePlan = () => {
    setPlan(null);
    if (/^#\/plan\b/i.test(window.location.hash)) window.history.replaceState(null, "", `#/${page}`);
  };

  const closeSummary = () => {
    setSummary(false);
    if (/^#\/summary\b/i.test(window.location.hash)) window.history.replaceState(null, "", `#/${page}`);
  };

  const closeMis = () => {
    setMis(false);
    if (/^#\/misconceptions\b/i.test(window.location.hash)) window.history.replaceState(null, "", `#/${page}`);
  };

  const go = (id: PageId) => {
    if (id === page) return;
    if (pageFromHash() === id) {
      setPage(id);
      return;
    }
    window.location.hash = `#/${id}`;
    setPage(id);
  };

  // Ctrl+K / Cmd+K لفتح البحث الشامل
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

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
    <div className="flex h-screen w-full flex-col overflow-hidden bg-abyss">
      {/* الشريط السفلي كان ثابتًا (fixed) فوق المحتوى، وmain يحجز له حشوة 116
          بكسل — حشوةٌ لا تراها اللوحات الموضوعة position:absolute، فتمرّ تحته.
          وُجد ذلك بقياس النقرة لا الصندوق (check:tap): 12 عنصرًا على 360
          يأخذ الشريطُ النقرةَ منها. فصار الشريط في التدفّق: يحتلّ ارتفاعه
          فعليًّا، ولا يحتاج أحد أن يعرف كم هو، ولا حشوة تُنسى ولا تُحدَّث. */}
      <a href="#main-content" className="skip-link">تخطَّ إلى المحتوى</a>

      {/* شريط علوي — سطح المكتب. مدخل المستشار: زرّه الوحيد كان في الشريط
          السفلي، والشريط السفلي md:hidden، فلم يكن على سطح المكتب مدخل يفتحه
          أصلًا. الزرّ هنا لا يزاحم قائمة الأدوات على ارتفاعها (check:rail) ولا
          يغطّي محتوى: الشريط يحجز مساحته وmain يبدأ تحته. */}
      <header aria-label="شريط الأدوات" className={`fixed left-0 right-[76px] top-0 z-40 items-center justify-start border-b border-white/[0.07] bg-[rgba(10,12,17,0.92)] px-4 py-0.5 backdrop-blur-xl ${focus ? "hidden" : "hidden md:flex"}`}>
        <button onClick={() => setAiOpen((v) => !v)} aria-label="المستشار الجيولوجي" aria-expanded={aiOpen}
          className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-[12px] font-black text-slate-200 transition-colors hover:bg-white/10 hover:text-white">
          <Sparkles className="size-4 text-magma" aria-hidden="true" /> المساعد الجيولوجي
        </button>
      </header>

      {/* التسمية 11px. "الموسوعة" أعرض تسمية: 49.8px في خليّة 49px عند 1120
          و1440، أي 0.4px خارج الزرّ من كل جهة — بلا قصّ ولا تمرير أفقي ولا
          تلامس مع الجارة. القياس مسجَّل هنا كي لا يُعاد اكتشافه، ويُعاد إن
          تغيّر عرض الخليّة. */}
      {/* شريط التنقل — سطح المكتب */}
      <nav aria-label="أقسام جيولاب" className={`fixed right-0 top-0 bottom-0 z-50 w-[76px] flex-col items-center border-l border-white/[0.07] bg-[#0a0c11]/90 py-4 backdrop-blur-xl ${focus ? "hidden" : "hidden md:flex"}`}>
        <div className="mb-3 grid size-11 place-items-center rounded-2xl bg-magma/15" style={{ boxShadow: "inset 0 0 0 1px rgba(249,115,22,.45), 0 0 24px rgba(249,115,22,.2)" }}>
          <Mountain className="size-5 text-magma" />
        </div>
        <button onClick={() => setSearch(true)} title="البحث (Ctrl+K)" aria-label="البحث"
          className="mb-2 grid size-10 cursor-pointer place-items-center rounded-xl bg-white/[0.05] text-slate-400 transition-colors hover:bg-white/10 hover:text-white">
          <Search className="size-[18px]" />
        </button>
        <div className="flex flex-1 flex-col items-center gap-1 overflow-y-auto w-full px-2 py-1">
          {NAV.map((n) => {
            const on = page === n.id;
            return (
              <button key={n.id} onClick={() => go(n.id)} title={n.label} aria-label={n.label} aria-current={on ? "page" : undefined}
                className={`group relative grid size-12 w-full place-items-center rounded-xl transition-all duration-200 cursor-pointer ${on ? "bg-white/[0.08]" : "hover:bg-white/[0.05]"}`}>
                <n.icon className="size-[18px] transition-transform duration-200 group-hover:scale-110" style={{ color: on ? n.accent : "#64748b" }} aria-hidden="true" />
                {on && <span className="absolute right-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-full" style={{ background: n.accent, boxShadow: `0 0 10px ${n.accent}` }} />}
                <span className={`mt-1 text-[11px] font-bold leading-tight ${on ? "text-slate-200" : "text-slate-400"}`}>{n.short}</span>
              </button>
            );
          })}
        </div>
        {questionsFor(page).length > 0 && (
          <>
            <button onClick={() => setSheet({ page, withKey: false })} title="ورقة عمل للطلاب (بدون مفتاح)" aria-label="ورقة عمل للطلاب"
              className="mt-1 grid size-10 cursor-pointer place-items-center rounded-xl bg-white/[0.05] text-slate-400 transition-colors hover:bg-white/10 hover:text-white">
              <FileText className="size-[18px]" />
            </button>
            <button onClick={() => setSheet({ page, withKey: true })} title="ورقة عمل مع مفتاح الإجابة (للمعلم): الورقة والمفتاح في ملف واحد" aria-label="ورقة عمل مع المفتاح"
              className="mt-1 grid size-10 cursor-pointer place-items-center rounded-xl bg-white/[0.05] text-slate-400 transition-colors hover:bg-white/10 hover:text-white">
              <FileKey className="size-[18px]" />
            </button>
          </>
        )}
        {noteFor(page) && (
          <button onClick={() => setNote(page)} title="ملاحظة المعلم: ما يخطئ فيه الطلاب في هذه الوحدة" aria-label="ملاحظة المعلم"
            className="mt-1 grid size-10 cursor-pointer place-items-center rounded-xl bg-leaf/10 text-leaf transition-colors hover:bg-leaf/20">
            <GraduationCap className="size-[18px]" />
          </button>
        )}
        <button onClick={() => setFocus((v) => !v)} title="وضع العرض" aria-label="وضع العرض" aria-pressed={focus}
          className="mt-1 grid size-10 cursor-pointer place-items-center rounded-xl bg-white/[0.05] text-slate-400 transition-colors hover:bg-white/10 hover:text-white">
          <Maximize2 className="size-[18px]" />
        </button>
        <button onClick={() => window.print()} title="طباعة الصفحة" aria-label="طباعة الصفحة"
          className="mt-1 grid size-10 cursor-pointer place-items-center rounded-xl bg-white/[0.05] text-slate-400 transition-colors hover:bg-white/10 hover:text-white">
          <Printer className="size-[18px]" />
        </button>
        <button onClick={toggleMute} title={muted ? "تشغيل الصوت" : "كتم الصوت"} aria-label={muted ? "تشغيل الصوت" : "كتم الصوت"} aria-pressed={!muted}
          className="mt-1 grid size-10 cursor-pointer place-items-center rounded-xl bg-white/[0.05] text-slate-400 transition-colors hover:bg-white/10 hover:text-white">
          {muted ? <VolumeX className="size-[18px]" /> : <Volume2 className="size-[18px] text-ember" />}
        </button>
      </nav>

      {/* شريط سفلي — الجوال: صفّان بلا تمرير أفقي. الصف الأول مختبرات، والثاني مرجع وأدوات. */}

      {/* المحتوى */}
      <main data-page={page} id="main-content" className={`min-h-0 flex-1 ${focus ? "" : "md:pr-[76px] md:pt-[44px]"}`}>
        <div className="page-frame h-full p-3 md:p-5" key={page}>
          <ErrorBoundary key={page}>
          <Suspense fallback={<PageFallback />}>
            {page === "home" && <Home go={go} startTour={() => setTour(true)} openSheet={(id, withKey) => setSheet({ page: id, withKey })} />}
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
      <nav aria-label="أقسام جيولاب" className={`z-50 shrink-0 border-t border-white/[0.08] bg-[#0a0c11]/95 backdrop-blur-xl md:hidden ${focus ? "hidden" : "block"}`}>
        <div className="grid grid-cols-7 gap-0 px-0.5 pt-1.5">
          {NAV.filter((n) => LAB_IDS.includes(n.id)).map((n) => {
            const on = page === n.id;
            return (
              <button key={n.id} onClick={() => go(n.id)} aria-label={n.label} aria-current={on ? "page" : undefined}
                className={`flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 ${on ? "bg-white/[0.09]" : ""}`}>
                <n.icon className="size-[18px]" style={{ color: on ? n.accent : "#64748b" }} aria-hidden="true" />
                <span className={`text-[11px] font-bold leading-none ${on ? "text-slate-200" : "text-slate-400"}`}>{n.short}</span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-8 gap-0 border-t border-white/[0.06] px-0.5 pb-1.5 pt-1">
          {NAV.filter((n) => !LAB_IDS.includes(n.id)).map((n) => {
            const on = page === n.id;
            return (
              <button key={n.id} onClick={() => go(n.id)} aria-label={n.label} aria-current={on ? "page" : undefined}
                className={`flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1 ${on ? "bg-white/[0.09]" : ""}`}>
                <n.icon className="size-[18px]" style={{ color: on ? n.accent : "#64748b" }} aria-hidden="true" />
                <span className={`text-[11px] font-bold leading-none ${on ? "text-slate-200" : "text-slate-400"}`}>{n.short}</span>
              </button>
            );
          })}
          <button onClick={() => setSearch(true)} aria-label="البحث"
            className="flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1">
            <Search className="size-[18px] text-slate-400" aria-hidden="true" />
            <span className="text-[11px] font-bold leading-none text-slate-400">بحث</span>
          </button>
          <button onClick={toggleMute} aria-label={muted ? "تشغيل الصوت" : "كتم الصوت"} aria-pressed={!muted}
            className="flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1">
            {muted ? <VolumeX className="size-[18px] text-slate-400" aria-hidden="true" /> : <Volume2 className="size-[18px] text-ember" aria-hidden="true" />}
            <span className="text-[11px] font-bold leading-none text-slate-400">{muted ? "صامت" : "صوت"}</span>
          </button>
          <button onClick={() => setAiOpen((v) => !v)} aria-label="المستشار الجيولوجي" aria-expanded={aiOpen}
            className="flex min-h-11 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg px-0.5 py-1">
            <Sparkles className="size-[18px] text-magma" aria-hidden="true" />
            <span className="text-[11px] font-bold leading-none text-slate-400">المساعد</span>
          </button>

        </div>
      </nav>

      {focus && (
        <button onClick={() => setFocus(false)}
          className="fixed left-3 top-3 z-[65] flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/15 bg-black/60 px-3 py-2 text-[12px] font-black text-slate-200 backdrop-blur-md hover:bg-black/80">
          <Minimize2 className="size-3.5" /> خروج من العرض
        </button>
      )}
      {tour && <Tour go={go} onClose={() => setTour(false)} />}
      {search && <GlobalSearch go={go} onClose={() => setSearch(false)} />}
      {present && <Present onClose={closePresent} />}
      {handout && <Handout onClose={closeHandout} />}
      {sheet && <Worksheet module={sheet.page} withKey={sheet.withKey} mix={sheet.mix} onClose={closeSheet} />}
      {note && <TeachingNote page={note} onClose={closeNote} />}
      {mis && <Misconceptions onClose={closeMis} />}
      {summary && <AttemptSummary onClose={closeSummary} />}
      {plan && <LessonPlan page={plan.page} mis={plan.mis} period={plan.period} onClose={closePlan} onPeriod={(p) => setPlan((prev) => (prev ? { ...prev, period: p } : prev))} />}
      {!focus && <AIExpert open={aiOpen} onOpenChange={setAiOpen} />}
    </div>
  );
}
