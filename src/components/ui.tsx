import { useState } from "react";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";

export function PageHeader({ icon: Icon, title, sub, accent = "#f97316" }: { icon: LucideIcon; title: string; sub: ReactNode; accent?: string }) {
  return (
    <div className="mb-5">
      <div className="flex items-center gap-3">
        <div className="grid size-11 place-items-center rounded-2xl" style={{ background: `${accent}1f`, boxShadow: `inset 0 0 0 1px ${accent}55` }}>
          <Icon className="size-5" style={{ color: accent }} />
        </div>
        <div>
          <h1 className="font-display text-2xl font-black text-white leading-[1.45]">{title}</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-slate-400">{sub}</p>
        </div>
      </div>
    </div>
  );
}

export function SliderRow({ label, value, display, min, max, step, onChange, tone = "", hint }: {
  label: string; value: number; display: string; min: number; max: number; step: number;
  onChange: (v: number) => void; tone?: "" | "cool" | "gold"; hint?: string;
}) {
  return (
    <div>
      {/* القيمة بجوار ما تقيسه: على شاشة ضيّقة يفصل بينهما المنزلق كامل العرض
          فيُقرأ الرقم وحده بلا اسمه، ويُظنّ أنه مقياس آخر. */}
      <div className="mb-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-[13px]">
        <span className="font-bold text-slate-300">{label}</span>
        <span className="scene-tag text-ember">{display}</span>
      </div>
      <input type="range" className={`geo-slider ${tone}`} dir="ltr" min={min} max={max} step={step} value={value}
        aria-label={label} aria-valuetext={display}
        onChange={(e) => onChange(parseFloat(e.target.value))} />
      {hint && <p className="mt-1 text-[11px] muted-ink">{hint}</p>}
    </div>
  );
}

export function InfoRow({ k, v, icon: Icon }: { k: string; v: string; icon?: LucideIcon }) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl bg-white/[0.04] px-3 py-2 border border-white/[0.06]">
      <span className="flex items-center gap-1.5 text-[12px] font-bold text-slate-400 shrink-0">
        {Icon && <Icon className="size-3.5 muted-ink" />}{k}
      </span>
      <span className="text-[12px] font-bold text-slate-200 text-left leading-relaxed">{v}</span>
    </div>
  );
}

export function Seg<T extends string>({ options, value, onChange, blue = false }: {
  options: { v: T; label: string; icon?: LucideIcon }[]; value: T; onChange: (v: T) => void; blue?: boolean;
}) {
  return (
    <div className={`seg ${blue ? "seg-blue" : ""}`}>
      {options.map((o) => (
        <button key={o.v} className={value === o.v ? "on" : ""} onClick={() => onChange(o.v)}>
          {o.icon && <o.icon className="ml-1 inline size-3.5" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Panel({ title, children, className = "", icon: Icon, collapsible = false, defaultOpen = true, live = false }: {
  title?: string; children: ReactNode; className?: string; icon?: LucideIcon; collapsible?: boolean; defaultOpen?: boolean; live?: boolean;
}) {
  // collapsible: رأس ثابت أعلى اللوحة عندما تكون اللوحة داخل حاوية تمرير.
  // بدونه كان الرأس يتمرّر مع المحتوى فيُقصّ عنوان اللوحة، ويبقى على الجوال
  // لا سبيل لطيّ لوحة تغطي معظم القماش.
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className={`glass rounded-2xl p-4 shadow-2xl ${collapsible && !open ? "pb-0" : ""} ${className}`}>
      {title && (collapsible ? (
        <div className={`panel-head sticky top-0 z-20 -mx-4 -mt-4 flex items-center gap-2 rounded-t-2xl border-b border-white/[0.07] bg-[#0b0e14]/97 px-4 py-2.5 backdrop-blur ${open ? "mb-3" : "mb-0"}`}>
          {Icon && <Icon className="size-4 text-magma/70" aria-hidden="true" />}
          <h3 className="font-display text-[13px] font-black text-slate-100">{title}</h3>
          <button onClick={() => setOpen((v) => !v)} aria-expanded={open} title={open ? "طيّ اللوحة" : "فتح اللوحة"}
            aria-label={open ? `طيّ ${title}` : `فتح ${title}`}
            className="ms-auto grid size-11 cursor-pointer place-items-center rounded-xl bg-white/[0.06] text-slate-300 hover:bg-white/10 hover:text-white">
            {open ? <ChevronUp className="size-4" aria-hidden="true" /> : <ChevronDown className="size-4" aria-hidden="true" />}
          </button>
        </div>
      ) : (
        <div className="mb-3 flex items-center gap-2 border-b border-white/[0.07] pb-2.5">
          {Icon && <Icon className="size-4 text-magma" />}
          <h3 className="font-display text-[13px] font-black text-slate-100">{title}</h3>
        </div>
      ))}
      {/* live: لوحة نتيجتها تتغيّر مع المعاملات، فيُعلن قارئ الشاشة التغيير */}
      {live ? <div role="status" aria-live="polite">{(!collapsible || open) && children}</div> : ((!collapsible || open) && children)}
    </div>
  );
}

// الحبر داخل الشارة أفتح من لون الصنف: اللون نفسه على مسحة من نفسه يعطي 4.49
// على الأحمر، أي تحت الحدّ. الصنف يبقى معروفًا بمسحته وحلقته، لا بحبره.
export function Badge({ children, color = "#f97316" }: { children: ReactNode; color?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-extrabold"
      style={{ color: `color-mix(in oklab, ${color} 72%, white)`, background: `${color}1a`, boxShadow: `inset 0 0 0 1px ${color}40` }}>
      {children}
    </span>
  );
}

export function NoWebGL({ title, items }: { title: string; items: string[] }) {
  return (
    <div className="relative z-30 grid h-full place-items-center overflow-y-auto rounded-2xl bg-abyss/97 p-4" role="status">
      <div className="glass max-w-xl rounded-3xl p-6 text-center">
        <div className="mx-auto mb-3 grid size-12 place-items-center rounded-2xl bg-amber-400/15" style={{ boxShadow: "inset 0 0 0 1px rgba(251,191,36,.4)" }}>
          <AlertTriangle className="size-6 text-ember" />
        </div>
        <h2 className="font-display text-lg font-black text-white mb-1">{title}</h2>
        <p className="text-[13px] leading-relaxed text-slate-400">
          متصفحك لا يعرض الرسوميات ثلاثية الأبعاد (WebGL)، أو أن تسريع الرسوميات فيه معطّل. جرّب متصفحاً حديثاً مثل Chrome أو Edge، أو فعّل تسريع الرسوميات من إعدادات المتصفح. هذه أهم المعلومات من الوحدة:
        </p>
        {items.length > 0 && (
          <ul className="mt-4 space-y-2 text-right">
            {items.map((t) => (
              <li key={t} className="flex gap-2 rounded-xl border border-white/[0.06] bg-white/[0.04] px-3 py-2 text-[12px] leading-relaxed text-slate-300">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-ember" />{t}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
