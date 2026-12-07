// حدّ لوحة المفاتيح وقارئ الشاشة: لكل معمل، هل يمكن تشغيله وتغيير معامله
// وقراءة نتيجته بلا فأرة وبلا شاشة؟ تُقاس الأشياء لا تُوصف:
// ترتيب التركيز، اسم كل عنصر، هل يظهر موضع التركيز، هل يستجيب المنزلق للأسهم،
// وهل للقماش بديل نصي وهل للقراءة منطقة حيّة.
import "./lib/self-wrap.mjs";
import { closeTree } from "./lib/chrome-lifecycle.mjs";
import { spawn, execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";

const BASE = process.argv[2] || "http://127.0.0.1:4330/";
const OUT = process.argv[3] || "/downloads";
const PORT = 9344;
const LABS = ["layers", "waves", "quake", "volcano", "plates", "time"];

const chrome = ["google-chrome", "google-chrome-stable", "chromium"]
  .find((b) => { try { execFileSync("which", [b], { stdio: "ignore" }); return true; } catch { return false; } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const proc = spawn(chrome, ["--headless=new", "--no-sandbox", "--disable-gpu", `--remote-debugging-port=${PORT}`,
  "--user-data-dir=/tmp/cdp-a11y", "about:blank"], { stdio: "ignore" });

async function firstPage() {
  for (let i = 0; i < 40; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const p = list.find((t) => t.type === "page");
      if (p) return p;
    } catch { /* لم يجهز */ }
    await sleep(250);
  }
  throw new Error("no debugger");
}
const page = await firstPage();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const x = JSON.parse(m.data); if (x.id && pending.has(x.id)) { pending.get(x.id)(x); pending.delete(x.id); } };
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send("Runtime.evaluate", { expression: e, returnByValue: true })).result?.result?.value;
await send("Page.enable"); await send("Runtime.enable"); await send("Input.setIgnoreInputEvents", { ignore: false });

await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

const COLLECT = `(() => {
  const vis = (el) => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none"; };
  const nameOf = (el) => {
    const al = el.getAttribute("aria-label");
    if (al) return { name: al.trim().slice(0, 40), src: "aria-label" };
    const lb = el.getAttribute("aria-labelledby");
    if (lb) { const t = lb.split(/\\\\s+/).map((i) => document.getElementById(i)?.textContent || "").join(" ").trim(); if (t) return { name: t.slice(0, 40), src: "aria-labelledby" }; }
    const t = (el.textContent || "").replace(/\\\\s+/g, " ").trim();
    if (t) return { name: t.slice(0, 40), src: "text" };
    if (el.title) return { name: el.title.slice(0, 40), src: "title" };
    const ph = el.getAttribute("placeholder");
    if (ph) return { name: ph.slice(0, 40), src: "placeholder" };
    return { name: "", src: "none" };
  };
  const sel = (el) => {
    const parts = [];
    let e = el;
    while (e && e.nodeType === 1 && parts.length < 3) {
      let s = e.tagName.toLowerCase();
      const c = typeof e.className === "string" ? e.className.trim() : "";
      if (c) s += "." + c.split(/\\\\s+/).slice(0, 2).join(".");
      parts.unshift(s); e = e.parentElement;
    }
    return parts.join(">");
  };
  const focusables = [...document.querySelectorAll('a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(vis).filter((el) => !el.disabled);
  const items = focusables.map((el, i) => {
    const n = nameOf(el);
    const s = getComputedStyle(el);
    return { i, sel: sel(el), tag: el.tagName.toLowerCase(), type: el.type || null,
      name: n.name, nameSrc: n.src,
      focusStyle: (s.outlineStyle !== "none" && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== "none",
      ariaLive: el.getAttribute("aria-live"), role: el.getAttribute("role") };
  });
  const canvases = [...document.querySelectorAll("canvas")].map((c) => ({
    sel: sel(c), role: c.getAttribute("role"), ariaLabel: c.getAttribute("aria-label"),
    labelled: c.getAttribute("aria-labelledby"), fallback: (c.textContent || "").trim().slice(0, 40),
    tabindex: c.getAttribute("tabindex"),
  }));
  const live = [...document.querySelectorAll('[aria-live], [role="status"], [role="alert"]')].filter(vis)
    .map((el) => ({ sel: sel(el), live: el.getAttribute("aria-live") || el.getAttribute("role"), text: (el.textContent || "").replace(/\\\\s+/g, " ").trim().slice(0, 60) }));
  const ranges = [...document.querySelectorAll('input[type="range"]')].filter(vis).map((el, i) => ({ i, sel: sel(el), value: el.value, min: el.min, max: el.max, label: nameOf(el).name }));
  return JSON.stringify({ focusableCount: focusables.length, items, canvases, live, ranges, unnamed: items.filter((x) => !x.name).length, noFocusRing: items.filter((x) => !x.focusStyle).length });
})()`;

const results = [];
for (const lab of LABS) {
  await send("Page.navigate", { url: `${BASE}#/${lab}` });
  await sleep(3000);
  const c = JSON.parse(await ev(COLLECT));

  // المنزلق الأول: هل يتغيّر بالأسهم؟
  let slider = null;
  if (c.ranges.length) {
    slider = { label: c.ranges[0].label, before: c.ranges[0].value };
    await ev(`(() => { const r = document.querySelectorAll('input[type="range"]')[0]; if (r) { r.focus(); } return true; })()`);
    for (let k = 0; k < 5; k++) {
      await send("Input.dispatchKeyEvent", { type: "rawKeyDown", windowsVirtualKeyCode: 39, code: "ArrowRight", key: "ArrowRight" });
      await send("Input.dispatchKeyEvent", { type: "keyUp", windowsVirtualKeyCode: 39, code: "ArrowRight", key: "ArrowRight" });
    }
    await sleep(250);
    slider.after = await ev(`document.querySelectorAll('input[type="range"]')[0]?.value ?? null`);
    slider.changed = slider.before !== slider.after;
  }

  // تركيز فعلي: هل يُظهر أول عنصر قابل للتركيز حلقة تركيز؟
  const ring = await ev(`(() => {
    const el = document.querySelector("main button, main input, main [tabindex]");
    if (!el) return JSON.stringify(null);
    const before = getComputedStyle(el);
    const b = { outline: before.outlineStyle + " " + before.outlineWidth, shadow: before.boxShadow.slice(0, 40) };
    el.focus();
    const after = getComputedStyle(el);
    return JSON.stringify({ tag: el.tagName.toLowerCase(), label: (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30),
      before: b, after: { outline: after.outlineStyle + " " + after.outlineWidth, shadow: after.boxShadow.slice(0, 40) },
      visibleChange: b.outline !== after.outline || b.shadow !== after.shadow });
  })()`);

  results.push({ lab, focusableCount: c.focusableCount, unnamed: c.unnamed, noFocusRing: c.noFocusRing,
    unnamedItems: c.items.filter((x) => !x.name).map((x) => `${x.tag}:${x.sel}`).slice(0, 5),
    canvases: c.canvases, live: c.live.slice(0, 3), ranges: c.ranges.length, slider, focusRing: JSON.parse(ring || "null") });
  console.log(lab, `focusables ${c.focusableCount}`, `unnamed ${c.unnamed}`, `noring ${c.noFocusRing}`,
    `canvas ${c.canvases.length ? (c.canvases[0].ariaLabel || c.canvases[0].role || "بلا اسم") : "—"}`,
    `live ${c.live.length}`, `slider ${slider ? (slider.changed ? "أسهم ✓" : "أسهم ✗") : "—"}`);
}
writeFileSync(`${OUT}/a11y-floor.json`, JSON.stringify(results, null, 1));
ws.close(); closeTree(proc);
