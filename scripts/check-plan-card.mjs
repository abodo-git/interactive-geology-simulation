// بطاقة خطة الحصة في الرئيسية: الأطوال التي تسمّيها هي الأطوال التي تقبلها الورقة.
//
// كان النصّ المرسوم «خطة حصة: خمس وأربعون دقيقة لكل وحدة، من ملاحظتها، على ورقة
// واحدة» — جملة صادقة كل كلمة فيها، ومع ذلك كاذبة كوعد: الورقة تقبل 40 و45 و50
// (PERIODS في LessonPlan.tsx، و45 هو الافتراضي)، فالمعلم الذي يقرأ البطاقة يظنّ
// أن 45 هو الطول الوحيد. هذا هو العيب الذي يتكرّر في هذا المشروع: قيمة صحيحة
// معلَّقة على كمية أخرى — هنا طول واحد معلَّق على ورقة تقبل ثلاثة.
//
// ما يقيسه: أرقام البطاقة المرسومة في src/components/Home.tsx مقابل PERIODS
// المقروءة من src/components/LessonPlan.tsx — العدد نفسه، والقيم نفسها، وبالترتيب
// نفسه، فلا يبقى طول في الشيفرة لا تذكره البطاقة ولا يبقى طول في البطاقة لا تقبله
// الورقة.
//
// وما لا يقيسه، ويُقال في مخرجه: «على ورقة واحدة» يقيسها check:plan-print (صفحة
// A4 واحدة لكل طول، وكل طول يُطبع على حدة)، لا هذه البوّابة؛ وبقية جملة البطاقة
// («من ملاحظتها») نثرٌ يُقرأ ولا يُقاس هنا.
//
// الإثبات: PLAN_CARD_PLANT=1 يُسقط الطول الأخير من النصّ المقروء، فيجب أن يُقرأ
// إخفاقًا — وإلا فالبوّابة تقرأ نصًّا غير الذي يُرسم.
import { readFileSync } from "node:fs";

const PLANT = process.env.PLAN_CARD_PLANT === "1";
const home = readFileSync(new URL("../src/components/Home.tsx", import.meta.url), "utf8");
const plan = readFileSync(new URL("../src/components/LessonPlan.tsx", import.meta.url), "utf8");

const periodsMatch = /PERIODS\s*=\s*\[([^\]]*)\]/.exec(plan);
if (!periodsMatch) {
  console.error("✗ بطاقة الخطة: لم أقرأ PERIODS من LessonPlan.tsx — البوّابة تحتاج قائمة الأطوال لتقارن بها.");
  process.exit(1);
}
const periods = periodsMatch[1].split(",").map((s) => s.trim()).filter(Boolean);

const anchor = /href="#\/plan"[\s\S]*?<\/a>/.exec(home);
if (!anchor) {
  console.error("✗ بطاقة الخطة: لا يوجد رابط #/plan في Home.tsx — البطاقة التي تقيسها هذه البوّابة غابت.");
  process.exit(1);
}

// النصّ المرسوم وحده: الوسوم والسمات تُنزع (سمات Tailwind فيها أرقام ليست نصًّا)،
// والتعبيرات {…} ليست نصًّا مكتوبًا بيد فلا تُقرأ.
const tag = anchor[0];
const inner = tag.slice(tag.indexOf(">") + 1, tag.lastIndexOf("</a>"));
const drawn = inner
  .replace(/<[^>]+>/g, " ")
  .replace(/\{[^}]*\}/g, " ")
  .replace(/\s+/g, " ")
  .trim();

let numbers = drawn.match(/\d+/g) || [];
if (PLANT) numbers = numbers.slice(0, -1);

const want = periods.join(" و");
const got = numbers.join(" و");

if (numbers.length !== periods.length || got !== want) {
  console.error(`✗ بطاقة خطة الحصة: البطاقة تسمّي ${numbers.length ? got : "لا طولًا"}، والورقة تقبل ${periods.length} (${want}).`);
  console.error(`   النصّ المرسوم: ${drawn}`);
  console.error(`   بطاقة تسمّي ${numbers.length ? `${numbers.length} طولًا` : "لا طول"} لورقة تقبل ${periods.length} — تَعِد بما لا تفعله الورقة؛ ومن يغيّر PERIODS يجب أن تُفشله هذه البوّابة حتى يحدّث البطاقة.`);
  process.exit(1);
}

if (!drawn.includes("ورقة واحدة")) {
  console.error(`✗ بطاقة خطة الحصة: النصّ لم يعد يقول «ورقة واحدة» — الوعد الذي تقيسه check:plan-print اختفى من البطاقة.`);
  console.error(`   النصّ المرسوم: ${drawn}`);
  process.exit(1);
}

console.log(
  `✓ بطاقة خطة الحصة: الأطوال المرسومة ${got} = PERIODS في LessonPlan.tsx (${periods.length})، وبالترتيب نفسه، والنصّ ما زال يقول «ورقة واحدة». ` +
    `صفحة A4 واحدة لكل طول يقيسها check:plan-print لا هذه البوّابة، وبقية الجملة نثرٌ لا يُقاس هنا.`,
);
