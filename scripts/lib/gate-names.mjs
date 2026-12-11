// أسماء البوّابات كما تُشغَّل فعلًا، مشتقّة من package.json وحده.
//
// السبب: ثلاث قوائم كانت تتفق عدًّا وتختلف اسمًا — الوثيقة (خطوات)، و
// gates-expected.txt (أسماء)، وpackage.json (خطوات تُوسَّع). والخطوة المتداخلة
// هي الفجوة: `check:dist` تشغّل `node scripts/check-copy.mjs`، و`check:copy`
// سكربت قائم بذاته لا يُنادى بـ`npm run`، فمشتقّ لا يعرف إلا `npm run` يعطي 54
// بينما القائمة 55 — وهو ما أوقف تشغيل 38f27c3 كله: «لم يُشغَّل شيء».
//
// القاعدة: كل خطوة تُشغَّل لها اسم واحد. تُحلّ الخطوة إلى مفتاح سكربت يساوي
// نصّها، وإلا إلى المفتاح الذي يحمل ملفّها — وأقصر قيمة تحمله، لأن `check:dist`
// يحتوي `check-copy.mjs` أيضًا لأنه يوسّع إلى الخطوتين.
export const gateNames = (scripts, roots = ["verify:code", "verify:render"]) => {
  const nameOf = (step) => {
    for (const [k, v] of Object.entries(scripts)) if (v === step) return k;
    const m = /scripts\/([\w.-]+\.mjs)/.exec(step);
    if (m) {
      const cand = Object.entries(scripts).filter(([, v]) => v.includes(m[1])).sort((a, b) => a[1].length - b[1].length);
      if (cand.length) return cand[0][0];
    }
    return null;
  };
  const names = [];
  const unnamed = [];
  const seen = new Set();
  const walk = (key) => {
    const body = scripts[key];
    if (body === undefined) throw new Error(`لا سكربت بهذا الاسم: ${key}`);
    for (const part of body.split(/\s+&&\s+/).map((s) => s.trim()).filter(Boolean)) {
      const m = /^npm run (?:-s )?([\w:.-]+)$/.exec(part);
      if (m) {
        if (seen.has(m[1])) continue;
        seen.add(m[1]);
        names.push(m[1]);
        walk(m[1]);
        continue;
      }
      const n = nameOf(part);
      if (n) { if (!names.includes(n)) names.push(n); }
      else unnamed.push(part);
    }
  };
  for (const r of roots) walk(r);
  return { names, unnamed };
};
