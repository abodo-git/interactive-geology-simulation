import { useEffect, useRef, useState, useCallback } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { Layers, RotateCw, MousePointerClick, Thermometer, Gauge, Ruler, FlaskConical, Info } from "lucide-react";
import { earthLayers, type EarthLayer } from "../data/content";
import { simState } from "../store";
import { hasWebGL } from "../utils/webgl";
import { PageHeader, SliderRow, Panel, InfoRow, Badge, NoWebGL } from "./ui";
import InteriorLab, { type Interior } from "./InteriorLab";
import earthTex from "../assets/earth.jpg";

// القشرة 35 كم = 0.55% من نصف القطر: تُرسم أعرض كي تُرى. الرقم يُطبع في
// الصفحة، ولا يُضخّم غيره.
const CRUST_EXTRA = 0.3;
const CRUST_FACTOR = (CRUST_EXTRA / (earthLayers[0].rOuter - earthLayers[0].rInner)).toFixed(1);

export default function EarthLayers() {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webgl, setWebgl] = useState(() => hasWebGL());
  const groupsRef = useRef<THREE.Group[]>([]);
  const pickablesRef = useRef<THREE.Mesh[]>([]);
  const matByLayer = useRef<Map<string, THREE.Material[]>>(new Map());
  const [explode, setExplode] = useState(0);
  const explodeTarget = useRef(0);
  const [selected, setSelected] = useState<EarthLayer | null>(null);
  const [hover, setHover] = useState<EarthLayer | null>(null);
  const selectedRef = useRef<string | null>(null);
  const [spin, setSpin] = useState(true);
  // الباطن الذي يبنيه الطالب في المختبر هو نفسه الذي تُرسم به الكرة — نموذج واحد لا نموذجان
  const [interior, setInterior] = useState<Interior>({ cmbDepth: 2891, icbDepth: 5150, solid: false });
  const controlsRef = useRef<OrbitControls | null>(null);

  const onHoverLayer = useCallback((layer: EarthLayer | null) => { setHover(layer); }, []);

  const select = useCallback((layer: EarthLayer | null) => {
    setSelected(layer);
    selectedRef.current = layer ? layer.id : null;
    simState.earthLayer = layer ? layer.name : null;
    // تحديث التوهج
    matByLayer.current.forEach((mats, id) => {
      const on = layer && id === layer.id;
      mats.forEach((m) => {
        // أقراص القطع مسطّحة بلا إضاءة: لا توهّج لها، وتُترك كما هي
        if ("emissiveIntensity" in m) {
          (m as THREE.MeshStandardMaterial).emissiveIntensity = on ? 0.85 : (id === "inner-core" ? 0.7 : id === "outer-core" ? 0.45 : 0.05);
        }
      });
    });
  }, []);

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

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.minDistance = 12;
    controls.maxDistance = 90;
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
    const builtDiscs: { id: string; rInner: number; rOuter: number }[] = [];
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

      // وجها المقطع — أقراص ملوّنة مسطّحة
      // النواة الداخلية (rI = 0) كانت تُستثنى، فثقب أسود في مركز المقطع:
      // أعمق طبقة كانت الوحيدة الغائبة عن مخطط الطبقات.
      {
        // وجه القطع قرص كامل، لا نصف قرص: النصف كان يترك حدًّا رأسيًا حادًّا
        // حيث ينتهي الوجه فيظهر الباطن بلون آخر — فيُقرأ الجسم جسمين عند خط.
    
        const discRO = layer.id === "crust" ? rO + CRUST_EXTRA : rO;
        const ringGeo = new THREE.RingGeometry(rI, discRO, 96, 1);
        builtDiscs.push({ id: layer.id, rInner: rI, rOuter: discRO });
        // مقطع مسطّح بلا إضاءة: شريحة مخطط، لا سطح منحني مضاء. لا تدرّج داخل
        // الشريحة، فالحدود بين الطبقات هي ما يُقرأ.
        const ringMat = new THREE.MeshBasicMaterial({
          color: new THREE.Color(layer.color), side: THREE.DoubleSide,
          // القرص مسطح على مستوى القطع، وحافة الكرة تمرّ عليه: بلا إزاحة في العمق
          // يخسره اختبار العمق ولا يُرى شريط القشرة إطلاقًا
          polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
        });
        const r1 = new THREE.Mesh(ringGeo, ringMat);
        r1.rotation.y = -PHI;
        r1.userData.maskId = layer.id;
        r1.userData.layerId = layer.id;
        pickablesRef.current.push(r1);
        group.add(r1);
        const r2 = new THREE.Mesh(ringGeo.clone(), ringMat.clone());
        r2.rotation.y = -(PHI + PLEN);
        r2.userData.maskId = layer.id;
        r2.userData.layerId = layer.id;
        pickablesRef.current.push(r2);
        group.add(r2);

        // خط فاصل رفيع عند حدّ الطبقة: الحدّ هو المعلومة في المقطع
        const sepGeo = new THREE.RingGeometry(rO - 0.035, rO + 0.035, 96, 1);
        const sepMat = new THREE.MeshBasicMaterial({
          color: 0x120c06, side: THREE.DoubleSide,
          polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        });
        const s1 = new THREE.Mesh(sepGeo, sepMat);
        s1.rotation.y = -PHI;
        group.add(s1);
        const s2 = new THREE.Mesh(sepGeo.clone(), sepMat.clone());
        s2.rotation.y = -(PHI + PLEN);
        group.add(s2);
        matByLayer.current.set(layer.id, [...(matByLayer.current.get(layer.id) || []), outerMat, ringMat]);
      }

      builtRadii.push({ id: layer.id, rOuter: rO, rInner: rI });
      group.userData.index = i;
      groupsRef.current.push(group);
      scene.add(group);
    });

    // الأقطار التي بُنيت بها الهندسة فعلاً — تُقرأ من الصفحة للتحقق من أن الكرة تتبع المختبر
    mount.dataset.radii = JSON.stringify(builtRadii);
    mount.dataset.discs = JSON.stringify(builtDiscs);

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

    // المرور: الطبقة تحت المؤشر تُقرأ بلا نقر — عمقها وحرارتها وحالتها
    const hoverRay = new THREE.Raycaster();
    const hoverPtr = new THREE.Vector2();
    let lastHover = "";
    const onMove = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      hoverPtr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      hoverPtr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      hoverRay.setFromCamera(hoverPtr, camera);
      const hits = hoverRay.intersectObjects(pickablesRef.current, false);
      const id = hits.length > 0 ? (hits[0].object.userData.layerId as string) : "";
      renderer.domElement.style.cursor = id ? "pointer" : "grab";
      if (id === lastHover) return;
      lastHover = id;
      onHoverLayer(id ? earthLayers.find((l) => l.id === id) || null : null);
    };
    const onLeave = () => { lastHover = ""; onHoverLayer(null); };
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", onLeave);

    // حلقة الرسم
    let raf = 0;
    let prevMs = performance.now();
    const startMs = prevMs;
    const animate = () => {
      raf = requestAnimationFrame(animate);
      const nowMs = performance.now();
      prevMs = nowMs;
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
    };
    const ro = new ResizeObserver(onResize);
    ro.observe(mount);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener("click", onClick);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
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
  }, [select, interior, onHoverLayer]);

  useEffect(() => { explodeTarget.current = explode; simState.explode = explode; }, [explode]);
  useEffect(() => { if (controlsRef.current) controlsRef.current.autoRotate = spin; }, [spin]);

  return (
    <div className="anim-page flex h-full flex-col overflow-y-auto">
      <PageHeader icon={Layers} title="محاكاة طبقات الأرض" sub="نموذج مقطعي ثلاثي الأبعاد — اسحب للتدوير، وانقر على أي طبقة لاستكشافها" />

      <InteriorLab interior={interior} onInterior={setInterior} />

      <div className="lab-stage relative min-h-[420px] flex-1 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#05060a]">
        {webgl ? (
          <>
          <div ref={mountRef} className="absolute inset-0" role="img" aria-label="نموذج ثلاثي الأبعاد لطبقات الأرض — اسحب للتدوير" aria-describedby="viz-desc" />
          <p role="status" aria-live="polite" className="sr-only">{selected ? `${selected.name}: العمق ${selected.depthKm} كم، الحرارة ${selected.temp}، الحالة ${selected.state}` : "لم تُختر طبقة بعد. انقر أي طبقة داخل النموذج."}</p>
          {/* قراءة المرور: الطبقة تحت المؤشر بلا نقر. للحاسوب وحده (aria-hidden)
              لأن القارئ الصوتي لا يمرّ، وقراءته تأتي من بطاقة النقر. */}
          <div
            data-testid="stage-hover"
            aria-hidden="true"
            className={`pointer-events-none absolute bottom-3 right-3 max-w-[calc(100%-24px)] rounded-xl border px-3 py-2 text-[12px] leading-relaxed transition-opacity duration-150 ${hover ? "border-white/15 bg-[#0b0d12]/95 opacity-100" : "opacity-0 border-transparent bg-transparent"}`}
          >
            {hover ? (
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-block size-2.5 rounded-full" style={{ background: hover.color }} />
                <b className="font-black text-white">{hover.name}</b>
                <span className="text-slate-300">العمق {hover.depthKm}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-300">حرارة {hover.temp}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-300">{hover.state}</span>
              </span>
            ) : null}
          </div>
          <p id="viz-desc" className="sr-only">نموذج كرة أرضية مقطعية: القشرة، الوشاح العلوي والسفلي، النواة الخارجية والداخلية. مقياس التفكيك يفصل الطبقات، والنقر على طبقة يعرض عمقها وحرارتها وحالتها.</p>
        </>
        ) : (
          <NoWebGL
            title="نموذج طبقات الأرض"
            items={earthLayers.map((l) => `${l.name}: ${l.depthKm} — ${l.state} — حرارة ${l.temp}`)}
          />
        )}

        {/* لوحة التحكم */}
        <div className="absolute right-3 top-3 w-[270px] max-w-[calc(100%-24px)] max-h-[calc(100%-24px)] overflow-y-auto">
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
                      {l.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </Panel>
        </div>

        {/* بطاقة معلومات الطبقة */}
        {selected && (
          <div key={selected.id} role="status" aria-live="polite" className="anim-fade-up absolute left-3 top-3 w-[290px] max-w-[calc(100%-24px)] max-h-[calc(100%-24px)] overflow-y-auto">
            <Panel className="border-white/[0.12]">
              <div className="mb-2 flex items-center gap-2">
                <span className="size-4 rounded-full shrink-0" style={{ background: selected.color, boxShadow: `0 0 14px ${selected.color}` }} />
                <h3 className="font-display text-base font-black text-white">{selected.name}</h3>
              </div>
              <div className="mb-2 flex gap-1.5 flex-wrap">
                <Badge color={selected.color}>{selected.state}</Badge>
                <Badge color="#38bdf8">عمق: {selected.depthKm}</Badge>
              </div>
              <div className="space-y-1.5">
                <InfoRow icon={Thermometer} k="درجة الحرارة" v={selected.temp} />
                <InfoRow icon={Gauge} k="الضغط" v={selected.pressure} />
                <InfoRow icon={Ruler} k="السماكة" v={selected.thickness} />
                <InfoRow icon={FlaskConical} k="التركيب" v={selected.composition} />
              </div>
              <div className="mt-2.5 rounded-xl border border-ember/25 bg-ember/[0.07] p-2.5">
                <p className="text-[12px] leading-relaxed text-amber-100/90"><span className="font-black text-ember">هل تعلم؟ </span>{selected.fact}</p>
              </div>
            </Panel>
          </div>
        )}

        {!selected && (
          <div className="stage-hint absolute bottom-3 left-1/2 hidden -translate-x-1/2 md:block">
            <div className="scene-tag !px-3.5 !py-2 text-[12px]">
              <MousePointerClick className="size-4 text-magma" /> انقر على أي طبقة داخل النموذج لاستكشاف خصائصها
            </div>
          </div>
        )}

        {/* مقياس الحرارة — يسارًا، بعيدًا عن غرفة التحكّم وأسطورة الطبقات */}
        <div className="absolute bottom-3 left-16 hidden w-[268px] md:block">
          <div className="glass rounded-xl px-3 py-2">
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold text-slate-400"><Info className="size-3" /> مقياس الحرارة نحو المركز</div>
            <div className="flex items-center gap-0.5" dir="ltr">
              {["#38bdf8", "#4ade80", "#fbbf24", "#f97316", "#ef4444", "#fde68a"].map((c) => (
                <span key={c} className="h-2 w-6 rounded-sm" style={{ background: c }} />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[9px] font-bold text-slate-500" dir="ltr"><span>15°م</span><span>6000°م</span></div>
            <p className="mt-2 flex items-start gap-1.5 border-t border-white/[0.07] pt-2 text-[10px] font-bold leading-relaxed text-slate-400">
              <Info className="mt-0.5 size-3 shrink-0" /> <span className="min-w-0 break-words">القشرة {CRUST_FACTOR}× لترى؛ الباقي بمقياسه الحقيقي (6371 كم = نصف قطر الرسم).</span>
            </p>

          </div>
        </div>
      </div>
    </div>
  );
}
