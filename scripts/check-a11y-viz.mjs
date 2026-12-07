// حدّ قارئ الشاشة للرسم: هل للمشهد اسم ووصف، وهل القماش التقني مخفي،
// وهل للنتيجة منطقة حيّة يعلنها القارئ عند تغيّرها؟
// يُقاس من شجرة الوصول الحقيقية (Accessibility.getFullAXTree) لا من السمات في المصدر.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";

const PORT_WEB = 4300 + Math.floor(Math.random() * 400);
const BASE = process.env.A11Y_BASE || `http://127.0.0.1:${PORT_WEB}/`;
const PORT = 9360;
const ALL_ROUTES = ["layers", "volcano", "quake", "plates", "waves", "rock", "time"];
// العدد المتوقّع لكل معامل: عدد العقد المصوّرة المسمّاة. بلا عدد متوقّع، فقدان
// عقدتين من ثلاث على «layers» يمرّ: «1/1» ليست نجاحًا إذا كان المتوقّع ثلاثة.
// القيم مقروءة من تشغيل سليم كامل (2026-12-07، 121 فحصًا، صفر إخفاق).
const EXPECTED = { layers: 3, volcano: 1, quake: 1, plates: 1, waves: 1, rock: 1, time: 1 };
// يمكن تشغيل جزء من المسارات: node scripts/check-a11y-viz.mjs layers quake
const ROUTES = process.argv.slice(2).length ? process.argv.slice(2) : ALL_ROUTES;
const t0 = Date.now();
// إن قُتل الفحص قبل أن ينتهي فهو لم ينجح: نصرّح بالفشل بدل أن يمرّ بصمت
for (const sig of ["SIGTERM", "SIGINT"]) process.on(sig, () => { console.error(`\n✗ قُتل الفحص بـ${sig} قبل أن يكمل — لا يُعدّ ناجحًا`); process.exit(1); });


let server = null;
if (!process.env.A11Y_BASE) server = spawn("./node_modules/.bin/vite", ["preview", "--port", String(PORT_WEB), "--strictPort", "--host", "127.0.0.1"], { stdio: "ignore" });
process.on("exit", () => { try { server?.kill("SIGKILL"); } catch { /* انتهى */ } });

const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
if (!chrome) { console.error("✗ لا Chrome"); process.exit(1); }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (let i = 0; i < 200; i++) {
  try { const r = await fetch(BASE); if (r.ok) break; } catch { /* لم يجهز */ }
  await sleep(300);
}

const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  "--user-data-dir=/tmp/cdp-a11yviz", "about:blank"], { stdio: "ignore" });
let page;
for (let i = 0; i < 200; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    page = list.find((t) => t.type === "page");
    if (page) break;
  } catch { /* لم يجهز */ }
  await sleep(250);
}
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const x = JSON.parse(m.data); if (x.id && pending.has(x.id)) { pending.get(x.id)(x); pending.delete(x.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

await send("Page.enable");
await send("Runtime.enable");
await send("Accessibility.enable");
await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

// الانتظار على الجاهزية لا على ساعة: نوم ثابت 2600 مللي ثانية أعطى إخفاقًا
// كاذبًا على «volcano» (0/0) في تشغيل بطيء ثم نجاحًا في التشغيل الكامل. الانتظار
// يُعيد قراءة الشجرة نفسها حتى تصل إلى العدد المتوقّع، فلا يخفّض المعيار ولا
// يمرّر صفحة لم تُركَّب: إن لم تصل خلال المهلة يُخفق ويُسمّى العدد الذي وجده.
const evaluate = async (expr) => (await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const MOUNT_WAIT_MS = 12000, MOUNT_POLL_MS = 400;
const readTree = async () => {
  const tree = await send("Accessibility.getFullAXTree", {});
  const nodes = tree.result?.nodes || [];
  const val = (n, k) => n[k]?.value ?? "";
  const imgs = nodes.filter((n) => ["image", "Canvas", "graphics-document", "group", "figure"].includes(val(n, "role")));
  const named = imgs.filter((n) => val(n, "name").trim().length > 0);
  return { nodes, val, imgs, named };
};

let failures = 0;
for (const route of ROUTES) {
  // الإثبات السالب: A11Y_EXPECT_PLANT=1 يضاعف المتوقّع، فيجب أن يُخفق البوابة
  // ويطبع العدد الذي وجده مقابل المتوقّع. بوابة لا تُخفق حين يُرفع سقفها لا تحرس شيئًا.
  const want = (EXPECTED[route] ?? 1) * (process.env.A11Y_EXPECT_PLANT === "1" ? 2 : 1);
  await send("Page.navigate", { url: `${BASE}#/${route}` });
  const t1 = Date.now();
  let r = await readTree();
  while (r.named.length < want && Date.now() - t1 < MOUNT_WAIT_MS) {
    await sleep(MOUNT_POLL_MS);
    r = await readTree();
  }
  const mounted = await evaluate(`!!document.querySelector('main')`);
  const { nodes, val, imgs, named } = r;
  if (!mounted) console.error(`   «${route}» لم يُركَّب: لا عنصر main بعد ${MOUNT_WAIT_MS} مللي ثانية`);
  const described = named.filter((n) => val(n, "description").trim().length > 0);
  const canvases = nodes.filter((n) => val(n, "role") === "Canvas");
  const status = nodes.filter((n) => ["status", "alert"].includes(val(n, "role")));
  const ok = named.length >= want && described.length > 0 && canvases.length === 0 && status.length > 0;
  if (!ok) failures++;
  console.log(`${ok ? "✓" : "✗"} ${route}: صور مسمّاة ${named.length}/${imgs.length} (المتوقّع ${want})، موصوفة ${described.length}، قماش مكشوف ${canvases.length}، منطقة حيّة ${status.length}`);
  if (named.length < want) console.error(`   عقد مصوّرة مسمّاة ${named.length} والمتوقّع ${want} — ${named.length === 0 ? "لا عقدة صورة مسمّاة، فالصفحة لم تُركَّب أو فقدت اسمها" : "نقص في العقد المسمّاة"}`);
  else if (described.length === 0) console.error(`   الاسم «${val(named[0], "name").slice(0, 40)}» بلا وصف`);
  if (canvases.length) console.error(`   قماش بلا اسم: ${val(canvases[0], "name") || "(فارغ)"}`);
  if (status.length === 0) console.error("   لا منطقة حيّة للنتيجة");
}
ws.close();
closeTree(proc);
if (failures) { console.error(`\n✗ ${failures} من ${ROUTES.length} معامل ناقص الاسم أو الوصف أو المنطقة الحيّة`); process.exit(1); }
console.log(`\n✓ ${ROUTES.length} معامل: لكل مشهد اسم ووصف، ولا قماش مكشوف، ولكل نتيجة منطقة حيّة (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
// الخروج الصريح: عملية Chrome المعلّقة تُبقي حلقة الأحداث حيّة، فيُقتل الفحص بعد طباعة نجاحه
process.exit(0);
