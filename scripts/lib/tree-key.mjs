// بصمة الشجرة: نفس بصمة المصدر التي يستعملها check:contrast (src + public +
// ملفّات البناء)، لأن سؤال «هل تحرّك الكود منذ آخر إثبات؟» هو سؤالها نفسه.
// مفصولة هنا كي لا تُكتب مرّتين وتنحرف إحداهما عن الأخرى.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

const INPUT_ROOTS = ["src", "public"];
const INPUT_FILES = ["index.html", "vite.config.ts", "vite.config.js",
  "tailwind.config.js", "tailwind.config.ts", "postcss.config.js"];

export const treeKey = (root = process.cwd()) => {
  const files = [];
  const walk = (dir) => {
    let ents; try { ents = readdirSync(`${root}/${dir}`, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = `${dir}/${e.name}`;
      if (e.isDirectory()) walk(p); else files.push(p);
    }
  };
  for (const r of INPUT_ROOTS) walk(r);
  for (const f of INPUT_FILES) { try { readFileSync(`${root}/${f}`); files.push(f); } catch { /* غائب */ } }
  const h = createHash("sha256");
  for (const f of files.sort()) { h.update(f); h.update(readFileSync(`${root}/${f}`)); }
  return h.digest("hex").slice(0, 16);
};
