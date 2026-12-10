// كل قاعدة في بوّابة اللمس لها نبات يحرسها، والوصلة بينهما جدول في
// docs/gate-rules.md يُقرأ هنا لا يُتذكَّر. قاعدة بلا نبات هي بالضبط ما مات
// صامتًا جولة كاملة (قاعدة الـ8px: كانت تُطبع 0 ولا شيء يحرّكها).
//
// يفحص ثلاثة أشياء: كل صفّ يسمّي نباتًا · كل نبات مسمّى موجود فعلًا في
// check-tap.mjs · كل نبات موجود مسمّى في صفّ واحد.
import { readFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const doc = readFileSync(new URL("docs/gate-rules.md", ROOT), "utf8");
const tap = readFileSync(new URL("scripts/check-tap.mjs", ROOT), "utf8");

// النباتات الحقيقية: ما تقارنه البوّابة فعلًا.
const real = new Set();
for (const m of tap.matchAll(/PLANT === "([^"]+)"/g)) real.add(m[1]);
if (!real.size) { console.error("✗ لا نباتات في check-tap.mjs — لا شيء يُفحص"); process.exit(1); }

const start = doc.indexOf("## Plants: one per rule");
if (start < 0) { console.error("✗ لا جدول نباتات في docs/gate-rules.md — الوصلة غير قابلة للفحص"); process.exit(1); }
const table = doc.slice(start).split("\n").filter((l) => l.trim().startsWith("|"));
const rows = [];
for (const line of table) {
  const cells = line.split("|").map((c) => c.trim()).filter((c, i, a) => !(i === 0 && c === "") && !(i === a.length - 1 && c === ""));
  if (!cells.length) continue;
  if (/^-+$/.test(cells[0].replace(/[:\s]/g, ""))) continue;          // فاصل الجدول
  if (/^rule$/i.test(cells[0])) continue;                              // الترويسة
  if (!cells[0].startsWith("tap.")) continue;
  rows.push({ rule: cells[0], plant: (cells[1] || "").trim(), moves: (cells[2] || "").trim() });
}

const bad = [];
const seenRules = new Set();
const claimed = new Map();
for (const r of rows) {
  if (seenRules.has(r.rule)) bad.push(`قاعدة مكرّرة: ${r.rule}`);
  seenRules.add(r.rule);
  if (!r.plant) { bad.push(`قاعدة بلا نبات: ${r.rule}`); continue; }
  if (r.plant === "all") continue;   // صفّ القاعدة الحاكمة: لا يدّعي نباتًا
  if (!real.has(r.plant)) { bad.push(`نبات غير موجود: ${r.rule} ⇒ TAP_PLANT=${r.plant}`); continue; }
  if (claimed.has(r.plant)) bad.push(`نبات يحرس قاعدتين: ${r.plant} (${claimed.get(r.plant)} و${r.rule})`);
  claimed.set(r.plant, r.rule);
  if (!r.moves) bad.push(`صفّ لا يقول ما يحرّكه نباته: ${r.rule}`);
}
for (const p of real) if (!claimed.has(p)) bad.push(`نبات لا تحرسه قاعدة في الجدول: TAP_PLANT=${p}`);

// أثر معلن لكل نبات: العدد الذي يزعم تحريكه. نبات بلا إعلان، أو بإعلان صفر،
// هو نبات قد يمرّ ولا يحرّك شيئًا — وهو ما حدث فعلًا مع نبات 1.
const expect = new Map();
for (const m of tap.matchAll(/"([^"]+)":\s*\{\s*metric:\s*"([^"]+)",\s*min:\s*(-?\d+)/g)) expect.set(m[1], { metric: m[2], min: Number(m[3]) });
for (const p of real) {
  const e = expect.get(p);
  if (!e) { bad.push(`نبات بلا أثر معلن: TAP_PLANT=${p}`); continue; }
  if (!(e.min > 0)) bad.push(`نبات يعلن أثرًا صفريًّا: TAP_PLANT=${p} (${e.metric} min=${e.min}) — الصفر ليس أثرًا`);
}
for (const k of expect.keys()) if (!real.has(k)) bad.push(`أثر معلن لنبات غير موجود: ${k}`);
const metaRow = rows.find((r) => r.plant === "all");
if (!metaRow) bad.push("لا صفّ لقاعدة أثر النبات (tap.plant-effect ⇒ all)");

if (bad.length) {
  console.error("✗ جدول النباتات لا يطابق البوّابة:");
  for (const b of bad) console.error("  ✗ " + b);
  process.exit(1);
}
console.log(`✓ النباتات: ${rows.length} قاعدة، لكل واحدة نبات موجود ومسمّى مرّة واحدة (${[...claimed.keys()].join("، ")})`);
