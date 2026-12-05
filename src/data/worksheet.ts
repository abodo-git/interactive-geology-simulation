import { quiz } from "./content";
import type { PageId } from "../nav";

/** ربط كل وحدة بفئة أسئلتها في بنك الأسئلة نفسه الذي يستخدمه الاختبار */
export const MODULE_CAT: Partial<Record<PageId, string>> = {
  layers: "طبقات",
  quake: "زلازل",
  volcano: "براكين",
  plates: "صفائح",
  rock: "صخور",
  waves: "موجات",
  time: "زمن",
  history: "كوارث",
  safety: "سلامة",
};

export function questionsFor(page: PageId) {
  const cat = MODULE_CAT[page];
  return cat ? quiz.filter((q) => q.cat === cat) : [];
}

export function modulesWithQuestions(): PageId[] {
  return (Object.keys(MODULE_CAT) as PageId[]).filter((p) => questionsFor(p).length > 0);
}
