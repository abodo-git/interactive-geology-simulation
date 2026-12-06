// ======================== PREM والمنطقة الظلية ========================
// الجدول: PREM (Dziewonski & Anderson 1981) — نسخة مقرر UCSD
//   https://igpppublic.ucsd.edu/~shearer/ED2/prem.txt
// الحواف المنشورة (تُعرض في الصفحة كما هي، وليست من الحساب):
//   الحافة القريبة 103° — IRIS: "S waves do not reappear beyond ~103°" ؛ USGS: 104–140°
//     https://www.iris.edu/hq/inclass/animation/seismic_shadow_zone_basic_introduction
//     https://www.usgs.gov/media/videos/shadow-zone
//   الحافة البعيدة 143° (تقريبية: 140–150 تبعاً للنموذج) — محاضرة AK135
//     https://uw-geophysics-edu.github.io/ess314/lectures/11_whole_earth_imaging.html
//     LibreTexts يذكر 150°: https://geo.libretexts.org/Bookshelves/Geology/Physical_Geology_(Panchuk)/03:_Earths_Interior/3.02:_Imaging_Earths_Interior
//   Pdiff: موجات منحرفة على سطح اللب تصل إلى ~100° وتتلاشى، ونادراً تُرصد بعد 150°
//     Wysession, GSA Today 1995: https://epsc.wustl.edu/seismology/book/web/Wysession_GSAToday_1995.pdf
// ملاحظة عن الكاوستيك (الحافة البعيدة): هو نقطة انقلاب dΔ/dp = 0، أي حافة مدبّبة،
// فموضعه يتحرك مع طريقة أخذ العيّنات من المقطع: 143.5° عند تتبّع PREM مباشرة بدقة 0.25 كم،
// و145° هنا لأن بانِي المقطع يعيد توزيع عقد PREM على أنصاف الأقطار التي يختارها الطالب ويأخذ عيّنات كل 0.5 كم.
// المرجع المعتمد هو هذا الباني (ومنه تُولَّد scripts/fixtures/rays-reference.json)، والرقم 143.5 يبقى مذكوراً
// لأنه صحيح لمنهج آخر — لا تُصلحه: الاثنان قياسان لحافة مدبّبة، لا رقمان لشيء واحد.
export const PUBLISHED_EDGES = { nearDeg: 103, farDeg: 143, farRange: [140, 150], sShadowStartDeg: 103 };

export const PREM = [
  [0,11.26,3.67],
  [100,11.26,3.67],
  [200,11.26,3.66],
  [300,11.25,3.66],
  [400,11.24,3.65],
  [500,11.22,3.64],
  [600,11.21,3.63],
  [700,11.19,3.61],
  [800,11.16,3.6],
  [900,11.14,3.58],
  [1000,11.11,3.56],
  [1100,11.07,3.54],
  [1200,11.04,3.51],
  [1221.5,10.36,0],
  [1221.5,11.03,3.5],
  [1300,10.31,0],
  [1400,10.25,0],
  [1500,10.19,0],
  [1600,10.12,0],
  [1700,10.06,0],
  [1800,9.99,0],
  [1900,9.91,0],
  [2000,9.84,0],
  [2100,9.75,0],
  [2200,9.67,0],
  [2300,9.58,0],
  [2400,9.48,0],
  [2500,9.38,0],
  [2600,9.28,0],
  [2700,9.17,0],
  [2800,9.05,0],
  [2900,8.93,0],
  [3000,8.8,0],
  [3100,8.66,0],
  [3200,8.51,0],
  [3300,8.36,0],
  [3400,8.2,0],
  [3480,8.06,0],
  [3480,13.72,7.26],
  [3500,13.71,7.26],
  [3600,13.69,7.27],
  [3630,13.68,7.27],
  [3700,13.6,7.23],
  [3800,13.48,7.19],
  [3900,13.36,7.14],
  [4000,13.25,7.1],
  [4100,13.13,7.06],
  [4200,13.02,7.01],
  [4300,12.9,6.97],
  [4400,12.78,6.92],
  [4500,12.67,6.87],
  [4600,12.54,6.83],
  [4700,12.42,6.78],
  [4800,12.29,6.73],
  [4900,12.16,6.67],
  [5000,12.02,6.62],
  [5100,11.88,6.56],
  [5200,11.73,6.5],
  [5300,11.58,6.44],
  [5400,11.42,6.38],
  [5500,11.24,6.31],
  [5600,11.07,6.24],
  [5701,10.27,5.57],
  [5701,10.75,5.95],
  [5771,10.16,5.52],
  [5771,10.16,5.52],
  [5800,10.01,5.43],
  [5900,9.5,5.14],
  [5971,8.91,4.77],
  [5971,9.13,4.93],
  [6000,8.85,4.75],
  [6100,8.66,4.68],
  [6151,7.99,4.42],
  [6151,8.56,4.64],
  [6200,8.02,4.44],
  [6291,8.08,4.47],
  [6291,8.08,4.47],
  [6300,8.08,4.47],
  [6346.6,6.8,3.9],
  [6346.6,8.11,4.49],
  [6356,5.8,3.2],
  [6356,6.8,3.9],
  [6368,1.45,0],
  [6368,5.8,3.2]
];

export const R_SURFACE = 6368.0;      // سطح اليابسة في PREM (طبقة المحيط 3 كم مستبعدة)
export const PREM_CMB = 3480.0;
export const PREM_ICB = 1221.5;
export const SOLID_CORE_VS = 3.5;     // سرعة القص في الحديد الصلب عند حد اللب الداخلي

const regionNodes = (lo, hi, wantZeroVs) => {
  const seen = new Map();
  for (const [r, vp, vs] of PREM) {
    if (r < lo || r > hi || r > R_SURFACE || vp <= 0) continue;
    if (wantZeroVs ? vs !== 0 : vs <= 0) continue;
    if (!seen.has(r)) seen.set(r, [vp, vs]);
  }
  return [...seen.keys()].sort((a, b) => a - b).map((r) => [r, ...seen.get(r)]);
};

const remap = (nodes, newLo, newHi) => {
  const oldLo = nodes[0][0], oldHi = nodes[nodes.length - 1][0];
  return nodes.map(([r, vp, vs]) => {
    const f = oldHi > oldLo ? (r - oldLo) / (oldHi - oldLo) : 0;
    return [newLo + f * (newHi - newLo), vp, vs];
  });
};

/** يبني مقطع سرعات من ثلاثة أرقام يغيّرها الطالب. */
export const buildProfile = (rCmb, rIcb, solidOuter, dr = 0.5) => {
  const inner = remap(regionNodes(0, PREM_ICB, false), 0, rIcb);
  let outer = remap(regionNodes(PREM_ICB, PREM_CMB, true), rIcb, rCmb);
  const mantle = remap(regionNodes(PREM_CMB, 6371, false), rCmb, R_SURFACE);
  if (solidOuter) outer = outer.map(([r, vp]) => [r, vp, SOLID_CORE_VS]);
  const rr = [], vp = [], vs = [];
  for (const nodes of [inner, outer, mantle]) {
    const rs = nodes.map((n) => n[0]);
    const n = Math.floor((rs[rs.length - 1] - rs[0]) / dr) + 1;
    for (let i = 0; i < n; i++) {
      const x = rs[rs.length - 1] - i * dr;
      let j = 0;
      while (j < rs.length - 2 && x > rs[j + 1]) j++;
      const f = rs[j + 1] > rs[j] ? (x - rs[j]) / (rs[j + 1] - rs[j]) : 0;
      rr.push(x);
      vp.push(nodes[j][1] + f * (nodes[j + 1][1] - nodes[j][1]));
      vs.push(nodes[j][2] + f * (nodes[j + 1][2] - nodes[j][2]));
    }
  }
  const order = rr.map((_, i) => i).sort((a, b) => rr[b] - rr[a]);
  return { r: order.map((i) => rr[i]), vp: order.map((i) => vp[i]), vs: order.map((i) => vs[i]), rCmb, rIcb };
};

/** أشعة كروية: p = r sin i / v محفوظ، eta = r/v */
export const trace = (profile, phase, n = 400, pMin = 0.4) => {
  let rs = profile.r.slice();
  let v = (phase === 'P' ? profile.vp : profile.vs).slice();
  const zero = v.findIndex((x) => x <= 0);
  if (zero > 0) { rs = rs.slice(0, zero); v = v.slice(0, zero); }
  const eta = rs.map((r, i) => r / v[i]);
  const etaMax = eta[0];
  const out = [];
  for (let i = 0; i <= n; i++) {
    const p = etaMax * (1 - 1e-9) * (1 - i / n) + pMin * (i / n);
    let k = -1;
    for (let j = 0; j < eta.length; j++) if (eta[j] < p) { k = j; break; }
    if (k <= 0) continue;
    const e1 = eta[k - 1], e2 = eta[k];
    if (e1 === e2) continue;
    const r1 = rs[k - 1], r2 = rs[k];
    const rt = r1 + ((r2 - r1) * (e1 - p)) / (e1 - e2);
    let D = 0, T = 0;
    for (let j = 0; j < k - 1; j++) {
      const ra = rs[j], rb = rs[j + 1];
      const ea = eta[j], eb = eta[j + 1];
      const mid = (ra + rb) / 2, em = (ea + eb) / 2, drc = ra - rb;
      const q = em * em - p * p;
      if (q <= 0) continue;
      D += (p / (mid * Math.sqrt(q))) * drc;
      T += ((em * em) / (mid * Math.sqrt(q))) * drc;
    }
    const hi = rs[k - 1], h = hi - rt;
    if (h > 1e-9) {
      const m = 60;
      for (let q = 0; q < m; q++) {
        const u = (q + 0.5) / m, r = rt + h * u * u, dr2 = (2 * u * h) / m;
        const vv = vAt(rs, v, r), et = r / vv, qq = et * et - p * p;
        if (qq <= 0) continue;
        const sq = Math.sqrt(qq);
        D += (p / (r * sq)) * dr2;
        T += ((et * et) / (r * sq)) * dr2;
      }
    }
    out.push([(2 * D * 180) / Math.PI, (2 * T) / 60, p, rt]);
  }
  out.sort((a, b) => a[0] - b[0]);
  return out;
};

const vAt = (rs, v, r) => {
  let lo = 0, hi = rs.length - 1;           // rs تنازلي
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (rs[m] >= r) lo = m; else hi = m; }
  const f = (rs[lo] - r) / (rs[lo] - rs[hi] || 1);
  return v[lo] + f * (v[hi] - v[lo]);
};

/** أول وصول لكل درجة، مع كثافة الأشعة (مؤشر على السعة) */
export const curve = (profile) => {
  const wrap = (d) => (d > 180 ? 360 - d : d);
  const rows = [];
  for (const q of trace(profile, 'P')) {
    const branch = q[3] >= profile.rCmb ? 'direct' : q[3] > profile.rIcb ? 'PKP' : 'PKIKP';
    rows.push(['P', branch, wrap(q[0]), q[1]]);
  }
  for (const q of trace(profile, 'S')) rows.push(['S', 'direct', wrap(q[0]), q[1]]);
  const bins = new Map();
  for (const [ph, br, d, t] of rows) {
    if ((br === 'PKP' || br === 'PKIKP') && d < 110) continue;
    const key = ph + '|' + br + '|' + Math.round(d);
    const cur = bins.get(key);
    if (!cur) bins.set(key, { phase: ph, branch: br, delta: Math.round(d), tMin: t, n: 1 });
    else { cur.n += 1; cur.tMin = Math.min(cur.tMin, t); }
  }
  return [...bins.values()].sort((a, b) => a.phase.localeCompare(b.phase) || a.branch.localeCompare(b.branch) || a.delta - b.delta);
};

/** مسار شعاع واحد للرسم: نقاط [deltaDeg, radius] من السطح إلى نقطة الانعطاف ثم عودة متماثلة. */
export const rayPath = (profile, phase, p, samples = 140) => {
  let rs = profile.r.slice();
  let v = (phase === 'P' ? profile.vp : profile.vs).slice();
  const zero = v.findIndex((x) => x <= 0);
  if (zero > 0) { rs = rs.slice(0, zero); v = v.slice(0, zero); }
  const eta = rs.map((r, i) => r / v[i]);
  let k = -1;
  for (let j = 0; j < eta.length; j++) if (eta[j] < p) { k = j; break; }
  if (k <= 0) return null;
  const e1 = eta[k - 1], e2 = eta[k], r1 = rs[k - 1], r2 = rs[k];
  const rt = r1 + ((r2 - r1) * (e1 - p)) / (e1 - e2);
  const half = [];
  let delta = 0;
  const add = (r, d) => { delta += d; half.push([delta, r]); };
  for (let j = 0; j < k; j++) {
    const ra = rs[j], rb = Math.max(rs[j + 1], rt);
    if (ra - rb < 1e-9) continue;
    const steps = j === k - 1 ? 24 : 1;
    for (let i = 0; i < steps; i++) {
      const rA = ra + ((rb - ra) * i) / steps, rB = ra + ((rb - ra) * (i + 1)) / steps;
      const rM = (rA + rB) / 2;
      const vM = vAt(rs, v, rM);
      const q = (rM / vM) ** 2 - p * p;
      if (q <= 0) continue;
      add(rB, ((p / (rM * Math.sqrt(q))) * (rA - rB) * 180) / Math.PI);
    }
  }
  const total = 2 * delta;
  const dec = [half[0]];
  for (const pt of half) if (pt[0] - dec[dec.length - 1][0] > 1.2) dec.push(pt);
  dec.push(half[half.length - 1]);
  const path = dec.map(([d, r]) => [d, r]);
  for (let i = dec.length - 1; i >= 0; i--) path.push([total - dec[i][0], dec[i][1]]);
  return { path, rt, total };
};
