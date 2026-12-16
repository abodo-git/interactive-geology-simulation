// فحص سير العمل نفسه: هل يُحلَّل الملف إلى وظائف وخطوات، أم يصير لا شيء؟
//
// في 2026-12-10 كتبتُ اسم خطوة فيه نقطتان غير مُقتبستين: `Gates (ledger: ...)`.
// النقطتان تُقرأ فاصل خريطة في YAML، فصار الملف غير صالح، وأنتج GitHub تشغيلًا
// مسمّى بمسار الملف، بصفر وظائف: لا أحمر ولا أخضر، بل لا شيء. وهو الشكل نفسه
// الذي بُني السجلّ ليمنعه، ووقع في الملف الذي يحمله. والعطل صامت تمامًا: لا خطوة
// تفشل، لأنه لا خطوة تُشغَّل.
//
// فالسجلّ يحرس البوّابات، وهذا يحرس السجلّ: كل ملف في .github/workflows يُحلَّل،
// ويُقارَن بما يجب أن يحتويه — الوظائف بأسمائها، وعدد خطوات gates. وملف بلا وظائف
// إخفاق بصوت عالٍ.
//
// ولأن الملف الذي يحمل الفحص لا يستطيع أن يحرس نفسه (لو انكسر لا خطوة تعمل)،
// الفحص يعمل أيضًا من سير عمل مستقلّ (workflow-lint.yml) في كل دفعة.
//
// وحدّه، مكتوبًا حتى لا يُقرأ تغطيةً تامّة: إن حُذف workflow-lint.yml نفسه، أو
// انكسر مُشغِّله (on:)، لم يبقَ شيء في المستودع يحرسه — لأن الحارس الثالث سيكون
// ملفًا آخر يُحرس بالطريقة نفسها بلا نهاية. ذلك سقف GitHub لا سقفنا: الفرق أن
// حذف ملف يظهر في الالتزام، واسم خطوة بنقطتين لا يظهر في شيء.
//
// الاستخدام: node scripts/check-workflow.mjs [--self-test]
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "yaml";

// الشكل المتوقّع. سطر هنا يعني التزامًا: إضافة وظيفة أو خطوة إلى gates تعني
// تعديل هذا الجدول، وإلا أخفق الفحص وسمّى الفرق. وهذا مقصود: سير العمل ليس ملفًا
// يُحرَّر بلا أثر.
const PAGES_GROUP = "${{ (inputs.plant && inputs.plant != 'none') && 'pages-plant' || 'pages' }}";
const DEPLOY_IF = "${{ github.event_name == 'push' || (github.event_name == 'workflow_dispatch' && inputs.plant == 'none') }}";
const EXPECTED = {
  "deploy.yml": { jobs: ["build", "gates", "journey", "runner", "deploy"], steps: { gates: 12 } },
  "workflow-lint.yml": { jobs: ["lint"] },
};

const STEP_KEYS = new Set(["name", "id", "if", "uses", "run", "with", "env", "continue-on-error", "timeout-minutes", "working-directory", "shell"]);
const JOB_KEYS = new Set(["name", "runs-on", "needs", "if", "uses", "with", "env", "steps", "concurrency", "strategy", "timeout-minutes", "permissions", "outputs", "environment", "services", "container", "continue-on-error", "defaults"]);

/** يفحص نصّ ملف ويعيد {errors, info}. لا يقرأ القرص، فاختبار نفسه يستعمل النصّ نفسه. */
export const checkWorkflow = (file, text, expected) => {
  const errors = [], info = [];
  let doc;
  try {
    doc = parse(text, { uniqueKeys: true });
  } catch (e) {
    return { errors: [`${file}: لا يُحلَّل — ${String(e.message).split("\n")[0]}`], info };
  }
  if (!doc || typeof doc !== "object" || Array.isArray(doc)) return { errors: [`${file}: ليس خريطة.`], info };
  const stray = Object.keys(doc).filter((k) => !["name", "on", "jobs", "concurrency", "permissions", "env", "defaults", "run-name"].includes(k));
  if (stray.length) errors.push(`${file}: مفاتيح في الجذر ليست من مفاتيح سير العمل: ${stray.join("، ")}`);
  const jobs = doc.jobs;
  if (!jobs || typeof jobs !== "object" || Array.isArray(jobs) || !Object.keys(jobs).length) {
    return { errors: [...errors, `${file}: صفر وظائف — الملف لا يُنتج تشغيلًا، لا أحمر ولا أخضر.`], info };
  }
  const names = Object.keys(jobs);
  info.push(`${file}: وظائف ${names.length} (${names.join("، ")})`);
  if (!expected) { errors.push(`${file}: ملف سير عمل غير مسجَّل في جدول الفحص — أضفه أو احذفه.`); return { errors, info }; }
  if (file === "deploy.yml") {
    if (doc.concurrency?.group !== PAGES_GROUP) errors.push(`${file}: تشغيل الغرس يجب أن يبقى خارج مجموعة نشر الصفحات.`);
    if (jobs.deploy?.if !== DEPLOY_IF) errors.push(`${file}/deploy: شرط النشر لا يحصره في الدفع أو التشغيل اليدوي بلا غرس.`);
  }
  const missing = expected.jobs.filter((j) => !names.includes(j));
  const extra = names.filter((j) => !expected.jobs.includes(j));
  if (missing.length) errors.push(`${file}: وظائف غابت: ${missing.join("، ")}`);
  if (extra.length) errors.push(`${file}: وظائف غير متوقّعة: ${extra.join("، ")}`);
  for (const [jn, job] of Object.entries(jobs)) {
    if (!job || typeof job !== "object" || Array.isArray(job)) { errors.push(`${file}/${jn}: ليس خريطة.`); continue; }
    const badKeys = Object.keys(job).filter((k) => !JOB_KEYS.has(k));
    if (badKeys.length) errors.push(`${file}/${jn}: مفاتيح ليست من مفاتيح الوظيفة: ${badKeys.join("، ")} — نقطتان داخل اسم غير مُقتبس تُقرأ فاصل خريطة؟`);
    if (job.uses) { info.push(`${file}/${jn}: وظيفة مستدعاة (uses)`); continue; }
    if (!job["runs-on"]) errors.push(`${file}/${jn}: بلا runs-on.`);
    const steps = job.steps;
    if (!Array.isArray(steps) || !steps.length) { errors.push(`${file}/${jn}: بلا خطوات — الوظيفة تُشغَّل ولا تفعل شيئًا.`); continue; }
    steps.forEach((st, i) => {
      if (!st || typeof st !== "object" || Array.isArray(st)) { errors.push(`${file}/${jn}: الخطوة ${i + 1} ليست خريطة.`); return; }
      const keys = Object.keys(st);
      const odd = keys.filter((k) => !STEP_KEYS.has(k));
      if (odd.length) errors.push(`${file}/${jn}: الخطوة ${i + 1} فيها مفاتيح غريبة: ${odd.join("، ")} — الاسم فيه نقطتان بلا تنصيص؟`);
      if (st.name !== undefined && typeof st.name !== "string") errors.push(`${file}/${jn}: الخطوة ${i + 1} اسمها ليس نصًّا.`);
      const how = ["run", "uses"].filter((k) => typeof st[k] === "string");
      if (how.length !== 1) errors.push(`${file}/${jn}: الخطوة ${i + 1} (${st.name || "بلا اسم"}) تحتاج run أو uses، وواحدًا فقط.`);
    });
    info.push(`${file}/${jn}: خطوات ${steps.length}`);
    const want = expected.steps?.[jn];
    if (want !== undefined && steps.length !== want) errors.push(`${file}/${jn}: خطوات ${steps.length} والمتوقّع ${want} — عدّل الجدول في scripts/check-workflow.mjs إن كان التغيير مقصودًا.`);
  }
  return { errors, info };
};

const SELF_TEST_FIXTURES = {
  "colon-in-name.yml": `name: x\non: push\njobs:\n  gates:\n    runs-on: ubuntu-latest\n    steps:\n      - name: Gates (ledger: every expected check reports)\n        run: echo hi\n`,
  "zero-jobs.yml": `name: x\non: push\njobs: {}\n`,
  "good.yml": `name: x\non: push\njobs:\n  gates:\n    runs-on: ubuntu-latest\n    steps:\n      - name: one\n        run: echo hi\n`,
};

const selfTest = () => {
  let bad = 0;
  for (const [name, text] of Object.entries(SELF_TEST_FIXTURES)) {
    const exp = name === "good.yml" ? { jobs: ["gates"], steps: { gates: 1 } } : { jobs: ["gates"] };
    const { errors } = checkWorkflow(name, text, exp);
    const shouldFail = name !== "good.yml";
    const ok = shouldFail ? errors.length > 0 : errors.length === 0;
    if (!ok) bad++;
    console.log(`${ok ? "✓" : "✗"} نبات ${name}: ${shouldFail ? "يُرفض" : "يمرّ"}${errors.length ? " — " + errors[0] : ""}`);
  }
  const pageWorkflow = readFileSync(".github/workflows/deploy.yml", "utf8");
  for (const [name, old, replacement, clue] of [
    ["plant-shares-queue", PAGES_GROUP, "pages", "مجموعة نشر الصفحات"],
    ["plant-may-deploy", DEPLOY_IF, "true", "شرط النشر"],
  ]) {
    const planted = pageWorkflow.replace(old, replacement);
    const ok = planted !== pageWorkflow && checkWorkflow("deploy.yml", planted, EXPECTED["deploy.yml"]).errors.some((e) => e.includes(clue));
    if (!ok) bad++;
    console.log(`${ok ? "✓" : "✗"} نبات ${name}: ${ok ? "رُفض" : "لم يُكشف"}`);
  }
  console.log(bad ? `✗ الفحص لا يرى ما وُجد له (${bad} نبات في غير موضعه).` : "✓ الفحص يرفض اسمًا بنقطتين وملفًا بلا وظائف، ويمرّر السليم.");
  process.exit(bad ? 1 : 0);
};

if (process.argv.includes("--self-test")) selfTest();

const DIR = ".github/workflows";
let files;
try { files = readdirSync(DIR).filter((f) => /\.ya?ml$/.test(f)).sort(); }
catch { console.error(`✗ لا مجلّد ${DIR} — لا شيء يُفحص، وهذا ليس نجاحًا.`); process.exit(1); }
if (!files.length) { console.error(`✗ لا ملفات سير عمل في ${DIR}.`); process.exit(1); }

let errors = [];
for (const f of files) {
  const text = readFileSync(`${DIR}/${f}`, "utf8");
  const r = checkWorkflow(f, text, EXPECTED[f]);
  for (const i of r.info) console.log("· " + i);
  errors = errors.concat(r.errors);
}
const unregistered = Object.keys(EXPECTED).filter((f) => !files.includes(f));
for (const f of unregistered) errors.push(`${f}: مسجَّل في الجدول وغير موجود في ${DIR} — احذفه من الجدول أو أعد الملف.`);
if (errors.length) {
  for (const e of errors) console.error("✗ " + e);
  console.error(`✗ سير العمل: ${errors.length} إخفاقًا في ${files.length} ملفًا. ملف لا يُحلَّل لا يُنتج تشغيلًا، ولا خطوة تُفشل فيه لأنه لا خطوة تُشغَّل.`);
  process.exit(1);
}
console.log(`✓ سير العمل: ${files.length} ملفًا تُحلَّل إلى وظائفها وخطواتها (${files.join("، ")}).`);
