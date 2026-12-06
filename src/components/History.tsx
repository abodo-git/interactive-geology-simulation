import { ALL, CAT } from "../data/copy.ts";
import { useMemo, useState } from "react";
import { Flame, Activity, ScrollText, Skull, Zap, GraduationCap, Map as MapIcon, List, X } from "lucide-react";
import { disasters, type Disaster } from "../data/content";
import { arCount, DISASTER_FORMS } from "../utils/ar";
import { PageHeader, Badge } from "./ui";
import worldTex from "../assets/world.png";

type Kind = "all" | "volcano" | "quake";

const FILTERS: { id: Kind; label: string }[] = [
  { id: "all", label: ALL },
  { id: "volcano", label: CAT.volcano },
  { id: "quake", label: CAT.quake },
];

function DisasterCard({ d }: { d: Disaster }) {
  const isVolcano = d.kind === "volcano";
  return (
    <div className="glass-soft rounded-2xl border border-white/[0.06] p-5">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <h3 className="font-display text-lg font-black text-white">{d.name}</h3>
        <span className="font-display text-sm font-black text-slate-400">{d.year}</span>
        <Badge color={isVolcano ? "#f97316" : "#ef4444"}>{d.scale}</Badge>
        <Badge color="#94a3b8">{d.place}</Badge>
      </div>
      <p className="mb-3 text-[15px] leading-relaxed text-slate-300">{d.story}</p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.04] px-3 py-2">
          <Zap className="size-4 shrink-0 text-ember" />
          <div><div className="text-[11.5px] font-bold muted-ink">القوة</div><div className="text-[11.5px] font-bold text-slate-200">{d.power}</div></div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.04] px-3 py-2">
          <Skull className="size-4 shrink-0 text-slate-400" />
          <div><div className="text-[11.5px] font-bold muted-ink">الضحايا</div><div className="text-[11.5px] font-bold text-slate-200">{d.victims}</div></div>
        </div>
      </div>
      <div className="flex gap-2 rounded-xl border border-leaf/20 bg-leaf/[0.05] p-3">
        <GraduationCap className="mt-0.5 size-4 shrink-0 text-leaf" />
        <p className="text-[15px] leading-relaxed text-emerald-100/85"><span className="font-black text-leaf">الدرس المستفاد: </span>{d.lesson}</p>
      </div>
    </div>
  );
}

export default function History() {
  const [view, setView] = useState<"list" | "map">("list");
  const [kind, setKind] = useState<Kind>("all");
  const [selected, setSelected] = useState<Disaster | null>(null);

  const list = useMemo(() => disasters.filter((d) => kind === "all" || d.kind === kind), [kind]);

  const chips = (
    <div className="mb-4 flex flex-wrap items-center gap-1.5">
      {FILTERS.map((f) => (
        <button key={f.id} onClick={() => { setKind(f.id); setSelected(null); }}
          className={`rounded-lg border px-3 py-1.5 text-[12px] font-bold transition-all cursor-pointer ${kind === f.id ? "border-wave/50 bg-wave/15 text-sky-200" : "border-white/10 bg-white/[0.04] text-slate-400 hover:bg-white/[0.08]"}`}>
          {f.label}
          <span className="ms-1 text-[11px] muted-ink">{f.id === "all" ? disasters.length : disasters.filter((d) => d.kind === f.id).length}</span>
        </button>
      ))}
      <div className="ms-auto flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1">
        <button onClick={() => setView("list")} aria-pressed={view === "list"}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-bold transition-colors ${view === "list" ? "bg-magma/20 text-orange-200" : "text-slate-400 hover:text-white"}`}>
          <List className="size-3.5" /> قائمة
        </button>
        <button onClick={() => setView("map")} aria-pressed={view === "map"}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-bold transition-colors ${view === "map" ? "bg-magma/20 text-orange-200" : "text-slate-400 hover:text-white"}`}>
          <MapIcon className="size-3.5" /> خريطة
        </button>
      </div>
    </div>
  );

  return (
    <div className="anim-page h-full overflow-y-auto">
      <PageHeader icon={ScrollText} title="الكوارث التاريخية" sub="أعنف الزلازل والبراكين التي غيّرت وجه البشرية — وما تعلمناه منها" accent="#ef4444" />
      <div className={`mx-auto w-full pb-10 ${view === "map" ? "max-w-none" : "max-w-4xl"}`}>
        {chips}

        {view === "map" ? (
          <div className="space-y-3">
            <div className="relative mx-auto overflow-hidden rounded-2xl border border-white/[0.08] bg-[#05060a]"
              style={{ maxWidth: "min(100%, calc((100dvh - 276px) * 2))" }}>
              <div className="relative aspect-[2/1] w-full bg-[#0a1522]">
                <img src={worldTex} alt="خريطة العالم" className="absolute inset-0 h-full w-full object-cover opacity-90" />
                <div className="absolute inset-0" style={{ background: "radial-gradient(ellipse at center, rgba(5,6,10,0.15), rgba(5,6,10,0.75))" }} />
                {list.map((d) => {
                  const isVolcano = d.kind === "volcano";
                  const color = isVolcano ? "#f97316" : "#ef4444";
                  const on = selected?.name === d.name;
                  return (
                    <button key={d.name}
                      onClick={() => setSelected(on ? null : d)}
                      aria-label={`${d.name} — ${d.year} — ${d.place}`}
                      title={`${d.name} (${d.year})`}
                      className="absolute grid size-4 -translate-x-1/2 -translate-y-1/2 cursor-pointer place-items-center rounded-full transition-transform hover:scale-150"
                      style={{ left: `${((d.lon + 180) / 360) * 100}%`, top: `${((90 - d.lat) / 180) * 100}%` }}>
                      <span className="absolute inset-0 rounded-full opacity-40" style={{ background: color, boxShadow: `0 0 12px ${color}` }} />
                      <span className={`relative size-2 rounded-full ${on ? "ring-2 ring-white" : ""}`} style={{ background: color }} />
                      {on && <span className="absolute inset-0 animate-ping rounded-full" style={{ background: color, opacity: 0.35 }} />}
                    </button>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-4 border-t border-white/[0.07] px-4 py-2.5 text-[11px] font-bold text-slate-400">
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-magma" /> براكين</span>
                <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-magma2" /> زلازل</span>
                <span className="ms-auto muted-ink">اضغط على أي نقطة لعرض قصتها</span>
              </div>
            </div>

            {selected ? (
              <div className="anim-fade-up relative">
                <button onClick={() => setSelected(null)} aria-label="إغلاق البطاقة"
                  className="absolute left-3 top-3 z-10 cursor-pointer rounded-lg bg-white/10 p-1.5 text-slate-300 hover:bg-white/20">
                  <X className="size-3.5" />
                </button>
                <DisasterCard d={selected} />
              </div>
            ) : (
              <p className="rounded-2xl border border-white/[0.06] bg-white/[0.03] px-4 py-3 text-center text-[12px] font-bold muted-ink">
                {arCount(list.length, DISASTER_FORMS)} على الخريطة — اختر نقطة لقراءة قصتها ودرسها
              </p>
            )}
          </div>
        ) : (
          <div className="relative">
            <div className="absolute right-[19px] top-2 bottom-2 w-px bg-white/10" />
            <div className="space-y-4">
              {list.map((d, i) => (
                <article key={d.name} className="anim-fade-up relative pr-14" style={{ animationDelay: `${Math.min(i * 60, 360)}ms` }}>
                  <div className="absolute right-0 top-1 grid size-10 place-items-center rounded-2xl"
                    style={{ background: d.kind === "volcano" ? "rgba(249,115,22,.14)" : "rgba(239,68,68,.14)", boxShadow: `inset 0 0 0 1px ${d.kind === "volcano" ? "rgba(249,115,22,.4)" : "rgba(239,68,68,.4)"}` }}>
                    {d.kind === "volcano" ? <Flame className="size-5 text-magma" /> : <Activity className="size-5 text-magma2" />}
                  </div>
                  <DisasterCard d={d} />
                </article>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
