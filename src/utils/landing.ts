import { useEffect, type RefObject } from "react";

// كل عرض هنا له مسار (رابط) فهو صفحة لا حوار: يُشارَك برابطه، ويعمل معه زرّ
// الرجوع، ولا يوجد «مستند ساكن» تحته ليُعلَن أنه معطَّل. فدور «حوار» عليه كذبٌ
// يخبر قارئ الشاشة بأمرين غير صحيحين. والذي ينقص الصفحة شيء آخر: عند الوصول لا
// يعرف قارئ الشاشة أنه انتقل. فيُنقل التركيز إلى عنوان الصفحة نفسها (الذي يراه
// الناظر) ويُكتب عنوان المستند، ثم يُعاد العنوان السابق عند المغادرة.
//
// القاعدة: لا سمة تُسكت فاحصًا ولا تقول لإنسان شيئًا. القياس هنا هو ما يُسمَع.
export function useLanding(title: string, ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const prev = document.title;
    if (title) document.title = title;
    const el = ref.current;
    if (el) {
      el.setAttribute("tabindex", "-1");
      el.focus({ preventScroll: true });
    }
    return () => { document.title = prev; };
  }, [title, ref]);
}
