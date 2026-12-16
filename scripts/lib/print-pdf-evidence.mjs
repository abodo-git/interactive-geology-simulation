import { rmSync, statSync } from "node:fs";
import { join } from "node:path";

// Each attempt must produce and parse its own file. A clean Chrome exit alone
// is not proof that a PDF was saved or that the output was readable.
export function readFreshPrintPdf(directory, route, print, read) {
  const problems = [];
  for (let attempt = 1; attempt <= 2; attempt++) {
    const path = join(directory, `${route}-${attempt}.pdf`);
    try {
      rmSync(path, { force: true });
      print(path);
      const info = statSync(path, { throwIfNoEntry: false });
      if (!info?.isFile() || info.size === 0) throw new Error("كروم لم يكتب ملف PDF جديدًا غير فارغ");
      return { value: read(path), attempt };
    } catch (e) {
      problems.push(e.message);
    }
  }
  return { error: problems.join(" · ") };
}
