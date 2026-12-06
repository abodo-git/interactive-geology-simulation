import { useEffect, useState, type RefObject } from "react";

// نصّ داخل رسم مُقاس بوحدات المستخدم يكبر ويصغر مع الصندوق، فيصير تحت الحدّ
// عند بعض العروض حتمًا: رفع الرقم ينقل العرض الذي ينكسر عنده ولا يصلح السبب.
// هنا تُقاس نسبة الرسم المرسومة، ويُضرب كل حجم نصّ فيها بها، فيُقرأ النصّ
// بالبكسل نفسه على كل شاشة ويبقى كذلك لو تغيّر الصندوق غدًا.
export function useSvgUnitsPerPx(ref: RefObject<SVGSVGElement | null>, vbW: number, vbH: number) {
  const [u, setU] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      // preserveAspectRatio meet: المقياس هو الأصغر من النسبتين
      const scale = Math.min(r.width / vbW, r.height / vbH);
      if (scale > 0) setU(1 / scale);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, vbW, vbH]);
  return u;
}
