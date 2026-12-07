// الأداة التي تُشغَّل يدويًّا تُغلق على نفسها: إن لم تكن داخل فضاء عمليات تُعيد
// تشغيل نفسها عبر gate-run.sh، فتصير كل أداة تُشغّل Chrome داخل الفضاء بلا أن
// يتذكّر أحد.
//
// العلامة GATE_WRAPPED يضعها gate-run.sh قبل exec. بلا هذه العلامة، فحصٌ سقط إلى
// غير الفضاء (النواة رفضت unshare) كان سيعيد تشغيل نفسه بلا نهاية.
import { spawnSync } from "node:child_process";

if (process.env.GATE_WRAPPED !== "1") {
  const r = spawnSync("sh", ["scripts/lib/gate-run.sh", ...process.argv.slice(1)], { stdio: "inherit" });
  process.exit(r.status ?? 1);
}
