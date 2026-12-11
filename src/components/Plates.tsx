import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Globe2, RotateCw, Tags, Gauge, Navigation2, Info } from "lucide-react";
import { plates, boundaries, boundaryTypeAr, boundaryColors, type Plate } from "../data/content";
import { simState } from "../store";
import { hasWebGL } from "../utils/webgl";
import { frameDamping } from "../lib/time-damping";
import { readParam, writeParam } from "../utils/viewState";
import { prefersReducedMotion, useReducedMotion } from "../utils/motion";
import { PageHeader, Panel, Badge, NoWebGL } from "./ui";
import earthTex from "../assets/earth.jpg";

const R = 10;
function llToVec(lat: number, lon: number, r: number): THREE.Vector3 {
  const phi = (lat * Math.PI) / 180;
  const lam = (lon * Math.PI) / 180;
  return new THREE.Vector3(r * Math.cos(phi) * Math.cos(lam), r * Math.sin(phi), -r * Math.cos(phi) * Math.sin(lam));
}
// الحبّة تُقاس على نصّها: عرضها = عرض النصّ + حشوة، لا 384 ثابتة. الاسم الطويل
// («الصفيحة الهندية الأسترالية») كان حبره يمتدّ 423 بكسل على حدّ 345 في إطار
// 180°، أي نحو 20 بكسل خارج الحبّة من كل جانب. والتكبير لا يفتح بلا حدّ: سقف
// PILL_MAX يُشتقّ من أصغر فراغ بين تسميتين في الوضعيات الأربع (يُطبع في البوّابة)،
// لأن الحبّة التي تدخل في القماش وتصطدم بجارتها لا تزال مكسورة. الحجم لا يُصغَّر
// إلا فوق السقف، وحينها يُطبع الحجم الذي نزل إليه.
const PILL_PAD = 12;
// الغلاف الداكن تحت حدّ فاتح هو الافتراضي منذ 2026-12-07 (البديل E في
// docs/gate-rules.md): أدنى مئين عاشر للحافّة 4.40 عند 180° على أربع وضعيات،
// والحدّ الملوّن وحده كان 2.72. و?pill=plain يعيد النسخة القديمة للمقارنة على
// البناء نفسه، فلا يصير الفرق بين نسختين فرقًا بين بناءين.
const PILL_CASING = typeof location === "undefined" || new URLSearchParams(location.search).get("pill") !== "plain";
const PILL_MIN = 240;
const PILL_MAX = 508;
function makeLabel(text: string, color: string): THREE.Sprite {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 128;
  const g = c.getContext("2d")!;
  let size = 40;
  g.font = `bold ${size}px Cairo, Tajawal, sans-serif`;
  let tw = g.measureText(text).width;
  let pw = Math.max(PILL_MIN, Math.min(PILL_MAX, tw + 2 * PILL_PAD));
  while (size > 20 && tw + 2 * PILL_PAD > PILL_MAX) {
    size -= 2;
    g.font = `bold ${size}px Cairo, Tajawal, sans-serif`;
    tw = g.measureText(text).width;
    pw = Math.max(PILL_MIN, Math.min(PILL_MAX, tw + 2 * PILL_PAD));
  }
  const x0 = (512 - pw) / 2;
  g.fillStyle = "rgba(6,8,12,0.82)";
  g.beginPath();
  g.roundRect(x0, 26, pw, 76, 22);
  g.fill();
  if (PILL_CASING) {
    g.strokeStyle = "rgba(4,7,14,0.95)"; g.lineWidth = 10;
    g.beginPath(); g.roundRect(x0, 26, pw, 76, 22); g.stroke();
  }
  g.strokeStyle = PILL_CASING ? "#e8eef7" : color; g.lineWidth = 3;
  g.beginPath(); g.roundRect(x0, 26, pw, 76, 22); g.stroke();
  g.fillStyle = "#f1f5f9";
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  // depthTest: false — التسمية لوحة إعلانية على سطح كرة، وجزؤها الداخلي (نحو
  // مركز القرص) يقع خلف السطح نفسه قرب الحدّ فيُقصّ عند محيط الكرة، لا عند
  // حدّ القماش: «صفيحة المحيط الهادئ» قُرئت «يحة المحيط الهادئ»، وحدّها الداخلي
  // 0% تغطية في ثلاث عرضات (label-ink.py). وهذا آمن فقط لأن حجب الوجه البعيد
  // قائم قبلها في placeLabels: تسمية بلا depthTest وبلا cull كانت تُطبع فوق
  // الوجه القريب من الخلف. لا تُزل أحدهما دون الآخر.
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false }));
  s.renderOrder = 998; // فوق السطح، وتحت حلقة الاختيار (999)
  s.scale.set(6.4, 1.6, 1);
  // هندسة الحبّة تُحمَل مع الـsprite: مقياس الحافّة يقيس على الحدّ المرسوم، لا على
  // 64/448 ثابتة، وإلا قاس على حرف بعد أن صار الحدّ في موضع آخر.
  s.userData.pill = { u0: x0, u1: x0 + pw, v0: 26, v1: 102, pw, size, tw };
  return s;
}

// شرح أنواع الحدود من مصدر واحد: الشاشة تطبعه في لوحتها، والطباعة تطبعه في
// كتلة الورق. نصّان مكتوبان بيدين ينحرفان، ونصّ واحد لا ينحرف.
const BOUNDARY_NOTE: Record<string, string> = {
  divergent: "توليد قشرة جديدة — ظهور محيطية",
  convergent: "انغماس — خنادق وجبال وبراكين",
  transform: "انزلاق جانبي — زلازل ضحلة عنيفة",
};

export default function Plates() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webgl, setWebgl] = useState(() => hasWebGL());
  const globeRef = useRef<THREE.Mesh | null>(null);
  const [selected, setSelected] = useState<Plate | null>(null);
  const selectedRef = useRef<Plate | null>(null);
  // من طلب تقليل الحركة لا تُدار الكرة من نفسها؛ الزرّ يبقى، والاستجابة تبقى.
  const reduceMotion = useReducedMotion();
  const [spin, setSpin] = useState(() => !prefersReducedMotion());
  useEffect(() => { if (reduceMotion) setSpin(false); }, [reduceMotion]);
  const chooseRef = useRef<((bb: Plate | null) => void) | null>(null);
  // رابط آخر إلى صفيحة أخرى والصفحة مركّبة: الاختيار يتبع الرابط
  useEffect(() => {
    const onHash = () => {
      const pl = plates.find((x) => x.id === readParam("p"));
      if (pl && selectedRef.current?.id !== pl.id) chooseRef.current?.(pl);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const [labels, setLabels] = useState(true);
  const [legendOpen, setLegendOpen] = useState(false);
  const labelsGroupRef = useRef<THREE.Group | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);

  useEffect(() => {
    if (!webgl) return;
    const mount = mountRef.current!;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04060b);

    const camera = new THREE.PerspectiveCamera(42, mount.clientWidth / mount.clientHeight, 0.1, 800);
    camera.position.set(2, 12, 26);
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true });
      // القماش تقني: الحاوية المسمّاة هي التي يقرأها قارئ الشاشة
      renderer.domElement.setAttribute("aria-hidden", "true");
    } catch {
      // تعريف WebGL ينجح أحياناً بينما يفشل إنشاء السياق (تعريفات قديمة) — نعرض البديل النصي
      setWebgl(false);
      return;
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    // قِيس في 2026-12-11 على 360×780: بعد سحب أفقي 140 بكسل تُقرأ مواضع المراسي
    // كل 100 مللي ثانية حتى تهبط الحركة تحت 0.05 بكسل بين قراءتين.
    //   0.05 ← انزلاق 290 بكسل، ولا هدوء تحت 1 بكسل خلال 8 ث (السكون التامّ 9.6 ث)
    //   0.20 ← انزلاق  96 بكسل، وهدوء تحت 1 بكسل عند 1.0 ث
    //   0.35 ← انزلاق  37 بكسل، وهدوء تحت 1 بكسل عند 0.5 ث (التامّ 0.9 ث)
    // والاختيار 0.35 لأن 290 بكسل انزلاقًا بعد 140 بكسل سحبًا تُخرج الصفيحة من
    // تحت الإصبع في صفحة تُنقر — عيب لا نعومة. و37 بكسل أي عُشر عرض القماش.
    //
    // و0.35 هذه **قيمة مرجعية على 60 إطار/ث**، لا معامل لكل إطار: تُشتقّ في حلقة
    // الرسم من الزمن المنقضي (`frameDamping`). قِيس على نفس الشجرة أن التخميد
    // بالإطار يعطي 18 إطارًا في كل الأحوال — 1.4 ث عند 13 إطار/ث و7.6 عند 2 —
    // فالرقم كان صحيحًا والكمية التي يصفها لم تكن الزمن.
    const PLATES_DAMPING = 0.35;
    controls.minDistance = 13;
    controls.maxDistance = 60;
    // الإمالة: السحب الأفقي يدير والسحب الرأسي يميل — والحدّ خمس درجات من
    // كل قطب حتى لا تنقلب الكرة رأسًا على عقب. الافتراضي صفر إلى 180 يسمح
    // بالانقلاب الكامل، فيصل المستخدم إلى كرة مقلوبة لا يقصدها.
    controls.minPolarAngle = (5 * Math.PI) / 180;
    controls.maxPolarAngle = (175 * Math.PI) / 180;
    controls.autoRotate = spin;
    controls.autoRotateSpeed = 0.55;
    controlsRef.current = controls;
    // هامش رأسي: القرص كان يملأ ارتفاع القماش تمامًا (302 من 334 عرضًا على
    // الهاتف، والارتفاع كلّه على 1280)، فلا يبقى موضع تدخل فيه تسمية كاملة
    // داخل الحدود. يُبعَد القمر بمقدار يحصر قطر القرص في 86% من أصغر بُعد
    // زاوي — مساحة للتسمية، بلا تصغير يُرى على الشاشة.
    const fitGlobe = () => {
      const W = mount.clientWidth || 1, H = mount.clientHeight || 1;
      const halfV = (camera.fov * Math.PI) / 360;
      const halfH = Math.atan(Math.tan(halfV) * (W / H));
      const theta = Math.min(0.86 * halfV, 0.86 * halfH);
      const d = R / Math.sin(theta);
      camera.position.copy(camera.position.clone().normalize().multiplyScalar(d));
      controls.maxDistance = Math.max(60, d * 1.6);
      controls.update();
    };
    fitGlobe();

    scene.add(new THREE.AmbientLight(0xaabbdd, 0.85));
    const sun = new THREE.DirectionalLight(0xfff1d6, 2.6);
    sun.position.set(26, 14, 18);
    scene.add(sun);

    // نجوم
    {
      const n = 1100;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const v = new THREE.Vector3().randomDirection().multiplyScalar(220 + Math.random() * 260); pos.set([v.x, v.y, v.z], i * 3); }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xb8c8e8, size: 0.9, transparent: true, opacity: 0.85 })));
    }

    // الكرة الأرضية
    const tex = new THREE.TextureLoader().load(earthTex);
    tex.colorSpace = THREE.SRGBColorSpace;
    const globe = new THREE.Mesh(
      new THREE.SphereGeometry(R, 128, 96),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, metalness: 0.05 })
    );
    globeRef.current = globe;
    scene.add(globe);

    // الغلاف الجوي
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(R * 1.055, 64, 48),
      new THREE.MeshBasicMaterial({ color: 0x3d7bd6, transparent: true, opacity: 0.12, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    scene.add(atmo);

    const overlay = new THREE.Group();
    globe.add(overlay);

    // حدود الصفائح
    const slerpPts = (a: THREE.Vector3, b: THREE.Vector3, n: number, r: number) => {
      const out: THREE.Vector3[] = [];
      const an = a.clone().normalize(), bn = b.clone().normalize();
      const angle = an.angleTo(bn);
      if (angle < 1e-4) return [a.clone()];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const s1 = Math.sin((1 - t) * angle) / Math.sin(angle);
        const s2 = Math.sin(t * angle) / Math.sin(angle);
        out.push(an.clone().multiplyScalar(s1).add(bn.clone().multiplyScalar(s2)).normalize().multiplyScalar(r));
      }
      return out;
    };
    boundaries.forEach((b) => {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < b.pts.length - 1; i++) {
        const seg = slerpPts(llToVec(b.pts[i][0], b.pts[i][1], 1), llToVec(b.pts[i + 1][0], b.pts[i + 1][1], 1), 10, R * 1.012);
        pts.push(...(i === 0 ? seg : seg.slice(1)));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: boundaryColors[b.type], transparent: true, opacity: 0.95 }));
      overlay.add(line);
      // نقاط متوهجة على الحدود
      const pg = new THREE.BufferGeometry().setFromPoints(pts.filter((_, i) => i % 3 === 0));
      const pm = new THREE.PointsMaterial({ color: boundaryColors[b.type], size: 0.16, transparent: true, opacity: 0.9 });
      overlay.add(new THREE.Points(pg, pm));
    });

    // أسهم الاتجاهات والتسميات
    const labelsGroup = new THREE.Group();
    labelsGroupRef.current = labelsGroup;
    // قياس التسميات: كائنات sprite لا عناصر DOM، فلا تراها بوّابة تقرأ الصفحة.
    // تُعرض صناديقها بالبكسل من الإسقاط نفسه الذي يرسمها، ويقرأها الفحص من هنا.
    const labelSprites: { name: string; sprite: THREE.Sprite }[] = [];
    globe.add(labelsGroup);
    plates.forEach((p) => {
      const center = llToVec(p.lat, p.lon, R * 1.02);
      // الاتجاه على المستوي المماسي
      const east = new THREE.Vector3(-Math.sin((p.lon * Math.PI) / 180), 0, -Math.cos((p.lon * Math.PI) / 180)).normalize();
      const north = new THREE.Vector3().crossVectors(center.clone().normalize(), east).negate().normalize();
      const rad = (p.dirDeg * Math.PI) / 180;
      const dir = east.clone().multiplyScalar(Math.sin(rad)).add(north.clone().multiplyScalar(Math.cos(rad))).normalize();
      const spd = parseFloat(p.speed);
      const len = 1.6 + Math.min(2.4, spd * 0.26);
      const arrow = new THREE.ArrowHelper(dir, center, len, 0xffa94d, len * 0.34, len * 0.2);
      (arrow.line.material as THREE.LineBasicMaterial).linewidth = 3;
      overlay.add(arrow);
      const lbl = makeLabel(p.name, "#f97316");
      lbl.position.copy(center.clone().normalize().multiplyScalar(R * 1.14));
      lbl.position.y += 0.9;
      labelsGroup.add(lbl);
      labelSprites.push({ name: p.name, sprite: lbl });
    });

    // الخطّ قبل القياس. تُبنى الحبّة من `measureText` في أوّل رسم، وقد لا يكون
    // خطّ Cairo جاهزًا بعد، فيُحسب عرض النصّ على خطّ بديل ثم يُرسم بالخطّ النهائي
    // فتتجاوز الجملة حدّها (قيس على البناء نفسه: كوكوس 274←289، أنتاركتيكا
    // 293←305، الكاريبي 272←281، أمريكا الجنوبية 391←399، الأفريقية 320←327،
    // أمريكا الشمالية 411←415). فتُعاد التسميات بعد وصول الخطّ: الحبّة تُقاس على
    // الخطّ الذي ستُرسم به. لا يُكبَّر PILL_MAX ولا يُصغَّر الخطّ — العيب في وقت
    // القياس لا في سقفه.
    let labelsAlive = true;
    document.fonts
      ?.load('bold 40px Cairo')
      .then(() => {
        if (!labelsAlive) return;
        labelSprites.forEach((entry) => {
          const next = makeLabel(entry.name, "#f97316");
          const old = entry.sprite;
          next.position.copy(old.position);
          next.scale.copy(old.scale);
          next.visible = old.visible;
          next.renderOrder = old.renderOrder;
          labelsGroup.add(next);
          labelsGroup.remove(old);
          old.material.map?.dispose();
          old.material.dispose();
          entry.sprite = next;
        });
      })
      .catch(() => { /* يبقى القياس الأوّل: لا يُخفى إخفاق الخطّ، ولا يُبنى عليه نجاح */ });

    // علامة الصفيحة المختارة: حلقة على الكرة نفسها. الاسم في اللوحة وحدها
    // لا يقول أي صفيحة تُوصف، وعلى الهاتف التسميات العائمة مُطفأة، فالحلقة هي
    // ما يربط الاسم بموضعه على النموذج.
    const marker = (() => {
      const c = document.createElement("canvas");
      c.width = 256; c.height = 256;
      const g = c.getContext("2d")!;
      // حلقة بلونين: حدّ غامق عريض تحت حبر كهرماني. القياس على الصورة أعطى
      // 28 زاوية من 90 تحت 1.5 تباينًا بحلقة لون واحد — تُرى على المحيط ولا
      // تُرى على أرض مضيئة. أحد اللونين يتفوّق على أي خلفية، فتُقرأ الحلقة دائمًا.
      g.strokeStyle = "rgba(4,7,14,0.92)"; g.lineWidth = 34;
      g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = "#fbbf24"; g.lineWidth = 14;
      g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.stroke();
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      // depthTest: false — الحلقة تُحيط بموضع على سطح الكرة، ونصفها يقع خلف
      // تقوّس السطح عند الحدّ فكانت تُرسم هلالًا لا حلقة. القياس: 28 زاوية من
      // 90 بلا بكسل حلقة إطلاقًا. الحلقة علامة اختيار لا جسم في المشهد، فترسم
      // فوقه كاملة.
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false }));
      sp.renderOrder = 999;
      sp.scale.set(2.6, 2.6, 1);
      sp.visible = false;
      scene.add(sp);
      return sp;
    })();

    // الاختيار في الفضاء الشاشي: تُقارن النقرة بمراكز الصفائح الظاهرة وحدها، فلا
    // تسمّي صفيحة على الوجه البعيد. واللمسة تُقبل داخل قرص نصف قطره 26 بكسل
    // (قطر 52، فوق الحدّ المطلوب 44) حول مركز الصفيحة؛ خارج القرص لا اختيار —
    // وإلا صارت لمسة على المحيط تسمّي أبعد صفيحة على الشاشة.
    const TAP_RADIUS_PX = 26;
    const screenOf = (p: Plate) => {
      const world = llToVec(p.lat, p.lon, R * 1.02);
      const v = world.clone().project(camera);
      const W = renderer.domElement.clientWidth || 1, H = renderer.domElement.clientHeight || 1;
      const facing = world.clone().normalize().dot(camera.position.clone().sub(world)) > 0;
      return { p, x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, facing };
    };
    const pick = (cx: number, cy: number): Plate | null => {
      // التسمية المرسومة تُنقر من صندوقها: قِيس على 1280 أن صندوق «صفيحة المحيط
      // الهادئ» يبعد 44 بكسل عن مرساتها، فنقرة على الاسم نفسه لا تسمّي شيئًا —
      // والاسم المرسوم يُقرأ هدفًا لا زينة. القرص حول المرساة يبقى لما لا تسمية
      // له (شاشة ضيّقة تُطفئ التسميات)، والفراغ يبقى فراغًا.
      let near: Plate | null = null, nearD = Infinity;
      for (const { name, sprite } of labelSprites) {
        if (!sprite.visible) continue;
        const p = plates.find((x) => x.name === name);
        if (!p) continue;
        const b = labelBox(sprite);
        if (Math.abs(cx - b.x) <= b.w / 2 && Math.abs(cy - b.y) <= b.h / 2) {
          const d = Math.hypot(b.x - cx, b.y - cy);
          if (d < nearD) { nearD = d; near = p; }
        }
      }
      if (near) return near;
      const pts = plates.map(screenOf).filter((sp) => sp.facing);
      let best: Plate | null = null, bestD = Infinity;
      for (const sp of pts) {
        const d = Math.hypot(sp.x - cx, sp.y - cy);
        if (d < bestD) { bestD = d; best = sp.p; }
      }
      return bestD <= TAP_RADIUS_PX ? best : null;
    };
    const choose = (bb: Plate | null) => {
      if (!bb) return;
      if (selectedRef.current?.id === bb.id) {
        setSelected(null); selectedRef.current = null; simState.plate = null; marker.visible = false;
        writeParam("p", null);
      } else {
        setSelected(bb); selectedRef.current = bb; simState.plate = bb.name;
        marker.position.copy(llToVec(bb.lat, bb.lon, R * 1.04));
        marker.visible = true;
        writeParam("p", bb.id); // رابط إلى صفيحة؛ replaceState، انظر viewState.ts
      }
    };
    chooseRef.current = choose;
    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      choose(pick(e.clientX - rect.left, e.clientY - rect.top));
    };
    renderer.domElement.addEventListener("click", onClick);
    // العودة إلى الصفحة أو فتح رابط ?p=: الصفيحة تُتحقَّق من قائمتنا؛ قيمة غريبة = بلا اختيار، لا صفيحة افتراضية
    const fromLink = plates.find((x) => x.id === readParam("p"));
    if (fromLink) choose(fromLink);

    // صندوق التسمية بالبكسل: من الإسقاط نفسه الذي يرسمها. التسمية التي يخرج
    // صندوقها عن القماش تُطفأ ولا تُرسم — تسمية مقطوعة في منتصف كلمة تُقرأ
    // عيبًا في الرسم، وتسمية غائبة تُقرأ تسمية غائبة.
    const labelBox = (sprite: THREE.Sprite) => {
      const W = renderer.domElement.clientWidth, H = renderer.domElement.clientHeight;
      const world = new THREE.Vector3().setFromMatrixPosition(sprite.matrixWorld);
      const v = world.clone().project(camera);
      const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      // المسافة على محور النظر، لا المسافة المستقيمة: حجم الـsprite على الشاشة
      // يعتمد على عمقه في فضاء الكاميرا. المسافة المستقيمة إلى تسمية قرب الحدّ
      // أطول من عمقها بنحو 15%، فكان الصندوق المبلَّغ أصغر من المرسوم: قصّه
      // الاختبار فقرأ حبّة سليمة مفتوحة، وقاس «داخل القماش» على صندوق مقصوص.
      const depth = -world.clone().applyMatrix4(camera.matrixWorldInverse).z;
      const px = H / (2 * Math.tan((camera.fov * Math.PI) / 180 / 2) * Math.max(depth, 0.001));
      const w = sprite.scale.x * px, h = sprite.scale.y * px;
      const m = 2;
      const inside = x - w / 2 >= m && x + w / 2 <= W - m && y - h / 2 >= m && y + h / 2 <= H - m;
      // مواجهة الكاميرا: الكرة مركزها الأصل، فالنقطة تُرى إذا كان اتجاهها
      // نحو الكاميرا. التسمية التي تُرسم لصفيحة على الوجه البعيد خطأ لا تفصيل.
      const facing = world.clone().normalize().dot(camera.position.clone().sub(world)) > 0;
      return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), inside, facing };
    };
    // zone: هل التسمية داخل مستطيل لوحة واجهة هذه اللحظة؟ تُصدَّر كي تفرّق البوّابة
    // بين تسمية اختفت لأنها خرجت من الإطار أو ولّت عن الكاميرا، وتسمية رفرفت
    // بينما كل شيء عنها ثابت. الثانية عيب، والأولى دوران.
    const labelBoxes = () => labelSprites.map(({ name, sprite }) => ({ name, ...labelBox(sprite), pill: sprite.userData.pill, visible: sprite.visible, zone: hideState.get(name) === true }));
    (window as unknown as { __plateLabels?: () => unknown }).__plateLabels = labelBoxes;
    // مراسي الصفيحة بالبكسل: تقرأها البوّابة لتلمس موضع الصفيحة الحقيقي بدل
    // تخمينه. ولا يُصدَّر نصف القطر: ثابتٌ مصدَّرٌ لبوّابة يُغري بفحص الثابت بدل
    // السلوك — وقد حدث: بوّابة قرأت 26 ومرّت، و`pick` لم يكن يطبّقه أصلًا.
    (window as unknown as { __plateAnchors?: () => unknown }).__plateAnchors = () => plates.map(screenOf);
    (window as unknown as { __plateMarker?: () => unknown }).__plateMarker = () => ({ ...labelBox(marker), visible: marker.visible });
    // خطّاف الوضعية: بوابة التباين تقيس حافة التسمية، والكرة تدور، فكل إطار وضعية
    // من دورة. هذا يثبّت الوضعية على زاوية مطلوبة ويُعيد الزاوية التي تحقّقت فعلًا،
    // فتُتحقّق البوّابة من مُدخلها (الوضعية) لا من مخرجها (البكسل).
    const poseOf = () => {
      const v = camera.position.clone().sub(controls.target);
      return (Math.atan2(v.x, v.z) * 180) / Math.PI;
    };
    (window as unknown as { __plateSetPose?: (deg: number) => unknown; __platePose?: () => number }).__plateSetPose = (deg: number) => {
      controls.autoRotate = false;
      controls.enableDamping = false;
      const v = camera.position.clone().sub(controls.target);
      const sph = new THREE.Spherical().setFromVector3(v);
      sph.theta = (deg * Math.PI) / 180;
      camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
      camera.lookAt(controls.target);
      controls.update();
      placeLabels();
      return poseOf();
    };
    (window as unknown as { __plateSetPose?: (deg: number) => unknown; __platePose?: () => number }).__platePose = poseOf;

    // حجم التسمية بالبكسل لا بالعالم: sprite بحجم 6.4×1.6 وحدة عالمية يصير
    // 76–133 بكسل على قماش عرضه 334، فلا تدخل الواحدة منه داخل الحدود إلا
    // لمّا تكون في وسط الكرة تمامًا. قياس بعد حجب الوجه البعيد: صفر إلى ستّ
    // تسميات مرسومة — كرة عارية. فيُصغَّر الحجم على القماش الضيّق وحده
    // (العامل 1 فوق 560 بكسل، فلا يتغيّر شيء على الشاشات الواسعة).
    const applyLabelScale = () => {
      const W = renderer.domElement.clientWidth || 1;
      const k = Math.max(0.55, Math.min(1, W / 560));
      for (const { sprite } of labelSprites) sprite.scale.set(6.4 * k, 1.6 * k, 1);
    };
    applyLabelScale();

    // الحجب بالترتيب: المواجهة، ثم الحدّ، ثم التراكب. تسميتان عربيتان
    // متراكبتان غير مقروءتين، ولا يرى ذلك فحصُ الحدود ولا فحصُ التباين.
    // تُقبل التسمية الأكبر مساحةً أولًا (اسم الصفيحة الكبيرة أهمّ من نقطة
    // صغيرة فوقها)، وتُرفض التالية إن تقاطعت مع مقبولة.
    // منطقة الاستبعاد: قرص الكرة المرئي + كل لوحة واجهة عائمة فوق القماش
    // ([data-overlay-zone]). الحبّة تُخفى قبل أن يدخل أي جزء من حدّها المنطقة،
    // وتبقى مخبوءة حتى تخرج منها بهامش HIDE_MARGIN بكسل. بلا الهامش ترفرف عند
    // الحدّ مع كل درجة دوران، وتسمية ترمش أسوأ من تسمية مقطوعة.
    const HIDE_MARGIN = 12;
    const hideState = new Map<string, boolean>();
    let zoneCache: { x: number; y: number; w: number; h: number }[] = [];
    let zoneAt = -1e9;
    const zonesNow = (t: number) => {
      if (t - zoneAt < 500) return zoneCache;
      zoneAt = t;
      const cv = renderer.domElement.getBoundingClientRect();
      const out: { x: number; y: number; w: number; h: number }[] = [];
      document.querySelectorAll("[data-overlay-zone]").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.width < 2 || r.height < 2) return;
        out.push({ x: r.left - cv.left, y: r.top - cv.top, w: r.width, h: r.height });
      });
      zoneCache = out;
      return out;
    };
    const placeLabels = () => {
      // الهاتف: لا تسميات عائمة. القرص 302 بكسل في قماش 334، والتسمية 45–80
      // بكسل، فلا تدخل واحدة داخل الحدود إلا قرب المركز — والقياس أعطى صفرًا
      // إلى ستّ. والاسم يأتي من اللوحة عند اللمس، ومن مصدر واحد (بيانات الصفيحة).
      if ((renderer.domElement.clientWidth || 0) < 560) {
        for (const { sprite } of labelSprites) sprite.visible = false;
        return;
      }
      const boxes = labelSprites.map(({ name, sprite }) => ({ name, sprite, b: labelBox(sprite) }));
      const zones = zonesNow(performance.now());
      // نمط الحبّة المرسوم فعلًا، ليقرأه الفحص ويسمّي ما قاسه بدل أن يفترضه.
      (window as unknown as { __platePillStyle?: string }).__platePillStyle = PILL_CASING ? "casing" : "plain";
      const noHide = (window as unknown as { __plateNoHide?: boolean }).__plateNoHide === true;
      // داخل منطقة الاستبعاد؟ تُقاس الزوايا الأربع، ويُضاف الهامش للحبّة المخبوءة
      // وحدها: تُخفى عند التلامس وتعود بعد أن تخرج بهامش كامل.
      // الحدّ ليس قاطعًا: الـsprite مستوٍ، فجزؤه الذي يتجاوز محيط الكرة يُرسم على
      // الفضاء ولا يُقطع. القاطع الوحيد المقيس هو لوحة واجهة فوق القماش، فمنطقة
      // الاستبعاد هي مستطيلات اللوحات وحدها. (قيس ذلك: كل تسمية تجاوزت القرص كانت
      // مرسومة كاملة، وإخفاؤها أعطى صفر تسميات عند 90°.)
      const enters = (b: { x: number; y: number; w: number; h: number }, shrink: number) => {
        const hw = Math.max(1, b.w / 2 - shrink), hh = Math.max(1, b.h / 2 - shrink);
        for (const z of zones) {
          if (Math.min(z.x + z.w, b.x + hw) - Math.max(z.x, b.x - hw) > 0 &&
              Math.min(z.y + z.h, b.y + hh) - Math.max(z.y, b.y - hh) > 0) return true;
        }
        return false;
      };
      const blocked = (name: string, b: { x: number; y: number; w: number; h: number }) => {
        const was = hideState.get(name) === true;
        const hit = !noHide && enters(b, was ? HIDE_MARGIN : 0);
        hideState.set(name, hit);
        return hit;
      };
      // الأسبقية لِما كان ظاهرًا في الإطار السابق قبل المساحة: الترتيب بالمساحة
      // وحدها كان يقلب الفائز بين تسميتين متقاربتين مع كل درجة دوران، فترمش
      // التسمية عند حدّ التلامس. الظهور السابق مفتاح ثانٍ لا يُنقض إلّا إذا خرج
      // صاحبه من الترشيح (وجه بعيد أو خارج الحدود أو داخل لوحة).
      const cand = boxes.filter(({ name, b }) => b.inside && b.facing && !blocked(name, b))
        .sort((x, y) => (Number(y.sprite.visible) - Number(x.sprite.visible)) || (y.b.w * y.b.h - x.b.w * x.b.h));
      const kept: { x: number; y: number; w: number; h: number }[] = [];
      for (const c of boxes) c.sprite.visible = false;
      for (const c of cand) {
        const hit = kept.some((k) =>
          Math.min(k.x + k.w / 2, c.b.x + c.b.w / 2) - Math.max(k.x - k.w / 2, c.b.x - c.b.w / 2) > 2 &&
          Math.min(k.y + k.h / 2, c.b.y + c.b.h / 2) - Math.max(k.y - k.h / 2, c.b.y - c.b.h / 2) > 2);
        if (hit) continue;
        kept.push({ x: c.b.x, y: c.b.y, w: c.b.w, h: c.b.h });
        c.sprite.visible = true;
      }
    };

    let raf = 0;
    let dampMs = performance.now();
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const nowMs = performance.now();
      const dtSec = (nowMs - dampMs) / 1000;
      dampMs = nowMs;
      controls.dampingFactor = frameDamping(PLATES_DAMPING, dtSec);
      controls.update();
      placeLabels();
      // حلقة الصفيحة المختارة: تسمية مقطوعة عيبٌ في الرسم، وقوسٌ مقطوع عند حدّ
      // القماش عيبٌ من النوع نفسه. تُرسم الحلقة كاملة أو لا تُرسم، ويبقى الاسم
      // في اللوحة هو ما يقول أي صفيحة اختيرت.
      if (selectedRef.current) {
        const b = labelBox(marker);
        marker.visible = b.inside && b.facing;
      } else marker.visible = false;
      renderer.render(scene, camera);
    };
    animate();

    // لقطة الطباعة: القماش لا يُطبع. نرسم إطارًا ونقرأه في اللحظة نفسها —
    // toDataURL بعد render مباشرةً يعمل بلا preserveDrawingBuffer، فلا ندفع
    // ذاكرةً في كل تحميل مقابل فائدةٍ لا تظهر إلا عند الطباعة.
    const captureForPrint = () => {
      try {
        renderer.render(scene, camera);
        const url = renderer.domElement.toDataURL("image/png");
        const img = document.getElementById("plates-print-canvas") as HTMLImageElement | null;
        if (img) img.src = url;
      } catch { /* تبقى الورقة بلا صورة، والوسم يشرح ما عليها */ }
    };
    window.addEventListener("beforeprint", captureForPrint);

    const onResize = () => {
      applyLabelScale();
      fitGlobe();
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    return () => {
      labelsAlive = false;
      window.removeEventListener("beforeprint", captureForPrint);
      cancelAnimationFrame(raf);
      delete (window as unknown as { __plateLabels?: () => unknown }).__plateLabels;
      delete (window as unknown as { __plateSetPose?: (deg: number) => unknown }).__plateSetPose;
      delete (window as unknown as { __platePose?: () => number }).__platePose;
      delete (window as unknown as { __plateMarker?: () => unknown }).__plateMarker;
      ro.disconnect();
      renderer.domElement.removeEventListener("click", onClick);
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points || o instanceof THREE.Line || o instanceof THREE.Sprite) {
          (o.geometry as THREE.BufferGeometry)?.dispose?.();
          const m = o.material as THREE.Material | THREE.Material[];
          (Array.isArray(m) ? m : [m]).forEach((mm) => mm.dispose());
        }
      });
      tex.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // الزرّ يوقف الدوران لا يبطّئه. `autoRotate = false` يوقف الدوران الذاتي،
  // لكن الدلتا المتراكمة في التخميد تُكمل حركة بعد الزرّ: قِيس 0.5 بكسل بين
  // قراءتين متتاليتين بعد الضغط، مقابل 0.0 بعد وضعية مثبَّتة. فيُفرَّغ الأثر
  // بإطار واحد بلا تخميد، ثم يُعاد — وإلا فزرّ اسمه «دوران» لا يوقف شيئًا.
  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    c.autoRotate = spin;
    if (!spin) {
      c.enableDamping = false;
      c.update();
      c.enableDamping = true;
    }
  }, [spin]);
  useEffect(() => { if (labelsGroupRef.current) labelsGroupRef.current.visible = labels; }, [labels]);

  return (
    <div className="anim-page flex h-full flex-col">
      <PageHeader icon={Globe2} title="الصفائح التكتونية والانجراف القاري" sub={<>كرة أرضية تفاعلية — اختر صفيحة من الكرة أو من القائمة لاستكشافها، والأسهم البرتقالية تُظهر اتجاه الحركة. السرعات المطلقة من نموذج <bdi className="whitespace-nowrap">NNR-MORVEL56 (2011)</bdi></>} accent="#38bdf8" />
      {/* على الهاتف تُحجز لوحة التحكّم أسفل القماش لا فوقه: كانت بعرض 270px تغطّي
          وسط قماش عرضه 334px، فيقع الإصبع على زرّ بدل الكرة. على الشاشات
          الواسعة يبقى الترتيب كما هو: اللوحة إلى يمين القماش فوقه. */}
      <div className="lab-stage relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[#04060b] md:block">
        {webgl ? (
          <>
          <div ref={mountRef} className="relative min-h-[180px] flex-1 print:hidden md:absolute md:inset-0" role="img" aria-label="كرة أرضية ثلاثية الأبعاد بحدود الصفائح التكتونية" aria-describedby="viz-desc" />
          {/* القماش لا يُطبع. تُلتقط إطارٌ منه عند beforeprint وتُطبع اللقطة
              مكانه، وإلا خرجت الورقة بعنوان وأزرار بلا خريطة. */}
          <img id="plates-print-canvas" alt="لقطة الكرة الأرضية بحدود الصفائح وأسهم حركتها عند الطباعة" className="hidden w-full rounded-xl border border-white/10 print:block" />
          <section className="hidden print:block" aria-label="وسم أنواع الحدود">
            <h3 className="mt-2 font-display text-[15px] font-black text-white">أنواع الحدود الثلاثة</h3>
            <ul className="mt-1 space-y-1">
              {(Object.keys(boundaryTypeAr) as (keyof typeof boundaryTypeAr)[]).map((k) => (
                <li key={k} className="text-[13px] text-slate-300">— {boundaryTypeAr[k]}: {BOUNDARY_NOTE[k]}</li>
              ))}
            </ul>
            <p className="mt-1 text-[12px] muted-ink">السرعات المطلقة من نموذج <bdi className="whitespace-nowrap">NNR-MORVEL56 (2011)</bdi>، والأسهم البرتقالية تُظهر اتجاه حركة كل صفيحة.</p>
          </section>
          <p role="status" aria-live="polite" className="sr-only">{selected ? `${selected.name}: ${selected.kind}، السرعة ${selected.speed}` : "لم تُختر صفيحة بعد. الاختيار من الكرة أو من القائمة."}</p>
          <p id="viz-desc" className="sr-only">كرة أرضية عليها حدود الصفائح وأسهم اتجاه حركتها. النقر على موقع يعرض اسم الصفيحة وسرعتها ونوع الحدود.</p>
        </>
        ) : (
          <NoWebGL
            title="خريطة الصفائح التكتونية"
            items={plates.slice(0, 6).map((p) => `${p.name} (${p.kind}) — ${p.speed}: ${p.note}`)}
          />
        )}

        <div data-overlay-zone className="print-flow w-full shrink-0 space-y-1 border-t border-white/[0.06] p-1 md:space-y-3 md:absolute md:right-3 md:top-3 md:max-h-[calc(100%-24px)] md:w-[270px] md:max-w-[calc(100%-24px)] max-h-[calc(100%-190px)] overflow-y-auto md:max-h-[calc(100%-24px)] md:border-0 md:p-0">
          <div className="flex gap-2">
            <button className={`btn flex-1 !py-1.5 text-[13px] ${spin ? "btn-primary" : "btn-ghost"}`} onClick={() => setSpin(!spin)}>
              <RotateCw className="size-4" /> دوران
            </button>
            <button className={`btn flex-1 !py-1.5 text-[13px] ${labels ? "btn-primary" : "btn-ghost"}`} onClick={() => setLabels(!labels)}>
              <Tags className="size-4" /> الأسماء
            </button>
          </div>
          {/* اختيار الصفيحة بلا فأرة: قائمة منسدلة أصلية، يقرأها قارئ الشاشة
              ويتناولها المفتاح بلا تدريب، وتأخذ سطرًا واحدًا فلا تقصّ شيئًا في
              عمود ضيّق. وهي تنادي choose نفسه الذي يناديه النقر على الكرة،
              فالحالة واحدة: اللوحة والوسم والرابط. والنصّ من plates نفسها التي
              يقرأ منها المشهد واللوحة، فلا نسخة ثانية تفترق. */}
          <label className="flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.02] px-2 py-1.5">
            <span className="shrink-0 text-[11.5px] font-black text-slate-300">الصفيحة</span>
            {/* 24 بكسل ارتفاعاً كانت: صندوق المتصفّح الافتراضي. أرضية اللمس 44. */}
            <select
              data-plate-select
              aria-label="اختر صفيحة"
              value={selected?.id ?? ""}
              onChange={(e) => {
                const p = plates.find((x) => x.id === e.target.value) ?? null;
                chooseRef.current?.(p);
              }}
              className="min-h-11 min-w-0 flex-1 cursor-pointer rounded-lg border border-white/10 bg-[#0b0e15] px-1.5 py-1 text-[12px] font-bold text-slate-200"
            >
              <option value="">— بلا اختيار —</option>
              {plates.map((p) => (
                <option key={p.id} value={p.id} data-plate-id={p.id}>{p.name}</option>
              ))}
            </select>
          </label>
          {/* الهاتف: أسماء الحدود رقاقاتٍ بلا شرح، والشرح خلف تفصيل يُفتح عند
              الطلب. الوسم مرجع يُقرأ مرة، والكرة هي ما جاء الشخص ليلمسه —
              فالشاشة الصغيرة تعطيها مساحتها. */}
          {/* على الهاتف تُعرض البطاقة المختارة مكان رقاقات الوسم لا فوقها:
              الوسم مرجع يُقرأ مرة، والبطاقة هي ما طلبه المستخدم بلمسته،
              فإحلالها يحفظ ارتفاع القماش بدل أن يدفعه للانكماش تحت الإصبع. */}
          <div className={`space-y-1.5 md:hidden ${selected ? "hidden" : ""}`}>
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(boundaryTypeAr) as (keyof typeof boundaryTypeAr)[]).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[12px] font-black text-slate-200">
                  <span className="h-1.5 w-4 rounded-full" style={{ background: boundaryColors[k] }} />
                  {boundaryTypeAr[k]}
                </span>
              ))}
            </div>
            <button
              type="button"
              aria-label="أنواع الحدود"
              aria-expanded={legendOpen}
              aria-controls="plates-legend-detail"
              onClick={() => setLegendOpen(!legendOpen)}
              className="btn btn-ghost !size-11 !min-h-11 !min-w-11 shrink-0 !p-0"
            >
              <Info className="size-4" />
            </button>
          </div>
          {legendOpen && (
            <div id="plates-legend-detail" className="space-y-1 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-1.5 md:hidden">
              {(Object.keys(boundaryTypeAr) as (keyof typeof boundaryTypeAr)[]).map((k) => (
                <div key={k} className="text-[13px] muted-ink">{boundaryTypeAr[k]}: {BOUNDARY_NOTE[k]}</div>
              ))}
            </div>
          )}
          <div className="hidden md:block">
          <Panel title="أنواع الحدود" icon={Navigation2}>
            <div className="space-y-2">
              {(Object.keys(boundaryTypeAr) as (keyof typeof boundaryTypeAr)[]).map((k) => (
                <div key={k} className="flex items-center gap-2.5">
                  <span className="h-1.5 w-7 rounded-full" style={{ background: boundaryColors[k], boxShadow: `0 0 10px ${boundaryColors[k]}` }} />
                  <div>
                    <div className="text-[12px] font-black text-slate-200">{boundaryTypeAr[k]}</div>
                    <div className="text-[13px] muted-ink">{BOUNDARY_NOTE[k]}</div>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          </div>
          {selected && (
            <div className="anim-fade-up" role="status" aria-live="polite">
              <Panel className="border-sky-400/20">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <h3 data-selected-plate className="font-display text-[15px] font-black text-white">{selected.name}</h3>
                  <Badge color="#38bdf8">{selected.kind}</Badge>
                </div>
                <div className="mb-2 flex items-center gap-2 text-[12px] font-bold text-amber-300">
                  <Gauge className="size-3.5" /> سرعة الانجراف: {selected.speed}
                </div>
                <p className="text-[15px] leading-relaxed text-slate-300">{selected.note}</p>
              </Panel>
            </div>
          )}
        </div>

        <div className="stage-hint absolute bottom-3 right-3 left-3 hidden sm:left-auto md:block">
          <div className="scene-tag !px-3.5 !py-2 text-[12px]">
            <Navigation2 className="size-4 text-ember" /> الأسهم البرتقالية تُظهر اتجاه حركة كل صفيحة وطولها يعبّر عن السرعة
          </div>
        </div>
      </div>
    </div>
  );
}
