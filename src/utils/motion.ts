// احترام prefers-reduced-motion في المشهد نفسه لا في CSS وحده.
//
// السبب: index.css يوقف الأنيميشن والانتقالات، لكن الكرة في WebGL تدور بحلقة
// رسم لا يعرفها CSS. قيس في 9 ديسمبر: عند طلب التقليل، إطاران بينهما 1.6 ثانية
// على #/layers يختلفان — الكرة تدور. فالطلب يُقرأ هنا ويُمرَّر إلى دوران المشهد.
// ولا يُوقف الرسم: مشهد ساكن لا يستجيب أسوأ من مشهد يتحرك.
export function prefersReducedMotion(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

import { useEffect, useState } from "react";

export function useReducedMotion(): boolean {
  const [reduce, setReduce] = useState<boolean>(() => prefersReducedMotion());
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduce(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduce;
}
