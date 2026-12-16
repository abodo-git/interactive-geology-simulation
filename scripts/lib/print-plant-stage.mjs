import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// Plants are served from a disposable tree. Even abrupt process death cannot
// leave the original build carrying injected HTML.
export function stagePrintPlant(dist, htmlInjection) {
  const temp = mkdtempSync(join(tmpdir(), "geolab-print-plant-"));
  const outDir = join(temp, "dist");
  const dispose = () => rmSync(temp, { recursive: true, force: true });
  try {
    cpSync(dist, outDir, { recursive: true, dereference: true });
    const entry = join(outDir, "index.html");
    const original = readFileSync(entry, "utf8");
    if (!original.includes("</head>")) throw new Error("dist/index.html: لم أجد نهاية الرأس لوضع غرس الطباعة");
    writeFileSync(entry, original.replace("</head>", () => `${htmlInjection}</head>`));
    return { outDir, dispose };
  } catch (e) {
    dispose();
    throw e;
  }
}
