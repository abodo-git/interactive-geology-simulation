import { useEffect, useMemo, useRef, useState } from "react";
import { Search, CornerDownLeft, X } from "lucide-react";
import { NAV } from "../nav";
import type { PageId } from "../nav";
import { glossary, disasters } from "../data/content";
import { blip } from "../audio";

type Kind = "قسم" | "مصطلح" | "كارثة";

interface Hit { kind: Kind; title: string; sub: string; page: PageId; term?: string }

const norm = (s: string) =>
  s.toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .trim();

const KIND_COLOR: Record<Kind, string> = { قسم: "#38bdf8", مصطلح: "#4ade80", كارثة: "#c084fc" };
// سقف القائمة وسقف النوع الواحد. السقف لكلّ نوع ليس تجميلاً: حين تكبر المكتبة
// يبقى نوع واحد قادراً على أخذ القائمة كلها بلا هذا الحدّ.
const LIMIT = 9;
const MAX_PER_KIND = 4;

export default function GlobalSearch({ go, onClose }: { go: (p: PageId) => void; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const index = useMemo<Hit[]>(() => {
    const mods: Hit[] = NAV.map((n) => ({ kind: "قسم", title: n.label, sub: n.title.split("—")[0].trim(), page: n.id }));
    const terms: Hit[] = glossary.map((t) => ({ kind: "مصطلح", title: t.t, sub: t.d.slice(0, 90), page: "glossary", term: t.t }));
    const quakes: Hit[] = disasters.map((d) => ({ kind: "كارثة", title: d.name, sub: `${d.place} · ${d.year} · ${d.scale}`, page: "history" }));
    return [...mods, ...terms, ...quakes];
  }, []);

  // كلمات إضافية للأقسام حتى يجدها المستخدم بوصفها لا باسمها فقط
  const modKeywords = useMemo(() => Object.fromEntries(NAV.map((n) => [n.label, norm(n.keywords)])), []);

  const results = useMemo(() => {
    const needle = norm(q);
    if (!needle) return index.filter((h) => h.kind === "قسم").slice(0, 8);
    const scored = index
      .map((h) => {
        const t = norm(h.title);
        const s = norm(h.sub);
        const extra = modKeywords[h.title] ?? "";
        // اسم القسم أو المصطلح نفسه يتقدّم على ورود الكلمة داخل وصف. «كارثة»
        // اسم حادثة تُروى لا اسم شيء يُطلب: تسع كوارث تبدأ بـ«زلزال» كانت تملأ
        // القائمة كلها فيغيب قسم «الزلازل» — الكلمة التي سُمّي بها المحاكي كله.
        // اسم الحادثة بلا كلمة نوعه: «ثوران فيزوف» ← «فيزوف»، «زلزال توهوكو» ← «توهوكو».
        // بحثٌ باسم الحادثة نفسها يجب أن يعطي بطاقتها، لا القسم الذي يحمل اسمها في
        // كلماته المضافة (150). و«زلزال» وحدها ليست اسم حادثة: بطاقاتها تبدأ بها
        // فتنال 100، فيبقى القسم «الزلازل» (كلمة مضافة 150) فوقها كما تقرّره بوّابة
        // البحث صراحةً. الحدّ 170 بين الاثنين: فوق الكلمة المضافة، ولا يمسّ ترتيب
        // البطاقات التي تبدأ بالكلمة نفسها.
        const own = h.kind !== "كارثة";
        const ownName = h.kind === "كارثة" ? norm(h.title).replace(/^(ثوران|زلزال)\s+/, "") : "";
        let score = -1;
        if (h.kind === "كارثة" && ownName === needle) score = 170;
        else if (t === needle) score = own ? 200 : 120;
        else if (t.startsWith(needle)) score = own ? 160 : 100;
        else if (t.includes(needle)) score = own ? 140 : 80;
        // كلمات القسم المضافة منسوخة يدوياً لتُوجد القسم بوصفه لا باسمه، فتُعامل
        // كاسمه: «الزلازل» جمع تكسير لا يحوي «زلزال» حرفاً، ولا طريق إلى القسم
        // بدونه إلا الكلمة المضافة.
        else if (extra.includes(needle)) score = h.kind === "قسم" ? 150 : 60;
        else if (s.includes(needle)) score = 40;
        return { h, score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score);
    // سقف لكلّ نوع: لا يملك نوع واحد القائمة كلها حين تكبر المكتبة.
    const perKind: Record<string, number> = {};
    const out: Hit[] = [];
    for (const { h } of scored) {
      const n = perKind[h.kind] ?? 0;
      if (n >= MAX_PER_KIND) continue;
      perKind[h.kind] = n + 1;
      out.push(h);
      if (out.length >= LIMIT) break;
    }
    return out;
  }, [q, index, modKeywords]);

  useEffect(() => { setActive(0); }, [q]);

  const choose = (h: Hit) => {
    blip(760);
    if (h.term) {
      try { sessionStorage.setItem("geo_glossary_q", h.term); } catch { /* التخزين قد يكون معطلاً */ }
      window.dispatchEvent(new CustomEvent("geo-glossary-search", { detail: h.term }));
    }
    go(h.page);
    onClose();
  };

  // حبس التركيز داخل النافذة. النافذة معلنة aria-modal، فمن يفتحها بلوحة
  // المفاتيح كان يستطيع الخروج منها إلى الصفحة خلفها بعد آخر نتيجة — قيس ذلك
  // على الموقع الحيّ: الخطوة العاشرة تخرج إلى «تخطَّ إلى المحتوى». الحبس يلفّ
  // من الأخير إلى الأول ومن الأول إلى الأخير.
  const trapTab = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const root = dialogRef.current;
    if (!root) return;
    const items = [...root.querySelectorAll<HTMLElement>('input,button,a[href],[tabindex]:not([tabindex="-1"])')]
      .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && !el.hasAttribute("disabled"); });
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const act = document.activeElement as HTMLElement | null;
    const inside = !!act && root.contains(act);
    if (e.shiftKey && (!inside || act === first)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && (!inside || act === last)) { e.preventDefault(); first.focus(); }
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
    else if (e.key === "Enter" && results[active]) { e.preventDefault(); choose(results[active]); }
    else if (e.key === "Escape") { e.preventDefault(); onClose(); }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-black/65 p-3 backdrop-blur-sm" onClick={onClose} role="presentation">
      <div ref={dialogRef} onKeyDown={trapTab}
        className="mx-auto mt-[10vh] w-full max-w-xl overflow-hidden rounded-2xl border border-white/15 bg-[#0b0e14] shadow-2xl"
        onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="البحث في جيولاب">
        <div className="flex items-center gap-2 border-b border-white/[0.08] px-3">
          <Search className="size-4 shrink-0 muted-ink" />
          <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={onKey}
            placeholder="ابحث عن قسم أو مصطلح أو كارثة…"
            className="w-full bg-transparent py-3.5 text-[14px] text-slate-100 outline-none placeholder-muted-ink"
            aria-label="ابحث في المنصة" />
          <button onClick={onClose} aria-label="إغلاق البحث" className="cursor-pointer rounded-md p-1 muted-ink hover:bg-white/10 hover:text-white">
            <X className="size-4" />
          </button>
        </div>

        <div className="max-h-[52vh] overflow-y-auto p-1.5">
          {results.length === 0 && (
            <p className="px-3 py-8 text-center text-[13px] font-bold muted-ink">
              لم أجد «{q.trim()}» بين الأقسام والمصطلحات والكوارث. جرّب كلمة أقصر أو كلمة أخرى.
            </p>
          )}
          {results.map((h, i) => (
            <button key={`${h.kind}-${h.title}-${i}`} onClick={() => choose(h)} onMouseEnter={() => setActive(i)}
              className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-right transition-colors cursor-pointer ${i === active ? "bg-white/[0.09]" : "hover:bg-white/[0.05]"}`}>
              <span className="mt-0.5 shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-black"
                style={{ color: KIND_COLOR[h.kind], background: `${KIND_COLOR[h.kind]}1f` }}>{h.kind}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-black text-slate-100">{h.title}</span>
                <span className="mt-0.5 block truncate text-[11.5px] font-bold muted-ink">{h.sub}</span>
              </span>
              {i === active && <CornerDownLeft className="mt-1 size-3.5 shrink-0 muted-ink" />}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.08] px-3 py-2 text-[11px] font-bold muted-ink">
          {/* التلميح يتبع القائمة لا الاستعلام: مفاتيح التنقل حين يوجد ما يُتنقَّل
              إليه، وEsc وحده حين لا يوجد. قيل «↑ ↓ للتنقل» فوق قائمة فارغة. */}
          <span>{results.length > 0 ? "↑ ↓ للتنقل · Enter للفتح · Esc للإغلاق" : "Esc للإغلاق"}</span>
          <span dir="ltr" className="rounded bg-white/[0.07] px-1.5 py-0.5">Ctrl K</span>
        </div>
      </div>
    </div>
  );
}
