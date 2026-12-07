import { CAT } from "./copy.ts";
import { quiz } from "./content";
import type { Question } from "./content";
import type { PageId } from "../nav";

/** ربط كل وحدة بفئة أسئلتها في بنك الأسئلة نفسه الذي يستخدمه الاختبار */
export const MODULE_CAT: Partial<Record<PageId, string>> = {
  layers: CAT.layers,
  quake: CAT.quake,
  volcano: CAT.volcano,
  plates: CAT.plates,
  rock: CAT.rock,
  waves: CAT.waves,
  time: CAT.time,
  history: CAT.history,
  safety: CAT.safety,
};

/** الورقة التي تُعرض فيها فئة السؤال: تُستخدم لربط كل سؤال بالمحاكاة التي تشرحه */
export function pageForCat(cat: string): PageId | undefined {
  return (Object.keys(MODULE_CAT) as PageId[]).find((p) => MODULE_CAT[p] === cat);
}

/** المحاكاة التي يفتحها السؤال: ما سمّاه السؤال نفسه، وإلا فئة الورقة، ومعه حالة البؤرة إن وُجدت */
export function simFor(q: Question): { page: PageId; hash: string } | undefined {
  const page = (q.sim?.page as PageId | undefined) ?? pageForCat(q.cat);
  if (!page) return undefined;
  const query = q.sim?.epi ? `?epi=${q.sim.epi}` : "";
  return { page, hash: `#/${page}${query}` };
}

export function questionsFor(page: PageId): Question[] {
  const cat = MODULE_CAT[page];
  return cat ? quiz.filter((q) => q.cat === cat) : [];
}

/** ورقة مختلطة: حتى `per` سؤالًا من كل وحدة، بترتيب ثابت حتى يُعيد الرابط الورقة نفسها */
export function mixedQuestions(mods: PageId[], per: number): Question[] {
  const out: Question[] = [];
  for (const p of mods) out.push(...questionsFor(p).slice(0, Math.max(1, per)));
  return out;
}

export function modulesWithQuestions(): PageId[] {
  return (Object.keys(MODULE_CAT) as PageId[]).filter((p) => questionsFor(p).length > 0);
}

// ---------- ترتيب الخيارات: ثابت لكل سؤال، وموزّع على الحروف الأربعة ----------
// الخوارزمية نفسها منسوخة في scripts/check-data.mjs — أي تعديل هنا يجب أن يقابله تعديل هناك.

export function hashSeed(s: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** ترتيب واحد محدد لخيارات سؤال: المحاولة 0 هي الأصل، وكل محاولة بعدها بذرة مختلفة */
function orderFor(q: Question, attempt: number): { opts: string[]; a: number } {
  const rand = mulberry32(hashSeed(q.q) + attempt * 2654435761);
  const idx = q.opts.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = idx[i];
    idx[i] = idx[j];
    idx[j] = tmp;
  }
  return { opts: idx.map((i) => q.opts[i]), a: idx.indexOf(q.a) };
}

export interface SheetItem {
  q: Question;
  opts: string[];
  a: number;
}

/**
 * ورقة الوحدة: خيارات كل سؤال مخلوطة بترتيب ثابت (بذرة من نص السؤال)،
 * مع توزيع متوازن على الحروف حتى لا يقع الجواب في الموضع نفسه دائماً.
 */
export function buildSheet(questions: Question[]): SheetItem[] {
  const cap = Math.max(2, Math.floor(questions.length * 0.4));
  const counts = [0, 0, 0, 0];
  const picks: SheetItem[] = questions.map((q) => {
    let best = { opts: q.opts, a: q.a, max: Number.MAX_SAFE_INTEGER, after: counts };
    for (let attempt = 0; attempt < 64; attempt++) {
      const o = orderFor(q, attempt);
      const after = counts.slice();
      after[o.a] += 1;
      const max = Math.max(...after);
      if (max < best.max) best = { opts: o.opts, a: o.a, max, after };
      if (max <= cap) break;
    }
    for (let i = 0; i < 4; i++) counts[i] = best.after[i];
    return { q, opts: best.opts, a: best.a };
  });

  // مرحلة إصلاح ثابتة: إن غاب حرف من مفتاح الورقة، يُعاد ترتيب سؤال واحد ليقع جوابه عليه،
  // بشرط ألا يتجاوز أي حرف سقف 40%. تُشترط أربعة أسئلة على الأقل حتى يمكن استخدام الحروف الأربعة.
  if (questions.length >= 4) {
    const tally = letterDistribution(picks);
    for (let letter = 0; letter < 4; letter++) {
      if (tally[letter] > 0) continue;
      let fixed = false;
      for (let i = 0; i < picks.length && !fixed; i++) {
        if (picks[i].a === letter) continue;
        for (let attempt = 0; attempt < 64; attempt++) {
          const o = orderFor(picks[i].q, attempt);
          if (o.a !== letter) continue;
          const after = tally.slice();
          after[picks[i].a] -= 1;
          after[letter] += 1;
          if (Math.max(...after) > cap) continue;
          picks[i] = { q: picks[i].q, opts: o.opts, a: o.a };
          for (let k = 0; k < 4; k++) tally[k] = after[k];
          fixed = true;
          break;
        }
      }
    }
  }
  return picks;
}

export function letterDistribution(items: SheetItem[]): number[] {
  const c = [0, 0, 0, 0];
  items.forEach((it) => { c[it.a] += 1; });
  return c;
}
