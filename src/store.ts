// مخزن حالة عالمي بسيط لمشاركة حالة المحاكاة بين الوحدات والمستشار الذكي
import { pgaText } from "./utils/format";

export type FaultType = "strike" | "normal" | "reverse";

export interface SimState {
  earthLayer: string | null;
  explode: number;
  // vei يُكتب من وحدة البراكين، وpga/mmi من وحدة الزلازل: المستشار يقرأ ما رسمته
  // الوحدة نفسها، فلا تُكرَّر معادلة في مكانين تفترقان لاحقًا. null قبل أوّل تركيب.
  volcano: { silica: number; gas: number; erupting: boolean; style: string; vei: number | null };
  quake: { mag: number; fault: FaultType; depth: number; duration: number; active: boolean; lastReport: string | null; pga: number | null; mmi: string | null };
  plate: string | null;
}

export const simState: SimState = {
  earthLayer: null,
  explode: 0,
  volcano: { silica: 58, gas: 55, erupting: false, style: "خامل", vei: null },
  quake: { mag: 5.5, fault: "strike", depth: 15, duration: 20, active: false, lastReport: null, pga: null, mmi: null },
  plate: null,
};

export function describeSimState(): string {
  const v = simState.volcano;
  const q = simState.quake;
  const faultAr = q.fault === "strike" ? "انزلاقي أفقي" : q.fault === "normal" ? "عادي (تمددي)" : "معكوس (انضغاطي)";
  return [
    simState.earthLayer ? `الطبقة المحددة في نموذج الأرض: ${simState.earthLayer} (تفكيك ${(simState.explode * 100) | 0}%)` : "نموذج طبقات الأرض: بدون طبقة محددة",
    `البركان: سيليكا ${v.silica}%، غاز ${v.gas}%${v.vei !== null ? `، مؤشر الانفجار VEI ${v.vei}` : ""}، الحالة: ${v.erupting ? "يثور الآن" : "خامل"}، النمط: ${v.style}`,
    `الزلزال: قوة ${q.mag} Mw، الفالق ${faultAr}، عمق البؤرة ${q.depth} كم، المدة ${q.duration} ث، ${q.active ? "هزة نشطة" : "ساكن"}${q.pga !== null ? `، التسارع الأرضي ${pgaText(q.pga)} g، الشدة على مقياس ميركالي: ${q.mmi}` : ""}${q.lastReport ? `، آخر تقرير: ${q.lastReport}` : ""}`,
    simState.plate ? `الصفيحة المحددة: ${simState.plate}` : "الصفائح: بدون تحديد",
  ].join("\n");
}
