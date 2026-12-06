// علامة تُغيّر هوية الحرف: الفتحة على الراء تجعله يُقرأ زايًا.
//
// القياس (Tajawal 400، 15px، الملف المسجَّل بصمته أدناه): «لم يرَ أحد» تُرسم
// بحيث تبدو الراء قريبة جدًا من الزاي. المسافة بين الكلمات لم تُبتلع: قُورن
// إطار العيب بإطار الإصلاح فكان مقطع الحبر بين الكلمات متطابقًا، والفرق مئة
// بكسل داخل صندوق الراء وحده. تقاطع الحبر المطبَّع: «ير+فتحة» مع «يز» 0.963،
// ومع «ير» نفسها 0.795. أما «جارٍ» (كسرة على راء) و«الحدّ» (شدّة على دال)
// و«موازٍ» (كسرة على زاي) فتُرسم كلها صحيحة.
//
// (كان هذا الرأس يقول سابقًا إن الراء تبتلع المسافة. ذلك وصف خاطئ للآلية؛
// القاعدة سليمة لأن العيب المرسوم حقيقي.)
//
// لذلك القاعدة ضيّقة ومقصودة: لا فتحة (U+064E) على راء (U+0631) في نصّ يُشحن.
// تُفحص الحزمة المبنية لا المصدر، لأن المعلّق لا يُرسم، وما يُبنى هو ما يُقرأ.
// حدّها: لا ترى نصًّا يُركَّب وقت التشغيل، ولا تفحص إلا هذا الحرف وهذه العلامة.
//
// الاستخدام: node scripts/check-copy.mjs [ملف ...]
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

// القاعدة متعلّقة بخطّ بعينه لا بالعربية: هذا خطأ في Tajawal، فلا بدّ من تسجيل
// الملف الذي قيس عليه. لو تغيّر الملف (تبديل خطّ أو تقليمه) تسقط القاعدة مع
// سببها، فيُطلب القياس من جديد بدل أن تبقى قاعدة قديمة تعمل بلا معنى.
const FONT = process.argv.includes("--font")
  ? process.argv[process.argv.indexOf("--font") + 1]
  : "public/fonts/tajawal-400-arabic.woff2";
const FONT_SHA = "6c9081fd00db08800850fa7d214593aa94992be5159e97557aa60197252cb95a";
if (existsSync(FONT)) {
  const got = createHash("sha256").update(readFileSync(FONT)).digest("hex");
  if (got !== FONT_SHA) {
    console.error(`✗ الخطّ تغيّر: ${FONT}\n  قيس عليه: ${FONT_SHA}\n  الموجود:  ${got}\n  القاعدة (فتحة على راء تُقرأ زايًا) لا تُصدَّق على خطّ آخر — أعد القياس ثم حدّث البصمة.`);
    process.exit(1);
  }
} else {
  console.error(`✗ لا ملفّ خطّ في ${FONT}: القاعدة لا تُتحقّق بلا الخطّ الذي قيست عليه`); process.exit(1);
}

const BAD = /\u0631\u064E/g;
const targets = process.argv.slice(2).length
  ? process.argv.slice(2)
  : (() => {
      const dir = "dist/assets";
      if (!existsSync(dir)) { console.error("✗ لا حزمة مبنية: شغّل npm run build أولًا — لا يُعدّ غياب الحزمة نجاحًا"); process.exit(1); }
      return readdirSync(dir).filter((f) => f.endsWith(".js")).map((f) => `${dir}/${f}`);
    })();

let hits = 0;
for (const f of targets) {
  const src = readFileSync(f, "utf8");
  for (const m of src.matchAll(BAD)) {
    const from = Math.max(0, m.index - 40), to = Math.min(src.length, m.index + 40);
    console.log(`✗ ${f}: ...${src.slice(from, to).replace(/\n/g, " ")}...`);
    hits++;
  }
}
if (hits) { console.error(`\n✗ ${hits} موضعًا فيه فتحة على راء: الراء تُقرأ زايًا فتُقرأ الكلمة كلمة أخرى`); process.exit(1); }
console.log(`✓ لا فتحة على راء في ${targets.length} ملفًا مبنيًا: كل كلمة تُرسم كلمة`);
