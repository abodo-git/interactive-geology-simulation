import { CAT, SECTION } from "./data/copy.ts";
import { Home as HomeIcon, Layers, Flame, Activity, Globe2, BrainCircuit, BookOpenText, ScrollText, ShieldCheck, Radio, RefreshCw, Clock } from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type PageId = "home" | "layers" | "volcano" | "quake" | "plates" | "waves" | "rock" | "time" | "quiz" | "glossary" | "history" | "safety";

export interface NavItem { id: PageId; label: string; short: string; icon: LucideIcon; accent: string; title: string; desc: string; keywords: string }

// الشريط الجانبي يتّسع لاثني عشر قسمًا على 1440x900 وبالكاد: 936 بكسل مطلوبة من
// 868 متاحة. إضافة قسم ثالث عشر تُعيد القصّ الذي أُصلح في 2026-12-07 (كانت
// «الكوارث» و«السلامة» تُقصّان). قبل إضافة قسم، عالِج فيض الشريط عمدًا — تمرير
// ظاهر أو مجموعة ثانية — بدل أن يُضغط من جديد؛ البوّابة ترفض أي نصّ مقصوص داخل
// الشريط، لكنها ترفضه بعد أن يقع لا قبله.
export const NAV: NavItem[] = [
  { id: "home", label: "الرئيسية", short: "الرئيسية", icon: HomeIcon, accent: "#e2e8f0", title: "جيولاب | محاكي علوم الأرض التفاعلي", desc: "جيولاب — منصة تعليمية تفاعلية لمحاكاة طبقات الأرض والزلازل والبراكين والصفائح التكتونية بتقنية ثلاثية الأبعاد، مع اختبار وموسوعة ودليل سلامة بالعربية.", keywords: "البداية الرئيسية جيولاب" },
  { id: "layers", label: SECTION.layers, short: CAT.layers, icon: Layers, accent: "#fb923c", title: "طبقات الأرض — جيولاب", desc: "محاكاة طبقات الأرض: كرة مقطوعة اسحبها للتدوير، ومقطع مسطّح بمقياسه الحقيقي — انقر أي طبقة لاستكشافها.", keywords: "قشرة وشاح نواة ليثوسفير أسثينوسفير عمق حرارة طبقة طبقات" },
  { id: "volcano", label: "البراكين", short: CAT.volcano, icon: Flame, accent: "#f97316", title: "البراكين والانفجارات — جيولاب", desc: "محاكي البراكين والانفجارات: تحكّم بخصائص الماغما وشاهد كيف يتغيّر سلوك البركان — من التدفق الهادئ إلى الانفجار البليني.", keywords: "حمم لابة سيليكا لزوجة رماد انفجار بركان براكين" },
  { id: "quake", label: "الزلازل", short: CAT.quake, icon: Activity, accent: "#ef4444", title: "الزلازل والموجات — جيولاب", desc: "محاكي الزلازل والموجات: اختبر أنواع الفوالق وشدة الزلزال وشاهد استجابة المباني الواقعية للهزات.", keywords: "فالق ريختر سيزموجراف بؤرة موجات زلزال زلازل" },
  { id: "plates", label: "الصفائح", short: CAT.plates, icon: Globe2, accent: "#38bdf8", title: "الصفائح التكتونية — جيولاب", desc: "الصفائح التكتونية والانجراف القاري: كرة أرضية تفاعلية — انقر أي موقع لاستكشاف الصفيحة وحركتها وسرعتها.", keywords: "تكتونية حدود انجراف قاري بانجيا صفيحة صفائح" },
  { id: "waves", label: "الموجات", short: CAT.waves, icon: Radio, accent: "#22d3ee", title: "مختبر الموجات الزلزالية — جيولاب", desc: "مختبر الموجات الزلزالية: ثلاث محطات رصد، وفارق زمني بين الموجتين، وأنت من يحدد موقع المركز السطحي.", keywords: "محطات رصد تقاطع بؤرة P S زلزالي موجة أمواج" },
  { id: "rock", label: "الصخور", short: CAT.rock, icon: RefreshCw, accent: "#a78bfa", title: "دورة الصخور — جيولاب", desc: "دورة الصخور: اضغط سهم العملية لتحويل الصخرة الحالية إلى النوع التالي، وتابع كيف تدور المادة في الأرض بلا نهاية.", keywords: "نارية رسوبية متحولة صهارة رخام جرانيت صخرة صخور" },
  { id: "time", label: "الزمن", short: CAT.time, icon: Clock, accent: "#38bdf8", title: "المقياس الزمني الجيولوجي — جيولاب", desc: "المقياس الزمني الجيولوجي: 4.6 مليار سنة في شريط واحد — اضغط أي وحدة لقراءة ما حدث فيها، أو اسحب مؤشر الزمن بين العصور.", keywords: "عصور دهور حقب كامبري جوراسي ديناصورات" },
  { id: "quiz", label: "الاختبار", short: "الاختبار", icon: BrainCircuit, accent: "#fbbf24", title: "اختبار المفاهيم — جيولاب", desc: "اختبار المفاهيم: أسئلة على مفاهيم الوحدات، سؤالًا بعد سؤال، وسلسلة صحيحة تُحسب مع كل جواب.", keywords: "أسئلة تقييم امتحان" },
  { id: "glossary", label: CAT.glossary, short: CAT.glossary, icon: BookOpenText, accent: "#4ade80", title: "الموسوعة الجيولوجية — جيولاب", desc: "الموسوعة الجيولوجية: قاموس المصطلحات العلمية مع أمثلة واقعية.", keywords: "قاموس مصطلحات تعريف" },
  { id: "history", label: "الكوارث", short: "الكوارث", icon: ScrollText, accent: "#c084fc", title: "الكوارث التاريخية — جيولاب", desc: "الكوارث التاريخية: أعنف الزلازل والبراكين التي غيّرت وجه البشرية — وما تعلمناه منها.", keywords: "فيزوف تامبورا توهوكو زلازل تاريخية خريطة كارثة كوارث" },
  { id: "safety", label: "السلامة", short: "السلامة", icon: ShieldCheck, accent: "#34d399", title: "دليل السلامة — جيولاب", desc: "دليل السلامة: إجراءات علمية مثبتة تنقذ الأرواح قبل الكارثة وأثناءها وبعدها.", keywords: "إخلاء حماية إرشادات طوارئ" },
];

// المختبرات السبعة: الصف الأول من شريط الجوال

export const LAB_IDS: PageId[] = ["layers", "volcano", "quake", "plates", "waves", "rock", "time"];

const PAGES = NAV.map((n) => n.id);

export function isPageId(v: string): v is PageId {
  return (PAGES as string[]).includes(v);
}
