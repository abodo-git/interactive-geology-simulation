/** هل يستطيع المتصفح رسم WebGL؟ نتحقق مرة واحدة قبل إنشاء أي مشهد ثلاثي الأبعاد */
export function hasWebGL(): boolean {
  try {
    // مفتاح تشخيصي: ?webgl=off يجبر الواجهة على مسار البديل النصي
    if (new URLSearchParams(window.location.search).get("webgl") === "off") return false;
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl");
    return Boolean(gl);
  } catch {
    return false;
  }
}
