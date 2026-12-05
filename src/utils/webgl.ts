/** هل يستطيع المتصفح رسم WebGL؟ نتحقق مرة واحدة قبل إنشاء أي مشهد ثلاثي الأبعاد */
export function hasWebGL(): boolean {
  try {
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
