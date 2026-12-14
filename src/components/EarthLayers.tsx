import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Layers, RotateCw, MousePointerClick, Thermometer, Gauge, Ruler, FlaskConical } from "lucide-react";
import { earthLayers, type EarthLayer, coreBoundaries, drawnDepthRange } from "../data/content";
import { simState } from "../store";
import { hasWebGL } from "../utils/webgl";
import { frameDamping } from "../lib/time-damping";
import { readParam, writeParam, loadTab, saveTab } from "../utils/viewState";
import { PageHeader, SliderRow, Panel, InfoRow, Badge, NoWebGL } from "./ui";
import InteriorLab, { type Interior } from "./InteriorLab";
import CrossSection from "./CrossSection";
import earthTex from "../assets/earth.jpg";

// التخميد: مرجعية على 60 إطار/ث تُشتقّ لكل إطار من الزمن المنقضي (src/lib/time-damping.ts).
const EARTHLAYERS_DAMPING = 0.06;


export default function EarthLayers() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webgl, setWebgl] = useState(() => hasWebGL());
  const groupsRef = useRef<THREE.Group[]>([]);
  const pickablesRef = useRef<THREE.Mesh[]>([]);
  const matByLayer = useRef<Map<string, THREE.Material[]>>(new Map());
  // وجه القطع: الوجه الداخلي (BackSide) لكل غلاف. القشرة تُبرز هنا لا على سطحها
  // المصوّر — تلوين سطحها يمحو نسيج الأرض، وهو الشيء الوحيد الذي يجعلها تشبهها.
  const innerByLayer = useRef<Map<string, THREE.Material[]>>(new Map());
  // موضع منزلق التفكيك إعداد مختبر: sessionStorage لا الرابط
  const [explode, setExplode] = useState(() => loadTab("layers-explode", (s) => (typeof s === "number" && s >= 0 && s <= 1 ? s : null)) ?? 0);
  useEffect(() => { saveTab("layers-explode", explode); }, [explode]);
  const explodeTarget = useRef(0);
  const [selected, setSelected] = useState<EarthLayer | null>(null);
  const selectedRef = useRef<string | null>(null);
  const [spin, setSpin] = useState(true);
  // عند العرض الضيّق كانت بطاقة الطبقة تغطّي القماش كلّه، فلا يُرى النموذج
  // ولا يُرى توهّج الطبقة المختارة. فصارت مختصرة تحت القماش، وتفاصيلها تُفتح
  // داخل البطاقة نفسها لا في نافذة (نافذة عند 360 هي التغطية باسم آخر).
  const [details, setDetails] = useState(false);
  // رابط آخر إلى طبقة أخرى والصفحة مركّبة: الاختيار يتبع الرابط
  useEffect(() => {
    const onHash = () => {
      const l = earthLayers.find((x) => x.id === readParam("layer"));
      if (l && selectedRef.current !== l.id) selectRef.current?.(l);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);
  const selectRef = useRef<((l: EarthLayer | null) => void) | null>(null);
  // الباطن الذي يبنيه الطالب في المختبر هو نفسه الذي تُرسم به الكرة — نموذج واحد لا نموذجان
  // حدّا اللب والنوع المصلّب: إعداد المختبر، يُستعاد من sessionStorage (النطاقات هي نطاقات المنزلقين)
  const [interior, setInterior] = useState<Interior>(() => loadTab("layers-interior", (s) => {
    const d = s as Partial<Interior> | null;
    if (!d || !Number.isFinite(d.cmbDepth) || !Number.isFinite(d.icbDepth) || typeof d.solid !== "boolean") return null;
    if ((d.cmbDepth as number) < 2700 || (d.cmbDepth as number) > 3200 || (d.icbDepth as number) < 4900 || (d.icbDepth as number) > 5400) return null;
    return { cmbDepth: d.cmbDepth as number, icbDepth: d.icbDepth as number, solid: d.solid };
  }) ?? { ...coreBoundaries, solid: false });
  useEffect(() => { saveTab("layers-interior", interior); }, [interior]);
  const controlsRef = useRef<OrbitControls | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  // الضغط على «شغّل» يجب أن يُظهر النتيجة: الحلقة على الكرة، والكرة قد تكون
  // تحت حدّ الشاشة. مختبر يُشغَّل ولا يتغيّر شيء في العين معطوب في حجّته.
  const showStage = useCallback(() => {
    requestAnimationFrame(() => stageRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }, []);


  const select = useCallback((layer: EarthLayer | null) => {
    setSelected(layer);
    selectedRef.current = layer ? layer.id : null;
    writeParam("layer", layer ? layer.id : null); // replaceState: انظر viewState.ts
    simState.earthLayer = layer ? layer.name : null;
    // تحديث التوهج
    matByLayer.current.forEach((mats, id) => {
      const on = layer && id === layer.id;
      // القشرة: سطحها المصوّر يبقى بنسيجه، وتوهّجها على وجه القطع وحده
      const onSurface = on && id !== "crust";
      mats.forEach((m) => {
        if ("emissiveIntensity" in m) {
          (m as THREE.MeshStandardMaterial).emissiveIntensity = onSurface ? 0.85 : (id === "inner-core" ? 0.7 : id === "outer-core" ? 0.45 : 0.05);
        }
      });
    });
    innerByLayer.current.forEach((mats, id) => {
      const on = layer && id === layer.id;
      mats.forEach((m) => {
        if ("emissiveIntensity" in m) {
          (m as THREE.MeshStandardMaterial).emissiveIntensity = on ? 0.85 : (id === "inner-core" ? 0.18 : 0.04);
        }
      });
    });
  }, []);

  // الاختيار من الرابط يمرّ بالدالة نفسها التي يمرّ بها النقر، لا بنسخة ثانية
  useEffect(() => { selectRef.current = select; }, [select]);

  useEffect(() => {
    if (!webgl) return;
    const mount = mountRef.current!;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05060a);

    const camera = new THREE.PerspectiveCamera(42, mount.clientWidth / mount.clientHeight, 0.1, 600);
    camera.position.set(17, 9, 20);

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

    // تركيب الصورة: النموذج نصف كرة، فمركز الكرة ليس مركز ما يُرى — والكاميرا
    // تصوّب مركز الكرة، فيقع النصف المرئي يمين الإطار ويبقى نصف القماش فارغًا
    // على الهاتف. قِيس في 14 ديسمبر: مركز الكتلة المرسومة يبعد عن مركز القماش
    // 69 بكسل عند 360 و77 بكسل عند 1440. الإزاحة تُطبَّق على الإطار لا على
    // الكاميرا، فتبقى الدورة حول مركز الكرة ولا تنجرف الصورة أثناء الدوران.
    const FRAME_SHIFT_PX = 79;
    const applyFrame = () => {
      camera.setViewOffset(
        mount.clientWidth, mount.clientHeight,
        FRAME_SHIFT_PX, 0,
        mount.clientWidth, mount.clientHeight,
      );
    };
    applyFrame();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    // 0.06 مرجعية على 60 إطار/ث، لا معامل لكل إطار (src/lib/time-damping.ts).
    controls.dampingFactor = EARTHLAYERS_DAMPING;
    controls.minDistance = 12;
    controls.maxDistance = 90;
    // الإمالة: كانت بلا حدّ (0–180) فتنقلب الكرة رأسًا على عقب. والوحدة واحدة
    // في المشاهد الثلاثة: درجات من القطب، والحدّ يُقاس بالتشبّع في check:touch.
    controls.minPolarAngle = (5 * Math.PI) / 180;
    controls.maxPolarAngle = Math.PI * 0.52;
    // مسبار قراءة فقط لزاوية الإمالة، كما في الصفائح (window.__plateAnchors):
    // البوّابة تقرأ الحالة التي أنتجتها الإيماءة لا ثابتًا في الشيفرة، والوحدة
    // درجات من القطب — وهي الوحدة نفسها في المشاهد الثلاثة.
    (window as unknown as { __sceneTilt?: () => number }).__sceneTilt = () => Math.round((controls.getPolarAngle() * 180) / Math.PI * 10) / 10;
    (window as unknown as { __sceneAz?: () => number }).__sceneAz = () => Math.round((controls.getAzimuthalAngle() * 180) / Math.PI * 10) / 10;
    controls.autoRotate = spin;
    controls.autoRotateSpeed = 0.7;
    controlsRef.current = controls;

    // إضاءة
    scene.add(new THREE.AmbientLight(0x9fb0cf, 1.15));
    // الشمس خلف الكاميرا: النصف الذي نراه هو نصف النهار، والحدّ الفاصل عند
    // الحافة أو بعدها. هذا اختيار لجهة الكوكب التي ننظر إليها، لا خدعة إضاءة.
    const key = new THREE.DirectionalLight(0xfff2dd, 2.6);
    key.position.set(38, 20, 46);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x3b6ea5, 1.1);
    rim.position.set(-16, 4, -14);
    scene.add(rim);
    // ضوء تعبئة من اتجاه الكاميرا: نصف الكرة الظاهر يجب أن يُقرأ أرضًا،
    // لا كرة داكنة بجانب مخطط مضيء
    const fill = new THREE.DirectionalLight(0xffffff, 0.55);
    fill.position.set(17, 9, 20);
    scene.add(fill);

    // نجوم
    {
      const n = 900;
      const pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3().randomDirection().multiplyScalar(190 + Math.random() * 120);
        pos.set([v.x, v.y, v.z], i * 3);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      const m = new THREE.PointsMaterial({ color: 0x9fb4d8, size: 0.55, sizeAttenuation: true, transparent: true, opacity: 0.8 });
      scene.add(new THREE.Points(g, m));
    }

    // نسيج القشرة
    const tex = new THREE.TextureLoader().load(earthTex);
    tex.colorSpace = THREE.SRGBColorSpace;

    // الوتد المقطوع يواجه الكاميرا، لا ظهره لها: الكاميرا على (17, 9, 20)،
    // ومركز الفراغ عند φ يُرى من اتجاه π − φ. نجعل π − φ = زاوية الكاميرا.
    const PLEN = Math.PI; // نصف كرة: سطح الأرض من جهة، ووجه قطع مسطّح من جهة
    const PHI = -Math.atan2(17, 20) - PLEN / 2 + (1.35 + Math.PI); // وجه القطع عن الكاميرا 45°: يُرى قرصًا والسطح معه

    groupsRef.current = [];
    pickablesRef.current = [];
    matByLayer.current.clear();

    // نصف قطر الكرة البصري 10 وحدات = 6371 كم؛ كل شريط يُرسم من حدوده
    // الحقيقية في العمق، لا من أرقام مكتوبة في مكان آخر
    const k = 10 / 6371;
    const rCmbU = (6371 - interior.cmbDepth) * k;
    const rIcbU = (6371 - interior.icbDepth) * k;
    const override: Record<string, { rOuter?: number; rInner?: number }> = {
      "lower-mantle": { rInner: rCmbU },
      "outer-core": { rOuter: rCmbU, rInner: rIcbU },
      "inner-core": { rOuter: rIcbU },
    };
    const builtRadii: { id: string; rOuter: number; rInner: number }[] = [];
    earthLayers.forEach((layer, i) => {
      const group = new THREE.Group();
      const rO = override[layer.id]?.rOuter ?? layer.rOuter;
      const rI = override[layer.id]?.rInner ?? layer.rInner;
      const isCore = layer.id === "inner-core" || layer.id === "outer-core";

      // الغلاف الخارجي
      const outerGeo = new THREE.SphereGeometry(rO, 96, 64, PHI, PLEN);
      const outerMat = new THREE.MeshStandardMaterial({
        color: layer.id === "crust" ? 0xffffff : layer.color,
        map: layer.id === "crust" ? tex : null,
        roughness: 0.72, metalness: 0.05, side: THREE.FrontSide,
        // الكرة لا تُضيء نفسها: الإضاءة الذاتية تُفقدها التظليل الذي يقول إنها
        // كرويّة. النهار يأتي من موضع الشمس لا من emissive.
        emissive: new THREE.Color(layer.color),
        emissiveIntensity: isCore ? (layer.id === "inner-core" ? 0.7 : 0.45) : 0.05,
      });
      const outer = new THREE.Mesh(outerGeo, outerMat);
      outer.userData.layerId = layer.id;
      outer.userData.maskId = layer.id === "crust" ? "surface" : layer.id;
      group.add(outer);
      pickablesRef.current.push(outer);

      // الوجه الداخلي للغلاف (لإيهام السماكة)
      const innerGeo = new THREE.SphereGeometry(rO, 64, 42, PHI, PLEN);
      const innerMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(layer.innerColor).multiplyScalar(0.55), roughness: 1, side: THREE.BackSide,
        emissive: new THREE.Color(layer.innerColor),
        emissiveIntensity: isCore ? 0.18 : 0.04,
      });
      group.add(new THREE.Mesh(innerGeo, innerMat));

      // لا أقراص مقطوعة في المشهد: المقطع رسم مسطّح في SVG. الكرة تُرى
      // قصعة مفتوحة (أغلفة فقط) بلا مخطط مكرّر بلغتين.
      matByLayer.current.set(layer.id, [...(matByLayer.current.get(layer.id) || []), outerMat]);
      // وجه القطع لكل غلاف: الوجه الداخلي (BackSide) هو ما يُرى في فتحة النصف
      innerByLayer.current.set(layer.id, [...(innerByLayer.current.get(layer.id) || []), innerMat]);

      builtRadii.push({ id: layer.id, rOuter: rO, rInner: rI });
      group.userData.index = i;
      groupsRef.current.push(group);
      scene.add(group);
    });

    // الأقطار التي بُنيت بها الهندسة فعلاً — تُقرأ من الصفحة للتحقق من أن الكرة تتبع المختبر
    mount.dataset.radii = JSON.stringify(builtRadii);

    // توهج شمسي خلفي خفيف
    const glowGeo = new THREE.SphereGeometry(0.1, 8, 8);
    glowGeo.dispose();

    // النقر
    const ray = new THREE.Raycaster();
    const ptr = new THREE.Vector2();
    const onClick = (e: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ptr, camera);
      const hits = ray.intersectObjects(pickablesRef.current, false);
      if (hits.length > 0) {
        const id = hits[0].object.userData.layerId as string;
        const layer = earthLayers.find((l) => l.id === id) || null;
        select(selectedRef.current === id ? null : layer);
      }
    };
    renderer.domElement.addEventListener("click", onClick);
    // رابط ?layer= أو العودة: تُتحقَّق القيمة من قائمة الطبقات؛ غريبة = بلا اختيار
    const fromLink = earthLayers.find((l) => l.id === readParam("layer"));
    if (fromLink) select(fromLink);

    // المؤشّر وحده يدلّ على أن الطبقة قابلة للنقر؛ القراءة نفسها في المقطع
    const onMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      ptr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ptr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(ptr, camera);
      renderer.domElement.style.cursor = ray.intersectObjects(pickablesRef.current, false).length > 0 ? "pointer" : "grab";
    };
    renderer.domElement.addEventListener("pointermove", onMove);

    // حلقة الرسم
    let raf = 0;
    let prevMs = performance.now();
    const startMs = prevMs;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const nowMs = performance.now();
      // عدّاد إطارات المشهد نفسه: مصدر الزمن هو حلقة الصفحة لا عدٌّ من
      // خارجها. عدُّ rAF من خارج الصفحة أعطى 0–4 إطار/ث في متصفّح رأس،
      // وقرأ «تخميدًا لم يستقرّ» في صفحة تستقرّ — والرقم كان عن المتصفّح.
      const sc = (window as unknown as { __sceneFrames?: { n: number; t: number } }).__sceneFrames;
      if (sc) { sc.n++; sc.t = nowMs; } else { (window as unknown as { __sceneFrames?: { n: number; t: number } }).__sceneFrames = { n: 1, t: nowMs }; }
      const rawDt = (nowMs - prevMs) / 1000;
      prevMs = nowMs;
      // التخميد بالزمن المنقضي لا بالإطار (src/lib/time-damping.ts).
      controls.dampingFactor = frameDamping(EARTHLAYERS_DAMPING, rawDt);
      const t = (nowMs - startMs) / 1000;
      // تفكيك مرن
      const cur = groupsRef.current[0]?.userData.ex ?? 0;
      const next = cur + (explodeTarget.current - cur) * 0.08;
      groupsRef.current.forEach((g, i) => {
        g.userData.ex = next;
        g.position.x = i === 0 ? 0 : next * i * 2.6;
        g.position.y = Math.sin(t * 0.8 + i) * 0.05;
      });
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    // مسبار القياس: يقرأ الإطار المرسوم نفسه ويعيد شبكتَي ألوان:
    // (1) بلا tone mapping — تُطابق خلاياها مع ألوان اللوحة مطابقة تامة، فتكون
    //     خريطة لما هو أيّ شريط؛ (2) بالإضاءة الحقيقية — تُقاس منها الإضاءة.
    // القياس على المناطق لا على نقاط: نقطة واحدة تقع على خط فاصل أو خلف السطح.
    if (typeof location !== "undefined" && location.search.includes("probe=1")) {
      (window as unknown as Record<string, unknown>).__geolabProbe = () => {
        const gl = renderer.getContext();
        const w = gl.drawingBufferWidth;
        const h = gl.drawingBufferHeight;
        const GX = 120, GY = 68;
        const readGrid = () => {
          const buf = new Uint8Array(w * h * 4);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
          const grid: number[][] = [];
          for (let gy = 0; gy < GY; gy++) {
            for (let gx = 0; gx < GX; gx++) {
              const x0 = Math.floor((gx * w) / GX);
              const x1 = Math.max(x0 + 1, Math.floor(((gx + 1) * w) / GX));
              const y0 = Math.floor((gy * h) / GY);
              const y1 = Math.max(y0 + 1, Math.floor(((gy + 1) * h) / GY));
              let r = 0, g = 0, b = 0, n = 0;
              for (let y = y0; y < y1; y++) {
                for (let x = x0; x < x1; x++) {
                  const i = (y * w + x) * 4;
                  r += buf[i]; g += buf[i + 1]; b += buf[i + 2]; n++;
                }
              }
              grid.push([Math.round(r / n), Math.round(g / n), Math.round(b / n)]);
            }
          }
          return grid;
        };
        // مرور التصنيف: كل سطح يُرسم بلون تعريف واحد، فتُعرف خلايا كل طبقة
        // وسطح الأرض تعريفًا لا تخمينًا، ثم تُقاس إضاءتها في المرور الحقيقي.
        const MASK: Record<string, [number, number, number]> = {
          surface: [255, 0, 0], crust: [0, 255, 0], "upper-mantle": [0, 0, 255],
          "lower-mantle": [255, 255, 0], "outer-core": [255, 0, 255], "inner-core": [0, 255, 255],
        };
        const swapped: { mesh: THREE.Mesh; mat: THREE.Material | THREE.Material[] }[] = [];
        const plain = new Map<string, THREE.MeshBasicMaterial>();
        for (const [key, rgb] of Object.entries(MASK)) {
          plain.set(key, new THREE.MeshBasicMaterial({ color: new THREE.Color(`rgb(${rgb[0]},${rgb[1]},${rgb[2]})`), side: THREE.DoubleSide }));
        }
        // في مرور التصنيف يُعرض المصنَّف فقط: أسطح الأغلفة الداخلية (BackSide)
        // كانت تُرسم بموادّها الحقيقية فتحجب أقراص المقطع، فتُصنَّف الخلايا خطأً
        const hidden: THREE.Mesh[] = [];
        scene.traverse((o) => {
          if (!(o instanceof THREE.Mesh)) return;
          if (o.userData.maskId && plain.has(o.userData.maskId)) {
            swapped.push({ mesh: o, mat: o.material });
            o.material = plain.get(o.userData.maskId)!;
          } else if (o.visible) {
            o.visible = false;
            hidden.push(o);
          }
        });
        // القياس على الحالة الافتراضية لا على لحظة عشوائية من الدوران:
        // نوقف الدوران ونعيد الكاميرا إلى موضع البداية قبل القراءة
        const prevAuto = controls.autoRotate;
        controls.autoRotate = false;
        const prevDamping = controls.enableDamping;
        controls.enableDamping = false;
        camera.position.set(17, 9, 20);
        controls.target.set(0, 0, 0);
        controls.update();
        const prevTone = renderer.toneMapping;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.render(scene, camera);
        const mask = readGrid();
        for (const sw of swapped) sw.mesh.material = sw.mat;
        for (const m of hidden) m.visible = true;
        renderer.toneMapping = prevTone;
        // لا نعيد الدوران: المسبار يُجمّد المشهد على منظر البداية كي تبقى
        // إحداثيات الأشرطة صالحة للبوّابة (سطح قياس فقط، ?probe=1)
        void prevAuto; void prevDamping;
        renderer.render(scene, camera);
        const grid = readGrid();
        // إحداثيات بكسلات لمراكز الأشرطة: تحتاجها بوّابة المرور لتحريك
        // المؤشّر إلى الطبقة نفسها بدل تخمين موضعها
        const rect = renderer.domElement.getBoundingClientRect();
        const bandPx: Record<string, [number, number]> = {};
        const facePhi = PHI;
        for (const l of earthLayers) {
          const rr = l.id === "inner-core" ? l.rOuter * 0.45 : (l.rOuter + l.rInner) / 2;
          const pt = new THREE.Vector3(-rr * Math.cos(facePhi), 0, rr * Math.sin(facePhi)).project(camera);
          bandPx[l.id] = [Math.round(rect.left + ((pt.x + 1) / 2) * rect.width), Math.round(rect.top + ((1 - pt.y) / 2) * rect.height)];
        }
        return {
          w, h, gx: GX, gy: GY, mask, grid, MASK, bandPx,
          rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
          colors: earthLayers.map((l) => ({ id: l.id, color: l.color, name: l.name, depthKm: l.depthKm })),
        };
      };
    }

    const onResize = () => {
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
      applyFrame();
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("click", onClick);
      renderer.domElement.removeEventListener("pointermove", onMove);
      controls.dispose();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
          o.geometry.dispose();
          const m = o.material as THREE.Material | THREE.Material[];
          (Array.isArray(m) ? m : [m]).forEach((mm) => mm.dispose());
        }
      });
      tex.dispose();
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, [select, interior]);

  useEffect(() => { explodeTarget.current = explode; simState.explode = explode; }, [explode]);
  useEffect(() => { if (controlsRef.current) controlsRef.current.autoRotate = spin; }, [spin]);

  return (
    <div className="anim-page flex h-full flex-col overflow-y-auto">
      <PageHeader icon={Layers} title="محاكاة طبقات الأرض" sub="كرة مقطوعة اسحبها للتدوير، ومقطع مسطّح بمقياسه الحقيقي — اختر طبقة من النموذج أو من غرفة التحكم" />

      {/* الترتيب على الهاتف: المشهد أوّلًا ثم مختبر الداخل. كان المشهد على بعد
          1449 بكسل في صفحة ارتفاعها 2988 عند 360 — أي أن الصفحة التي تُسمّى
          «محاكاة طبقات الأرض» تُفتح على بطاقة تمرين ولا تُظهر المحاكاة إطلاقًا،
          بينما المشاهد الأخرى تضع مشهدها على 125–208 بكسل. الترتيب في CSS لا
          في الشجرة، فقارئ الشاشة والطباعة يقرآن الترتيب نفسه. */}
      <div className="order-3">
        <InteriorLab interior={interior} onInterior={setInterior} onRun={showStage} />
      </div>

      {/* الإطار يقول لك ما اخترت، ولا يُريك الطبقة: الأربع الداخلية غير مرسومة
          في منظر الراحة، فلا هندسة يضيئها التوهّج. لونُ الإطار واسمُ الطبقة
          يُقرآن ولو لم تُرسم الطبقة؛ أما رؤيتها فتأتي من التفكيك أو من المقطع. */}
      <div ref={stageRef} style={selected ? { borderColor: selected.color, boxShadow: `0 0 0 1px ${selected.color} inset` } : undefined} className="lab-stage order-1 relative flex flex-none flex-col overflow-hidden rounded-2xl border border-white/[0.07] bg-[#05060a] md:block md:min-h-[420px] md:flex-1">
        {webgl ? (
          <>
          <div ref={mountRef} className="relative h-[52vh] min-h-[240px] max-h-[440px] shrink-0 md:h-auto md:max-h-none md:min-h-0 md:absolute md:inset-0" role="img" aria-label="نموذج ثلاثي الأبعاد لطبقات الأرض — اسحب للتدوير" aria-describedby="viz-desc" />
          {selected && (
            <p data-stage-layer className="pointer-events-none absolute left-1/2 top-1 z-10 -translate-x-1/2 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-bold text-white" style={{ borderColor: selected.color, background: "rgba(5,6,10,0.78)" }}>
              {selected.name}
            </p>
          )}
          <p role="status" aria-live="polite" className="sr-only">{selected ? `${selected.name}: ${selected.depthLabel ?? "العمق"} ${selected.depthKm}، الحرارة ${selected.temp}، الحالة ${selected.state}` : "لم تُختر طبقة بعد. الاختيار من النموذج أو من غرفة التحكم."}</p>
          <p id="viz-desc" className="sr-only">كرة أرضية نصفها مقطوع: القشرة، الوشاح العلوي والسفلي، النواة الخارجية والداخلية. مقياس التفكيك يفصل الأغلفة، والنقر على طبقة يعرض عمقها وحرارتها وحالتها. النسب الحقيقية تُقرأ في المقطع المسطّح المجاور للكرة.</p>
        </>
        ) : (
          <NoWebGL
            title="نموذج طبقات الأرض"
            items={earthLayers.map((l) => `${l.name}: ${l.depthKm} — ${l.state} — حرارة ${l.temp}`)}
          />
        )}

        {/* لوحة التحكم */}
        <div className="print-flow order-3 w-full shrink-0 overflow-y-auto border-t border-white/[0.06] p-1 max-h-none md:absolute md:right-3 md:top-3 md:max-h-[calc(100%-24px)] md:w-[270px] md:max-w-[calc(100%-24px)] md:border-0 md:p-0">
          <Panel title="غرفة التحكم" icon={Gauge} collapsible>
            <div className="space-y-4">
              <SliderRow label="مقياس التفكيك الطبقي" value={explode} display={`${Math.round(explode * 100)}%`}
                min={0} max={1} step={0.01} onChange={setExplode} hint="وسّع الطبقات في الفضاء لرؤية بنيتها الداخلية" />
              <button className={`btn w-full ${spin ? "btn-primary" : "btn-ghost"}`} onClick={() => setSpin(!spin)}>
                <RotateCw className="size-4" /> {spin ? "إيقاف الدوران التلقائي" : "تشغيل الدوران التلقائي"}
              </button>
              <div className="space-y-1.5 border-t border-white/[0.07] pt-3">
                <p className="text-[11px] font-bold text-slate-400">اختر طبقة لعرض بياناتها:</p>
                <div className="flex flex-wrap gap-1.5">
                  {earthLayers.map((l) => (
                    <button key={l.id} onClick={() => select(selected?.id === l.id ? null : l)}
                      className={`flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-bold transition-all cursor-pointer border ${selected?.id === l.id ? "border-magma/60 bg-magma/15 text-orange-200" : "border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/[0.08]"}`}>
                      <span data-legend-layer={l.id} className="size-2.5 rounded-full" style={{ background: l.color, boxShadow: `0 0 8px ${l.color}` }} />
                      <span className="flex flex-col items-start leading-tight">
                        <span>{l.name}</span>
                        <span data-chip-temp={l.id} className="text-[11px] font-bold muted-ink">{l.temp}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* بطاقة معلومات الطبقة */}
        {selected && (
          <div key={selected.id} role="status" aria-live="polite" className="anim-fade-up order-2 mx-1 mt-2 w-auto md:absolute md:left-3 md:top-3 md:m-0 md:w-[290px] md:max-w-[calc(100%-24px)] md:max-h-[calc(100%-24px)] md:overflow-y-auto">
            <Panel className="border-white/[0.12]">
              <div className="mb-2 flex items-center gap-2">
                <span className="size-4 rounded-full shrink-0" style={{ background: selected.color, boxShadow: `0 0 14px ${selected.color}` }} />
                <h3 data-selected-layer className="font-display text-base font-black text-white">{selected.name}</h3>
              </div>
              <div className="mb-2 flex gap-1.5 flex-wrap">
                <Badge color={selected.color}>{selected.state}</Badge>
                <Badge color="#38bdf8">{selected.depthLabel ?? "عمق"}: {selected.depthKm}</Badge>
                {/* البطاقة ورقة حقائق مرجعية: الحرارة والضغط والسماكة والتركيب لا
                    تتحرّك مع المنزلق، فلو تحرّك العمق وحده لتناقض مع السماكة
                    («660–2750» سماكتها 2090 و«≈ 2230 كم» في السطر تحته). فتبقى
                    مرجعية، ويُضاف سطر النموذج حين يختلف عنها — وإلا اختار الطالب
                    طبقةً على كرة تحرّك حدّها فقرأ رجمًا لا يطابق ما يراه. */}
                {drawnDepthRange(selected.id, interior) !== selected.depthKm.replace(/\s*كم$/, "").replace(/\s*–\s*/g, "–") && (
                  <Badge color="#a3e635">في نموذجك: {drawnDepthRange(selected.id, interior)} كم</Badge>
                )}
              </div>
              <div className="space-y-1.5">
                <InfoRow icon={Thermometer} k="درجة الحرارة" v={selected.temp} />
              </div>
              <button
                className="btn btn-ghost mt-2 w-full md:hidden"
                aria-expanded={details}
                onClick={() => setDetails((v) => !v)}
              >
                {details ? "إخفاء التفاصيل" : "التفاصيل"}
              </button>
              <div className={`${details ? "block" : "hidden"} md:block`}>
                <div className="mt-2 max-h-[36vh] space-y-1.5 overflow-y-auto md:max-h-none md:overflow-visible">
                  <InfoRow icon={Gauge} k="الضغط" v={selected.pressure} />
                  <InfoRow icon={Ruler} k="السماكة" v={selected.thickness} />
                  <InfoRow icon={FlaskConical} k="التركيب" v={selected.composition} />
                  <div className="mt-2.5 rounded-xl border border-ember/25 bg-ember/[0.07] p-2.5">
                    <p className="text-[12px] leading-relaxed text-amber-100/90"><span className="font-black text-ember">هل تعلم؟ </span>{selected.fact}</p>
                  </div>
                </div>
              </div>
            </Panel>
          </div>
        )}

        {!selected && (
          <div className="stage-hint absolute bottom-3 left-1/2 hidden -translate-x-1/2 md:block">
            <div className="scene-tag !px-3.5 !py-2 text-[12px]">
              <MousePointerClick className="size-4 text-magma" /> اختر طبقة من القائمة لتُبرز على النموذج، أو انقر على السطح الظاهر منه
            </div>
          </div>
        )}

      </div>

      <CrossSection selected={selected} onSelect={select} interior={interior} />
    </div>
  );
}
