// سطور حكم الطباعة، مفصولة عن البوّابة كي تُختبر بلا متصفّح.
//
// العيب الذي وُلدت منه: مع PRINT_ONLY (مرشِّح تطوير) كان سطر الإخفاق يقول
// «0 من 7» وسطر «تعذّر القياس» يقول «7 قِيس سليمًا» لأن المقام كان ROUTES.length
// لا المجموعة التي شُغّلت فعلًا — بينما سطر النجاح كان يذكر المرشِّح. أي أن
// المقام كان يتغيّر مع المدخل في سطر ويبقى ثابتًا في آخر: قيمة صحيحة معلّقة
// على كمية أخرى. القاعدة الآن: كل سطر يقول المجموعة التي شُغّلت، ويسمّي ما لم
// يُشغَّل بعدده وأسمائه، في سطر واحد.
export const counts = (routes, mine) => {
  const ran = new Set(mine.map((r) => r.route));
  return {
    total: routes.length,
    ran: mine.length,
    notRun: routes.filter((r) => !ran.has(r.route)).map((r) => r.route),
  };
};

export const notRunNote = (notRun) =>
  notRun.length ? ` · ولم تُشغَّل ${notRun.length}: ${notRun.join("، ")}` : "";

export const failLine = ({ textFailed, capFails, capUnmeasured, unmeasured, mine, notRun }) =>
  `✗ إخفاق في الطباعة: ${textFailed} من ${mine.length} معامل بنصّ ناقص · ${capFails} إخفاق قياس · ${capUnmeasured} تعذّر فحص` +
  (unmeasured.length ? ` · وتعذّر قياس ${unmeasured.length}: ${unmeasured.join("، ")}` : "") +
  notRunNote(notRun);

export const unmeasuredLine = ({ unmeasured, measured, capUnmeasured, mine, notRun }) =>
  `⚠ تعذّر القياس، لا حكم على الورقة: ${unmeasured.length} من ${mine.length} معملًا لم يُطبع أصلًا` +
  `${unmeasured.length ? ` (${unmeasured.join("، ")})` : ""}، و${measured} قِيس سليمًا · ${capUnmeasured} فحص لقطة تعذّر (لا إخفاق، ولم يُقرأ)` +
  notRunNote(notRun);

export const successHead = ({ mine, total, notRun }) =>
  `✓ الطباعة سليمة: ${mine.length} من ${total} معامل بجسم حقيقي${notRun.length ? ` · ولم تُشغَّل ${notRun.length} (${notRun.join("، ")})` : ""}`;

// فحص ذاتي: يُشغَّل في كل تشغيل للبوّابة قبل أي متصفّح، ويُشغَّل وحده بـ
// node scripts/lib/print-summary.mjs. يحرس المقام: مجموعة مرشَّحة من 1 من 7
// يجب أن تقرأ «1 من 1» وأن تسمّي الستة التي لم تُشغَّل.
export const selfCheck = () => {
  const routes = ["layers", "waves", "quake", "volcano", "plates", "rock", "time"].map((route) => ({ route }));
  const mine = [routes[4]];
  const { total, ran, notRun } = counts(routes, mine);
  const bad = [];
  if (total !== 7 || ran !== 1 || notRun.length !== 6) bad.push(`counts: ${total}/${ran}/${notRun.length}`);
  const f = failLine({ textFailed: 0, capFails: 0, capUnmeasured: 0, unmeasured: [], mine, notRun });
  const u = unmeasuredLine({ unmeasured: ["plates"], measured: 0, capUnmeasured: 0, mine, notRun });
  const s = successHead({ mine, total, notRun });
  for (const [name, line] of [["fail", f], ["unmeasured", u]]) {
    if (!line.includes(" من 1")) bad.push(`${name}: المقام ليس مجموعة التشغيل`);
    if (!line.includes("ولم تُشغَّل 6")) bad.push(`${name}: لم يسمّ الستة التي لم تُشغَّل`);
  }
  if (!s.includes("1 من 7") || !s.includes("ولم تُشغَّل 6")) bad.push("success: لم يذكر المطبوع من الكلّ والتي لم تُشغَّل");
  if (/ من 7/.test(f) || / من 7/.test(u)) bad.push("سطر حكم بمقام سبعة على مجموعة من واحد");
  return bad;
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const bad = selfCheck();
  if (bad.length) { console.error("✗ فحص سطور الطباعة: " + bad.join(" · ")); process.exit(1); }
  console.log("✓ فحص سطور الطباعة: مجموعة من 1 من 7 تُقرأ «1 من 1» وتسمّي الستة، وسطر النجاح يقول «1 من 7» ويسمّيها");
}
