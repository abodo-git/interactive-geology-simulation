import { Home as HomeIcon, Layers, Flame, Activity, Globe2, BrainCircuit, BookOpenText, ScrollText, ShieldCheck, Radio, RefreshCw, Clock } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type PageId = "home" | "layers" | "volcano" | "quake" | "plates" | "waves" | "rock" | "time" | "quiz" | "glossary" | "history" | "safety";

export interface NavItem { id: PageId; label: string; short: string; icon: LucideIcon; accent: string; title: string; keywords: string }

export const NAV: NavItem[] = [
  { id: "home", label: "الرئيسية", short: "الرئيسية", icon: HomeIcon, accent: "#e2e8f0", title: "جيولاب | محاكي علوم الأرض التفاعلي", keywords: "البداية الرئيسية جيولاب" },
  { id: "layers", label: "طبقات الأرض", short: "طبقات", icon: Layers, accent: "#fb923c", title: "طبقات الأرض — جيولاب", keywords: "قشرة وشاح نواة ليثوسفير أسثينوسفير عمق حرارة" },
  { id: "volcano", label: "البراكين", short: "براكين", icon: Flame, accent: "#f97316", title: "البراكين والانفجارات — جيولاب", keywords: "حمم لابة سيليكا لزوجة رماد انفجار" },
  { id: "quake", label: "الزلازل", short: "زلازل", icon: Activity, accent: "#ef4444", title: "الزلازل والموجات — جيولاب", keywords: "فالق ريختر سيزموجراف بؤرة موجات" },
  { id: "plates", label: "الصفائح", short: "صفائح", icon: Globe2, accent: "#38bdf8", title: "الصفائح التكتونية — جيولاب", keywords: "تكتونية حدود انجراف قاري بانجيا" },
  { id: "waves", label: "الموجات", short: "موجات", icon: Radio, accent: "#22d3ee", title: "مختبر الموجات الزلزالية — جيولاب", keywords: "محطات رصد تقاطع بؤرة P S زلزالي" },
  { id: "rock", label: "الصخور", short: "صخور", icon: RefreshCw, accent: "#a78bfa", title: "دورة الصخور — جيولاب", keywords: "نارية رسوبية متحولة صهارة رخام جرانيت" },
  { id: "time", label: "الزمن", short: "زمن", icon: Clock, accent: "#38bdf8", title: "المقياس الزمني الجيولوجي — جيولاب", keywords: "عصور دهور حقب كامبري جوراسي ديناصورات" },
  { id: "quiz", label: "الاختبار", short: "الاختبار", icon: BrainCircuit, accent: "#fbbf24", title: "اختبار المفاهيم — جيولاب", keywords: "أسئلة تقييم امتحان" },
  { id: "glossary", label: "الموسوعة", short: "الموسوعة", icon: BookOpenText, accent: "#4ade80", title: "الموسوعة الجيولوجية — جيولاب", keywords: "قاموس مصطلحات تعريف" },
  { id: "history", label: "الكوارث", short: "الكوارث", icon: ScrollText, accent: "#c084fc", title: "الكوارث التاريخية — جيولاب", keywords: "فيزوف تامبورا توهوكو زلازل تاريخية خريطة" },
  { id: "safety", label: "السلامة", short: "السلامة", icon: ShieldCheck, accent: "#34d399", title: "دليل السلامة — جيولاب", keywords: "إخلاء حماية إرشادات طوارئ" },
];

// المختبرات السبعة: الصف الأول من شريط الجوال

export const LAB_IDS: PageId[] = ["layers", "volcano", "quake", "plates", "waves", "rock", "time"];

const PAGES = NAV.map((n) => n.id);

export function isPageId(v: string): v is PageId {
  return (PAGES as string[]).includes(v);
}
