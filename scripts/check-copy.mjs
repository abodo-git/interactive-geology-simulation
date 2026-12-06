// حبر لا يُقرأ: فتحة على الراء تبتلع المسافة بعدها.
//
// القياس: في Tajawal، بالخطّ والحجم والوزن الذين يُرسم بهما النصّ فعلاً، «يرَ أحد»
// تُرسم «يزأحد» — الراء والمسافة تصيران شكلاً واحداً — بينما «ير أحد» تُرسم صحيحة،
// و«جارٍ» (كسرة على الراء) و«الحدّ» (شدّة على الدال) و«موازٍ» (كسرة على الزاي)
// تُرسم كلها صحيحة بمسافاتها. فالعيب ليس في التشكيل عمومًا، بل في هذه الحالة.
//
// لذلك القاعدة ضيّقة ومقصودة: لا فتحة (U+064E) على راء (U+0631) في نصّ يُشحن.
// تُفحص الحزمة المبنية لا المصدر، لأن المعلّق لا يُرسم، وما يُبنى هو ما يُقرأ.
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
    console.error(`✗ الخطّ تغيّر: ${FONT}\n  قيس عليه: ${FONT_SHA}\n  الموجود:  ${got}\n  القاعدة (فتحة على راء تبتلع المسافة) لا تُصدَّق على خطّ آخر — أعد القياس ثم حدّث البصمة.`);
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
if (hits) { console.error(`\n✗ ${hits} موضعًا فيه فتحة على راء: الراء تبتلع المسافة بعدها فتُقرأ الكلمة كلمة أخرى`); process.exit(1); }
console.log(`✓ لا فتحة على راء في ${targets.length} ملفًا مبنيًا: كل كلمة تُرسم كلمة`);
