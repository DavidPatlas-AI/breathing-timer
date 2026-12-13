/* BREATH OS 5.3 — Living Lungs 3D (Three.js r147, vendored).
 * PROCEDURAL ANATOMICAL PROTOTYPE: geometry is generated from parametric rules (asymmetric lungs,
 * right 3 lobes / left 2 lobes with cardiac notch, trachea with cartilage rings, primary bronchi and a
 * branching airway tree, separate arterial and venous trees). It is an illustration, NOT a medical scan,
 * NOT patient data and NOT an anatomically validated mesh. X-ray and thermal views are visual effects only.
 * A licensed GLB/glTF can be loaded locally (never uploaded) to replace the procedural shell.
 */
(function (g) {
  "use strict";

  function webglAvailable() {
    try { const c = document.createElement("canvas"); return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl"))); }
    catch (e) { return false; }
  }

  /* ---------- deterministic helpers ---------- */
  function rngFrom(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  function hash3(x, y, z) { let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
  function vnoise(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x - xi, yf = y - yi, zf = z - zi;
    const s = t => t * t * (3 - 2 * t), u = s(xf), v = s(yf), w = s(zf);
    const L = (a, b, t) => a + (b - a) * t;
    const c = (i, j, k) => hash3(xi + i, yi + j, zi + k);
    return L(L(L(c(0,0,0), c(1,0,0), u), L(c(0,1,0), c(1,1,0), u), v), L(L(c(0,0,1), c(1,0,1), u), L(c(0,1,1), c(1,1,1), u), v), w);
  }
  const fbm = (x, y, z) => vnoise(x, y, z) * .55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * .3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * .15;
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /* ---------- lung shell geometry ---------- */
  // side: -1 = patient's RIGHT lung (viewer's left in front view), +1 = LEFT lung.
  function lungGeometry(T, side, opt) {
    const right = side < 0;
    const W = right ? .72 : .66, Hh = right ? 1.08 : 1.16, D = .56;
    const segW = (opt && opt.segW) || 180, segH = (opt && opt.segH) || 140;
    const geo = new T.SphereGeometry(1, segW, segH);
    const p = geo.attributes.position, n = p.count;
    const colors = new Float32Array(n * 3), lobe = new Float32Array(n);
    const v = new T.Vector3();
    const medial = -side; // medial direction in x
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i);
      const x = v.x, y = v.y, z = v.z;
      const t = (1 - y) / 2;                       // 0 apex .. 1 base pole
      const rh = Math.hypot(x, z) || 1e-6, dx = x / rh, dz = z / rh;   // horizontal direction
      const TB = .84;                              // where the costal surface turns into the diaphragmatic base
      let R, Y;
      if (t <= TB) {
        const u = t / TB;                          // 0..1 along the costal surface
        const apex = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, .2 - u) / .2, 2)));  // rounded apex
        R = (.3 + .7 * Math.pow(u, .45)) * apex;
        Y = Hh * (1 - 2 * u);
      } else {
        const u = (t - TB) / (1 - TB);             // 0 rim .. 1 centre of the base
        R = (1 - u) * (1 - .04 * u);
        Y = -Hh + Hh * .22 * Math.sin(u * Math.PI / 2);   // concave dome under the lung
      }
      let X = dx * R * W, Z = dz * R * D;
      X += medial * .16 * W * Math.pow(1 - Math.min(1, t / TB), 2);           // apex leans medially
      const lat = Math.max(0, -dx * medial);                                       // 0 medial .. 1 lateral
      if (t > .45) Y -= Hh * .2 * lat * smooth(.45, 1, t);                         // bases slope down laterally (costophrenic recess)
      if (dx * medial > -.2) { const hi = Math.exp(-Math.pow((t - .64) / .22, 2)) * smooth(-.2, .5, dx * medial); X -= medial * (right ? .16 : .1) * W * hi; } // cardiac impression (both)
      { const mf = smooth(-.15, .6, dx * medial); X *= 1 - (.46 - .1 * Math.min(1, t * 1.4)) * mf; }   // mediastinal surface, smoothly flattened
      if (dz < 0) { Z *= 1.1; if (t > .55 && t <= TB) Y -= .16 * Hh * (-dz) * (t - .55) / .3; } // posterior recess dips lower
      if (dx * medial < 0) X *= 1 + .13 * Math.sin(Math.PI * Math.min(1, t / TB)) * (-dx * medial);   // costal convexity
      if (!right && dx * medial > 0) {             // cardiac notch, left lung
        const bump = Math.exp(-Math.pow((t - .6) / .17, 2)) * (.45 + .55 * smooth(-.6, .6, dz));
        X += -medial * .36 * W * bump; Z -= .04 * bump;
      }
      if (dx * medial > 0 && t < TB) { const hb = Math.exp(-Math.pow((t - .42) / .12, 2) - Math.pow(dz / .45, 2)); X += -medial * .05 * hb; } // hilum
      const nz = fbm(X * 3 + side * 7, Y * 3, Z * 3) - .5;
      const r = Math.hypot(X, Z) + 1e-6;
      X += (X / r) * nz * .03 * Math.min(1, R * 3); Z += (Z / r) * nz * .03 * Math.min(1, R * 3);
      p.setXYZ(i, X, Y, Z);

      // lobes & fissures (oblique for both; horizontal fissure on right)
      const oblique = (Y / Hh) * .78 + (Z / D) * .62 + .18;   // >0 above/anterior-upper part
      const horiz = (Y / Hh) - .02;
      let id, fiss = Math.abs(oblique) < .035 ? 1 - Math.abs(oblique) / .035 : 0;
      if (right) {
        if (oblique < 0) id = 2;              // lower
        else if (horiz > 0) id = 0;           // upper
        else id = 1;                          // middle
        if (oblique > 0 && Math.abs(horiz) < .03) fiss = Math.max(fiss, 1 - Math.abs(horiz) / .03);
      } else id = oblique < 0 ? 2 : 0;
      lobe[i] = id;
      // tissue colour: rose with mottling (anthracotic speckle), darker posterior
      const m = fbm(X * 9, Y * 9, Z * 9), sp = vnoise(X * 38, Y * 38, Z * 38);
      let cr = .84 + .1 * m, cg = .5 + .1 * m, cb = .52 + .08 * m;
      if (sp > .86) { cr *= .55; cg *= .5; cb *= .55; }
      const post = smooth(.2, -.8, Z / D); cr *= 1 - .18 * post; cg *= 1 - .22 * post; cb *= 1 - .15 * post;
      cr *= 1 - .55 * fiss; cg *= 1 - .6 * fiss; cb *= 1 - .55 * fiss;
      colors[i * 3] = Math.pow(cr, 2.2); colors[i * 3 + 1] = Math.pow(cg, 2.2); colors[i * 3 + 2] = Math.pow(cb, 2.2);
    }
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    geo.setAttribute("lobe", new T.BufferAttribute(lobe, 1));
    geo.computeVertexNormals();
    // lung-shaped bounding volume measured from the real mesh: per-height slice extents (x/z), used to keep airways, vessels and capillaries inside the actual lung
    const NS = 48, sl = [];
    for (let j = 0; j < NS; j++) sl.push({ x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 });
    for (let i = 0; i < n; i++) {
      const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), j = Math.min(NS - 1, Math.max(0, Math.floor((Y + Hh) / (2 * Hh) * NS))), q = sl[j];
      if (X < q.x0) q.x0 = X; if (X > q.x1) q.x1 = X; if (Z < q.z0) q.z0 = Z; if (Z > q.z1) q.z1 = Z;
    }
    const vol = { Hh, NS, sl, inside(pt, k) {
      const f = (pt.y + Hh) / (2 * Hh); if (f < 0 || f >= 1) return false;
      const q = sl[Math.floor(f * NS)]; if (q.x0 > q.x1) return false;
      const rx = (q.x1 - q.x0) / 2 * k, rz = (q.z1 - q.z0) / 2 * k; if (rx <= 0 || rz <= 0) return false;
      const ex = (pt.x - (q.x0 + q.x1) / 2) / rx, ez = (pt.z - (q.z0 + q.z1) / 2) / rz;
      return ex * ex + ez * ez < 1;
    }, box: { x0: -W * 1.05, x1: W * 1.05, y0: -Hh, y1: Hh, z0: -D * 1.1, z1: D * 1.1 } };
    geo.userData = { W, Hh, D, vol };
    return geo;
  }

  /* ---------- merged tube builder ---------- */
  function Tubes() { this.pos = []; this.nor = []; this.idx = []; this.w = []; }
  Tubes.prototype.seg = function (T, a, b, r0, r1, depth, radial) {
    radial = radial || 8;
    const dir = new T.Vector3().subVectors(b, a); const len = dir.length(); if (len < 1e-5) return; dir.divideScalar(len);
    const up = Math.abs(dir.y) < .95 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0);
    const u = new T.Vector3().crossVectors(dir, up).normalize(), w = new T.Vector3().crossVectors(dir, u);
    const a2 = a.clone().addScaledVector(dir, -r0 * .6); // overlap joints
    const base = this.pos.length / 3;
    for (let k = 0; k < 2; k++) {
      const c = k ? b : a2, r = k ? r1 : r0;
      for (let i = 0; i < radial; i++) {
        const an = i / radial * Math.PI * 2, nx = u.x * Math.cos(an) + w.x * Math.sin(an), ny = u.y * Math.cos(an) + w.y * Math.sin(an), nz = u.z * Math.cos(an) + w.z * Math.sin(an);
        this.pos.push(c.x + nx * r, c.y + ny * r, c.z + nz * r); this.nor.push(nx, ny, nz); this.w.push(depth);
      }
    }
    for (let i = 0; i < radial; i++) { const j = (i + 1) % radial; this.idx.push(base + i, base + radial + i, base + j, base + j, base + radial + i, base + radial + j); }
  };
  Tubes.prototype.build = function (T) {
    const g2 = new T.BufferGeometry();
    g2.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    g2.setAttribute("normal", new T.Float32BufferAttribute(this.nor, 3));
    g2.setAttribute("depth", new T.Float32BufferAttribute(this.w, 1));
    g2.setIndex(this.idx); return g2;
  };

  /* ---------- branching trees, kept inside each lung's ellipsoid ---------- */
  function growTree(T, tubes, lines, o) {
    const rng = rngFrom(o.seed);
    const C = o.center, R = o.radii;
    const V = o.vol;
    const inside = V ? (p, k) => V.inside(p, k) : (p, k) => { const h = (p.y - C.y) / R.y; if (h > k || h < -k) return false; const w = .42 + .58 * (1 - h) / 2; return ((p.x - C.x) / (R.x * w)) ** 2 + ((p.z - C.z) / (R.z * w)) ** 2 < k * k * Math.max(0, 1 - Math.pow(Math.max(0, h - .6) / .4, 2)); };
    const rndInside = () => { for (let n = 0; n < 200; n++) { const q = V ? new T.Vector3(V.box.x0 + rng() * (V.box.x1 - V.box.x0), V.box.y0 + rng() * (V.box.y1 - V.box.y0), V.box.z0 + rng() * (V.box.z1 - V.box.z0)) : new T.Vector3(C.x + (rng() * 2 - 1) * R.x, C.y + (rng() * 2 - 1) * R.y, C.z + (rng() * 2 - 1) * R.z); if (inside(q, .9)) return q; } return C.clone(); };
    const tmpAxis = new T.Vector3();
    (function grow(a, dir, len, r, depth) {
      let b = a.clone().addScaledVector(dir, len);
      if (depth > 0 && !inside(b, .94)) { if (depth > 2) return; len *= .5; b = a.clone().addScaledVector(dir, len); if (!inside(b, .97)) return; }
      tubes.seg(T, a, b, r, r * .82, depth, depth < 3 ? 10 : 6);
      if (depth >= o.maxDepth) {
        if (lines) (function twig(p0, d0, l, lvl) {          // fine capillary fractal (lines)
          for (let k = 0; k < (lvl === 0 ? o.twigs : 2); k++) {
            const ax = new T.Vector3(rng() - .5, rng() - .5, rng() - .5).cross(d0).normalize();
            const d1 = d0.clone().applyAxisAngle(ax, (rng() * 2 - 1) * .9).normalize();
            const p1 = p0.clone().addScaledVector(d1, l * (.6 + .5 * rng()));
            if (!inside(p1, .985)) continue;
            lines.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z);
            if (lvl < 2) twig(p1, d1, l * .7, lvl + 1);
          }
        })(b, dir, len * 1.1, 0);
        return;
      }
      const kids = depth === 1 && rng() < .5 ? 3 : 2;
      for (let k = 0; k < kids; k++) {
        let target = rndInside(), best = -1;
        for (let c = 0; c < 3; c++) { const cand = rndInside(), d = cand.distanceTo(b) + (k ? 0 : .2) * (cand.y < b.y ? 1 : 0); if (d > best) { best = d; target = cand; } }
        const tdir = target.sub(b).normalize();
        tmpAxis.set(rng() - .5, rng() - .5, rng() - .5).cross(dir).normalize();
        const ang = (.28 + .24 * rng()) * (k % 2 ? 1 : -1);
        const rdir = dir.clone().applyAxisAngle(tmpAxis, ang);
        const cdir = rdir.multiplyScalar(.55).addScaledVector(tdir, .45).normalize();
        grow(b, cdir, len * (.76 + .1 * rng()), r * (.7 + .06 * rng()), depth + 1);
      }
    })(o.start, o.dir.clone().normalize(), o.len, o.radius, 0);
  }

  /* ---------- alveolar capillary net: a sparse mesh of short segments spread through the whole lung volume (mostly just under the pleura), so the periphery and lower lobes are not empty. Pure line geometry, ~1.5k segments per lung: cheap on iPhone. ---------- */
  function capillaryNet(T, vol, lines, seed, nShell, nCore) {
    const rng = rngFrom(seed), B = vol.box, pts = [];
    for (let tries = 0; pts.length < nShell + nCore && tries < 60000; tries++) {
      const q = new T.Vector3(B.x0 + rng() * (B.x1 - B.x0), B.y0 + rng() * (B.y1 - B.y0), B.z0 + rng() * (B.z1 - B.z0));
      const wantShell = pts.length < nShell;
      if (wantShell ? (vol.inside(q, .965) && !vol.inside(q, .8)) : vol.inside(q, .8)) pts.push(q);
    }
    const reach = .2;
    for (let i = 0; i < pts.length; i++) {
      let b1 = -1, b2 = -1, d1 = reach, d2 = reach;
      for (let j = 0; j < pts.length; j++) { if (j === i) continue; const d = pts[i].distanceTo(pts[j]); if (d < d1) { d2 = d1; b2 = b1; d1 = d; b1 = j; } else if (d < d2) { d2 = d; b2 = j; } }
      [b1, b2].forEach(j => { if (j > i) lines.push(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].y, pts[j].z); });
      // every third node sends a short loop to a random close neighbour so the net looks woven, not tree-like
      if (b1 >= 0 && i % 3 === 0) { const m = (pts[i].clone().add(pts[b1])).multiplyScalar(.5); m.add(new T.Vector3(rng() - .5, rng() - .5, rng() - .5).multiplyScalar(.05)); if (vol.inside(m, .97)) lines.push(pts[i].x, pts[i].y, pts[i].z, m.x, m.y, m.z, m.x, m.y, m.z, pts[b1].x, pts[b1].y, pts[b1].z); }
    }
  }

  /* ---------- shaders ---------- */
  const fresnelVS = `
    varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vLobe; varying vec3 vP;
    attribute float lobe; attribute vec3 inhaleD; uniform float uExp;
    void main(){ vec3 pos = position + inhaleD*uExp; vec4 mv = modelViewMatrix*vec4(pos,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz);
      #ifdef USE_COLOR
      vC = color;
      #else
      vC = vec3(1.0);
      #endif
      vLobe = lobe; vP = pos; gl_Position = projectionMatrix*mv; }`;
  const fresnelFS = `
    uniform vec3 uBase; uniform vec3 uRim; uniform float uBody; uniform float uPow; uniform float uExp; uniform float uLobes; uniform float uMode; uniform float uTime;
    varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vLobe; varying vec3 vP;
    vec3 thermal(float t){ t=clamp(t,0.0,1.0); return t<.25? mix(vec3(.05,.02,.25),vec3(.1,.2,.9),t*4.) : t<.5? mix(vec3(.1,.2,.9),vec3(.1,.9,.6),(t-.25)*4.) : t<.75? mix(vec3(.1,.9,.6),vec3(1.,.85,.1),(t-.5)*4.) : mix(vec3(1.,.85,.1),vec3(1.,.25,.1),(t-.75)*4.); }
    void main(){
      float f = pow(1.0-abs(dot(normalize(vN),normalize(vV))), uPow);
      vec3 base = uBase;
      if(uLobes>0.5){ vec3 lc = vLobe<0.5? vec3(.35,.85,1.0) : vLobe<1.5? vec3(.65,.55,1.0) : vec3(.3,1.0,.7); base = mix(base, lc*.6, .55); }
      vec3 col; float a;
      if(uMode>3.5){ // living: deep red tissue that warms to orange-gold with each inhale
        vec3 ap = vec3(abs(vP.x), vP.y, vP.z);
        vec3 d1 = ap - vec3(.32,.74,.18), d2 = ap - vec3(.3,-.72,.22);
        float spots = (exp(-dot(d1,d1)*16.0) + exp(-dot(d2,d2)*14.0)) * (.1 + 1.6*uExp);
        float mott = clamp(vC.r*1.35, .45, 1.1);
        float breathe = .05 + .55*uExp;
        vec3 deep = vec3(.13,.008,.008), warm = vec3(.72,.045,.018), hot = vec3(1.0,.62,.24);
        col = mix(deep, warm, breathe*mott);
        col = mix(col, hot, clamp(spots + f*f*(.08 + .3*uExp), 0.0, .95));
        col += vec3(.05,.01,0.0)*sin(uTime*.8 + vP.y*3.0)*uExp;
        if(!gl_FrontFacing){ col *= .35; a = .45; } else { a = .72 + .2*f; }
      } else if(uMode>2.5){ // thermal (illustrative)
        float t = .25 + .45*(1.0 - (vP.y+1.2)/2.4) + .3*uExp + .08*sin(uTime*1.3+vP.y*4.);
        col = thermal(t)*(.55+.6*f); a = .9;
      } else {
        col = mix(base*(vC*.6+.4), uRim, f) * (1.0 + .35*uExp);
        a = uBody + f*(.85+.15*uExp);
      }
      gl_FragColor = vec4(col, clamp(a,0.0,1.0));
    }`;

  /* ---------- scene ---------- */
  function createLungScene(host, opts) {
    opts = opts || {};
    const T = g.THREE;
    const state = { mode: "holo", exp: 0, shown: 0, layers: { bronchi: true, vessels: true, lobes: false, rings: true, see: false }, fy: .5, fyC: .5, sway: true, reduced: !!opts.reducedMotion, fps: 0, model: null, source: "procedural" };
    if (!T || !webglAvailable()) return createFallback(host, state);

    const narrow = () => Math.min(window.innerWidth, window.innerHeight) < 600;
    const renderer = new T.WebGLRenderer({ antialias: !narrow(), alpha: true, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.preserve });
    renderer.setPixelRatio(Math.min(narrow() ? 1.25 : 2, window.devicePixelRatio || 1));
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .9;
    renderer.setClearColor(0x000000, 0);
    renderer.info.autoReset = false;
    host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-label", "ריאות תלת־ממדיות. גרירה מסובבת, גלגלת מקרבת, מקשי חצים מסובבים");
    renderer.domElement.tabIndex = 0;

    const scene = new T.Scene();
    scene.fog = new T.FogExp2(0x03141a, .06);
    const camera = new T.PerspectiveCamera(30, 1, .05, 100);
    const pmrem = new T.PMREMGenerator(renderer);
    if (T.RoomEnvironment) scene.environment = pmrem.fromScene(new T.RoomEnvironment(), .04).texture;

    const hemi = new T.HemisphereLight(0x9fe8ff, 0x0b1b22, .7); scene.add(hemi);
    const key = new T.DirectionalLight(0xffffff, 1.4); key.position.set(-2, 3, 4); scene.add(key);
    const rim = new T.DirectionalLight(0x6ff3d2, 1.2); rim.position.set(3, 1, -3); scene.add(rim);
    const fill = new T.DirectionalLight(0xffe2ea, 0); fill.position.set(3.5, .5, 3); scene.add(fill);
    const under = new T.PointLight(0x2bd9c0, 1.2, 6); under.position.set(0, -1.8, .5); scene.add(under);

    const root = new T.Group(); scene.add(root);

    /* materials */
    const shellMat = new T.ShaderMaterial({
      vertexShader: fresnelVS, fragmentShader: fresnelFS, vertexColors: true, transparent: true, depthWrite: false, side: T.FrontSide, blending: T.NormalBlending,
      uniforms: { uBase: { value: new T.Color(0x0d5e63) }, uRim: { value: new T.Color(0x8ff7ff) }, uBody: { value: .08 }, uPow: { value: 2.2 }, uExp: { value: 0 }, uLobes: { value: 0 }, uMode: { value: 0 }, uTime: { value: 0 } }
    });
    const backMat = shellMat.clone(); backMat.side = T.BackSide; backMat.uniforms = T.UniformsUtils.clone(shellMat.uniforms); backMat.uniforms.uBody.value = .03;
    const tissueMat = new T.MeshPhysicalMaterial({ envMapIntensity: .55, vertexColors: true, roughness: .52, metalness: 0, clearcoat: .35, clearcoatRoughness: .45, sheen: 1, sheenRoughness: .6, sheenColor: new T.Color(0xffc2c2), transparent: true, opacity: .97 });
    const bronchiMat = new T.MeshStandardMaterial({ envMapIntensity: .35, color: 0x3fb8aa, emissive: 0x0a7f75, emissiveIntensity: .3, roughness: .32, metalness: .15, transparent: true, opacity: .82 });
    const arteryMat = new T.MeshStandardMaterial({ envMapIntensity: .35, color: 0xd9643f, emissive: 0xff5a2a, emissiveIntensity: .7, roughness: .45, transparent: true, opacity: .85 });
    const veinMat = new T.MeshStandardMaterial({ envMapIntensity: .35, color: 0xc2456f, emissive: 0xd8336d, emissiveIntensity: .55, roughness: .45, transparent: true, opacity: .8 });
    const pArtMat = new T.MeshStandardMaterial({ envMapIntensity: .35, color: 0x4a74e8, emissive: 0x1d3fb0, emissiveIntensity: .45, roughness: .4, transparent: true, opacity: .9 });
    const pVeinMat = new T.MeshStandardMaterial({ envMapIntensity: .35, color: 0xe0483c, emissive: 0xb01e14, emissiveIntensity: .45, roughness: .4, transparent: true, opacity: .9 });
    const capMat = new T.LineBasicMaterial({ color: 0xff7f45, transparent: true, opacity: .27, blending: T.AdditiveBlending, depthWrite: false });
    const ringMat = new T.MeshStandardMaterial({ envMapIntensity: .35, color: 0x8fd9cc, emissive: 0x1d8f80, emissiveIntensity: .25, roughness: .35 });

    /* trachea */
    const trachea = new T.Group(); root.add(trachea);
    const tr = new Tubes(); tr.seg(T, new T.Vector3(0, 1.38, .05), new T.Vector3(0, .38, 0), .08, .076, 0, 24);
    const trMesh = new T.Mesh(tr.build(T), bronchiMat); trachea.add(trMesh);
    const ringGeo = new T.TorusGeometry(.086, .011, 8, 28); ringGeo.rotateX(Math.PI / 2);
    const rings = new T.InstancedMesh(ringGeo, ringMat, 14); const m4 = new T.Matrix4();
    for (let i = 0; i < 14; i++) { const y = 1.32 - i * .068; m4.makeTranslation(0, y, .05 * (y - .38)); rings.setMatrixAt(i, m4); }
    trachea.add(rings);

    /* lungs */
    const lungs = [];
    const bronchiMeshes = [], vesselMeshes = [], capLines = [];
    [-1, 1].forEach(side => {
      const right = side < 0;
      const geo = lungGeometry(T, side, narrow() ? { segW: 96, segH: 72 } : null), ud = geo.userData;
      const cx = right ? -.66 : .68, cy = -.22;
      const pivot = new T.Group(); pivot.position.set(cx, cy + ud.Hh, 0); root.add(pivot); // expand downward from apex
      const holder = new T.Group(); holder.position.set(0, -ud.Hh, 0); pivot.add(holder);
      const back = new T.Mesh(geo, backMat); back.renderOrder = 1;
      const shell = new T.Mesh(geo, shellMat); shell.renderOrder = 3;
      const tissue = new T.Mesh(geo, tissueMat); tissue.visible = false;
      holder.add(back, shell, tissue);

      // airway tree (in holder-local coordinates)
      const hil = new T.Vector3(-side * .2, .2, 0);              // hilum, local
      const carinaLocal = new T.Vector3(-cx, .38 - cy, 0);
      const bt = new Tubes();
      bt.seg(T, carinaLocal, hil, right ? .066 : .058, right ? .058 : .05, 0, 16); // primary bronchus
      const lines = [];
      const center = new T.Vector3(side * .08, -.08, 0), radii = new T.Vector3(ud.W * .95, ud.Hh * .9, ud.D * .9);
      // lobar bronchi: upper, middle (right) / lingula (left), lower
      [[new T.Vector3(side * .5, .95, .05), .3, .036, 4, 11], [new T.Vector3(side * .9, -.2, .55), .3, .032, 4, 17], [new T.Vector3(side * .3, -1, -.2), .5, .042, 5, 23]]
        .forEach(([d, l, r, md, sd]) => growTree(T, bt, null, { seed: sd + (right ? 0 : 50), start: hil, dir: d, len: l, radius: r, maxDepth: md, center, radii, vol: ud.vol, twigs: 0 }));
      const bMesh = new T.Mesh(bt.build(T), bronchiMat); bMesh.renderOrder = 2; holder.add(bMesh); bronchiMeshes.push(bMesh);

      // pulmonary arteries & veins (separate trees, separate meshes)
      const at = new Tubes(), vt = new Tubes();
      const trunkA = new T.Vector3(-cx + side * .12, .22 - cy, .24), trunkV = new T.Vector3(-cx + side * .14, -.1 - cy, -.18);
      const hilA = hil.clone().add(new T.Vector3(0, .05, .07)), hilV = hil.clone().add(new T.Vector3(0, -.08, -.06));
      void trunkA; void trunkV;
      [[new T.Vector3(side * .5, 1, .15), .32, .015, 5, 101], [new T.Vector3(side * 1, -.15, .5), .34, .014, 5, 103], [new T.Vector3(side * .35, -1, -.1), .52, .018, 6, 105]]
        .forEach(([d, l, r, md, sd]) => growTree(T, at, lines, { seed: sd + (right ? 0 : 50), start: hilA, dir: d, len: l, radius: r, maxDepth: md, center, radii, vol: ud.vol, twigs: 4 }));
      [[new T.Vector3(side * .45, .9, -.15), .3, .013, 5, 151], [new T.Vector3(side * 1, -.3, -.3), .32, .013, 5, 153], [new T.Vector3(side * .45, -1, -.3), .5, .016, 6, 155]]
        .forEach(([d, l, r, md, sd]) => growTree(T, vt, lines, { seed: sd + (right ? 0 : 50), start: hilV, dir: d, len: l, radius: r, maxDepth: md, center, radii, vol: ud.vol, twigs: 3 }));
      const aMesh = new T.Mesh(at.build(T), arteryMat), vMesh = new T.Mesh(vt.build(T), veinMat); aMesh.scale.setScalar(1); 
      aMesh.renderOrder = vMesh.renderOrder = 2; holder.add(aMesh, vMesh); vesselMeshes.push(aMesh, vMesh);
      capillaryNet(T, ud.vol, lines, right ? 777 : 888, narrow() ? 220 : 520, narrow() ? 80 : 200);
      const lg = new T.BufferGeometry(); lg.setAttribute("position", new T.Float32BufferAttribute(lines, 3));
      const cap = new T.LineSegments(lg, capMat); cap.renderOrder = 2; holder.add(cap); capLines.push(cap);

      lungs.push({ pivot, holder, shell, back, tissue, side, geo });
    });
    // connect main bronchi to carina visually (they are in holders, already start at carina)

    /* holographic platform */
    const plat = new T.Group(); plat.position.y = -1.5; root.add(plat);
    const glowTex = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d"); const gr = x.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, "rgba(120,255,230,.55)"); gr.addColorStop(.45, "rgba(40,200,190,.18)"); gr.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; })();
    const disc = new T.Mesh(new T.PlaneGeometry(3.2, 3.2), new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    disc.rotation.x = -Math.PI / 2; plat.add(disc);
    const ringA = new T.Mesh(new T.RingGeometry(1.05, 1.07, 128), new T.MeshBasicMaterial({ color: 0x7ff6e0, transparent: true, opacity: .7, side: T.DoubleSide, blending: T.AdditiveBlending, depthWrite: false }));
    ringA.rotation.x = -Math.PI / 2; plat.add(ringA);
    const ringB = new T.Mesh(new T.RingGeometry(1.3, 1.31, 128), ringA.material.clone()); ringB.material.opacity = .35; ringB.rotation.x = -Math.PI / 2; plat.add(ringB);
    const beam = new T.Mesh(new T.CylinderGeometry(.02, .35, .6, 32, 1, true), new T.MeshBasicMaterial({ color: 0x5ff0d6, transparent: true, opacity: .035, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
    beam.position.y = .3; plat.add(beam);

    /* air particles */
    const PN = narrow() ? 180 : 700, pp = new Float32Array(PN * 3), pr = rngFrom(5); const pseed = new Float32Array(PN);
    for (let i = 0; i < PN; i++) { const a = pr() * Math.PI * 2, r = .3 + pr() * 2.4; pp[i * 3] = Math.cos(a) * r; pp[i * 3 + 1] = -1.6 + pr() * 4; pp[i * 3 + 2] = Math.sin(a) * r * .7 - .4; pseed[i] = pr(); }
    const pg = new T.BufferGeometry(); pg.setAttribute("position", new T.BufferAttribute(pp, 3));
    const softTex = (r, g2, b, a) => { const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d"); const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, `rgba(${r},${g2},${b},${a})`); gr.addColorStop(.35, `rgba(${r},${g2},${b},${a * .45})`); gr.addColorStop(1, `rgba(${r},${g2},${b},0)`); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; };
    const dotTex = softTex(255, 255, 255, 1);
    const pts = new T.Points(pg, new T.PointsMaterial({ color: 0x9ffcff, map: dotTex, size: .05, sizeAttenuation: true, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false }));
    scene.add(pts);
    const BN = narrow() ? 18 : 36, bp = new Float32Array(BN * 3);
    for (let i = 0; i < BN; i++) { const near = i % 3 === 0; bp[i * 3] = (pr() - .5) * (near ? 5 : 14); bp[i * 3 + 1] = (pr() - .5) * (near ? 6 : 10); bp[i * 3 + 2] = near ? 2.6 + pr() * 1.2 : -4 - pr() * 4; }
    const bg2 = new T.BufferGeometry(); bg2.setAttribute("position", new T.BufferAttribute(bp, 3));
    const bokeh = new T.Points(bg2, new T.PointsMaterial({ color: 0xff9fd0, map: dotTex, size: .9, sizeAttenuation: true, transparent: true, opacity: .1, blending: T.AdditiveBlending, depthWrite: false }));
    scene.add(bokeh);
    /* soft breathing aura behind the lungs */
    const aura = new T.Sprite(new T.SpriteMaterial({ map: dotTex, color: 0xb24a90, transparent: true, opacity: .35, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
    aura.position.set(0, -.05, -1.6); aura.scale.setScalar(6.2); aura.renderOrder = -1; scene.add(aura);
    const AURA = { tissue: [0xa8407e, .32], ember: [0xff5a24, .36], holo: [0x1fbfae, .28], xray: [0x6f8aa8, .2], thermal: [0xff5a24, .3] };

    /* post-processing bloom (optional) */
    let composer = null, bloom = null;
    try {
      if (T.EffectComposer && T.UnrealBloomPass && !opts.noBloom && !narrow()) {
        composer = new T.EffectComposer(renderer);
        composer.addPass(new T.RenderPass(scene, camera));
        bloom = new T.UnrealBloomPass(new T.Vector2(512, 512), .38, .5, .42); composer.addPass(bloom);
      }
    } catch (e) { composer = null; }

    /* camera orbit (custom, no external controls) */
    const orbit = { theta: 0, phi: Math.PI / 2, dist: 8.4, tTheta: 0, tPhi: Math.PI / 2, tDist: 8.4, target: new T.Vector3(0, -.05, 0) };
    const H = [], on = (t, f, o) => H.push([t, f, o]); let drag = null; const pointers = new Map(); let pinch0 = null;
    const releaseWatchers = new Map();
    let allowPanY = false;
    function releasePointer(id) {
      pointers.delete(id);
      if (pointers.size < 2) pinch0 = null;
      if (!pointers.size) drag = null;
      const finish = releaseWatchers.get(id);
      if (!finish) return;
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      releaseWatchers.delete(id);
    }
    function watchRelease(id) {
      if (releaseWatchers.has(id)) return;
      const finish = e => { if (e.pointerId === id) releasePointer(id); };
      releaseWatchers.set(id, finish);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);
    }
    on("pointerdown", e => {
      if (!allowPanY) {
        e.preventDefault();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (_) {}
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      watchRelease(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, axis: null };
      if (!allowPanY) state.userMoved = true;
    });
    on("pointermove", e => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        if (!allowPanY) e.preventDefault();
        const [a, b] = [...pointers.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) orbit.tDist = Math.min(12, Math.max(3.2, orbit.tDist * pinch0 / d)); pinch0 = d; return;
      }
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (allowPanY && !drag.axis) {
        if (Math.hypot(dx, dy) < 10) return;
        drag.axis = Math.abs(dx) > Math.abs(dy) ? "turn" : "scroll";
        if (drag.axis === "scroll") return;
        const cap = e.target && e.currentTarget.contains(e.target) ? e.target : e.currentTarget;
        try { cap.setPointerCapture(e.pointerId); } catch (_) {}
      }
      if (allowPanY && drag.axis === "scroll") return;
      e.preventDefault();
      drag.x = e.clientX; drag.y = e.clientY;
      state.userMoved = true;
      orbit.tTheta -= dx * .008; orbit.tPhi = Math.min(2.6, Math.max(.5, orbit.tPhi - dy * .006));
    }, { passive: false });
    let lastTap = 0, tap0 = null;
    on("pointerdown", e => { tap0 = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    on("pointerup", e => {
      if (!tap0 || Math.hypot(e.clientX - tap0.x, e.clientY - tap0.y) > 12 || performance.now() - tap0.t > 300) return;
      const t = performance.now(); if (t - lastTap < 350) { view(orbit.tDist > 6.5 ? "close" : "reset"); lastTap = 0; } else lastTap = t;
    });
    const up = e => releasePointer(e.pointerId);
    /* A child canvas already holds the touch. Its lostpointercapture bubbles when
       capture moves, and that handoff is not a lifted finger. */
    const lost = e => { if (e.target === e.currentTarget) releasePointer(e.pointerId); };
    on("pointerup", up); on("pointercancel", up); on("lostpointercapture", lost);
    /* A sideways drag turns the lungs. A vertical swipe or wheel keeps scrolling the page. */
    on("touchmove", e => e.preventDefault(), { passive: false });
    on("wheel", e => {
      if (allowPanY && !e.ctrlKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) return;
      e.preventDefault();
      orbit.tDist = Math.min(12, Math.max(3.2, orbit.tDist * (1 + Math.sign(e.deltaY || e.deltaX) * .08)));
    }, { passive: false });
    on("keydown", e => { const k = { ArrowLeft: [.12, 0], ArrowRight: [-.12, 0], ArrowUp: [0, -.08], ArrowDown: [0, .08] }[e.key]; if (k) { e.preventDefault(); orbit.tTheta += k[0]; orbit.tPhi = Math.min(2.6, Math.max(.5, orbit.tPhi + k[1])); state.userMoved = true; } if (e.key === "+" || e.key === "=") orbit.tDist = Math.max(3.2, orbit.tDist * .9); if (e.key === "-") orbit.tDist = Math.min(12, orbit.tDist * 1.1); });
    let bound = null;   // the element that takes drags, pinches and keys (the canvas, or a page area over it)
    function bindControls(x, panY) { // panY: vertical swipes keep scrolling the page, sideways ones turn the lungs
      if (bound) { H.forEach(([t, f, o]) => bound.removeEventListener(t, f, o)); bound.style.touchAction = ""; }
      allowPanY = !!panY;
      bound = x || null; if (!bound) return;
      const action = allowPanY ? "pan-y" : "none";
      bound.style.touchAction = action;
      renderer.domElement.style.touchAction = action;
      H.forEach(([t, f, o]) => { if (!(allowPanY && t === "touchmove")) bound.addEventListener(t, f, o); }); }
    bindControls(renderer.domElement);

    /* sizing */
    function resize() {
      const w = host.clientWidth || 1, h = host.clientHeight || 1;
      renderer.setPixelRatio(Math.min(narrow() ? 1.25 : 2, window.devicePixelRatio || 1));
      renderer.setSize(w, h, false); camera.aspect = w / h; state.W = w; state.H = h;
      // fit: keep the lungs framed on tall phones
      camera.fov = w / h < .8 ? 44 : 30; camera.updateProjectionMatrix();
      if (composer) composer.setSize(w, h);
    }
    const ro = new ResizeObserver(resize); ro.observe(host); resize();

    /* modes & layers */
    const MODES = { holo: 0, xray: 1, tissue: 2, thermal: 3, ember: 4 };
    function setMode(m) {
      if (!(m in MODES)) return; state.mode = m;
      const holoish = m !== "tissue";
      lungs.forEach(L => { L.shell.visible = L.back.visible = holoish; L.tissue.visible = !holoish; });
      [shellMat, backMat].forEach(mm => { mm.uniforms.uMode.value = MODES[m]; });
      if (m === "holo") { shellMat.uniforms.uBase.value.set(0x0d5e63); shellMat.uniforms.uRim.value.set(0x8ff7ff); shellMat.uniforms.uBody.value = .08; bronchiMat.color.set(0x3fb8aa); bronchiMat.emissive.set(0x0a7f75); capMat.opacity = .27; }
      if (m === "xray") { shellMat.uniforms.uBase.value.set(0x1a2633); shellMat.uniforms.uRim.value.set(0xcfe2f2); shellMat.uniforms.uBody.value = .05; bronchiMat.color.set(0xb8c8d6); bronchiMat.emissive.set(0x3a5468); capMat.opacity = .12; }
      if (m === "thermal") { capMat.opacity = .25; }
      if (m === "tissue") { bronchiMat.color.set(0xd8b2a6); bronchiMat.emissive.set(0x000000); capMat.opacity = 0; }
      const em = m === "ember";
      pArtMat.color.set(em ? 0x5a3a8a : m === "xray" ? 0x8aa4c8 : 0x4a74e8); pArtMat.emissive.set(em ? 0x200c38 : m === "tissue" ? 0x000000 : 0x1d3fb0);
      pVeinMat.color.set(em ? 0xd2502a : m === "xray" ? 0xc8a4a4 : 0xe0483c); pVeinMat.emissive.set(em ? 0x5a1206 : m === "tissue" ? 0x000000 : 0xb01e14);
      if (em) { bronchiMat.color.set(0x9a2a1a); bronchiMat.emissive.set(0x5a0e04); capMat.opacity = .22; }
      bronchiMat.envMapIntensity = ringMat.envMapIntensity = em ? .06 : .35;
      ringMat.color.set(em ? 0xb0503a : 0x8fd9cc); ringMat.emissive.set(em ? 0x3a0c04 : 0x1d8f80);
      plat.visible = !em && m !== "tissue";
      pts.material.color.set(em ? 0xffb080 : m === "tissue" ? 0xffc9e6 : 0x9ffcff); pts.material.opacity = m === "tissue" ? .38 : .55;
      bokeh.material.color.set(em ? 0xff9a60 : m === "tissue" ? 0xff9fd0 : 0x7ff6e0);
      aura.material.color.set(AURA[m][0]); state.auraO = AURA[m][1];
      under.color.set(em ? 0xff6a30 : 0x2bd9c0);
      const tis = m === "tissue";
      scene.fog.color.set(em ? 0x120403 : tis ? 0x150d1c : 0x03141a);
      hemi.color.set(tis ? 0xfff1ec : 0x9fe8ff); hemi.groundColor.set(tis ? 0x2a1420 : 0x0b1b22);
      rim.color.set(tis ? 0xffc6d4 : em ? 0xff8a5a : 0x6ff3d2);
      if (tis) under.color.set(0xff9a8a);
      // tissue: a studio light like a medical illustration, warm key from the upper left, soft fill, pink rim
      hemi.intensity = tis ? .3 : .7; key.intensity = tis ? 2.1 : 1.4; key.color.set(tis ? 0xfff0e6 : 0xffffff); key.position.set(tis ? -2.6 : -2, tis ? 3.6 : 3, 4);
      rim.intensity = tis ? 1.9 : 1.2; fill.intensity = tis ? .55 : 0;
      tissueMat.sheen = tis ? .22 : 1; tissueMat.sheenColor.set(0xd0606e); tissueMat.envMapIntensity = .22; tissueMat.roughness = .46; tissueMat.clearcoat = .3; tissueMat.clearcoatRoughness = .3;
      backMat.uniforms.uBase.value.copy(shellMat.uniforms.uBase.value); backMat.uniforms.uRim.value.copy(shellMat.uniforms.uRim.value);
      applyLayers();
    }
    function applyLayers() {
      const L = state.layers, tissue = state.mode === "tissue";
      bronchiMeshes.forEach(m => m.visible = L.bronchi && !tissue);
      vesselMeshes.forEach(m => m.visible = L.vessels && !tissue);
      capLines.forEach(m => m.visible = L.vessels && !tissue);
      rings.visible = L.rings;
      shellMat.uniforms.uLobes.value = backMat.uniforms.uLobes.value = L.lobes ? 1 : 0;
      if (tissue) { const see = !!L.see; tissueMat.transparent = see; tissueMat.depthWrite = !see; tissueMat.opacity = see ? (real ? .72 : .55) : 1; tissueMat.needsUpdate = true; bronchiMeshes.forEach(m => m.visible = L.bronchi); vesselMeshes.forEach(m => m.visible = L.vessels); }
      if (real) {
        real.air.forEach(m => m.visible = L.bronchi); real.ves.forEach(m => m.visible = L.vessels);
        real.lobes.forEach(o => { o.shell.visible = o.back.visible = !tissue; o.tissue.visible = tissue; });
        trachea.visible = false;
      } else trachea.visible = true;
    }
    function setLayer(name, on) { if (name in state.layers) { state.layers[name] = !!on; applyLayers(); } }
    function view(v) {
      if (v === "front") { orbit.tTheta = 0; orbit.tPhi = Math.PI / 2; orbit.tDist = 8.4; }
      if (v === "side") { orbit.tTheta = Math.PI / 2; orbit.tPhi = 1.5; orbit.tDist = 8.4; }
      if (v === "back") { orbit.tTheta = Math.PI; orbit.tPhi = 1.5; orbit.tDist = 8.4; }
      if (v === "close") { orbit.tDist = 5.8; orbit.tPhi = 1.53; }
      if (v === "reset") { orbit.tTheta = 0; orbit.tPhi = Math.PI / 2; orbit.tDist = camera.aspect < .8 ? 9.4 : 8.4; state.userMoved = false; return; }
      if (v === "fit") { orbit.tDist = camera.aspect < .8 ? 9.4 : 8.4; orbit.tPhi = Math.PI / 2; }
      state.userMoved = v !== "fit" ? true : state.userMoved;
    }

    /* local model import (GLB/glTF) — never uploaded */
    let real = null;
    const LOBE_ID = { lobe_RU: 0, lobe_LU: 0, lobe_RM: 1, lobe_RL: 2, lobe_LL: 2 };
    function adoptAnatomy(mdl) {
      const found = { lobes: [], air: [], ves: [], morph: [] };
      const list = []; mdl.traverse(o => { if (o.isMesh) list.push(o); });
      if (!list.some(o => o.name in LOBE_ID)) return null;
      list.forEach(o => {
        const g = o.geometry, d = g.morphAttributes && g.morphAttributes.position && g.morphAttributes.position[0];
        if (o.name in LOBE_ID) {
          const n = g.attributes.position.count, lobe = new T.BufferAttribute(new Float32Array(n).fill(LOBE_ID[o.name]), 1);
          const sg = new T.BufferGeometry(); sg.setIndex(g.index);
          ["position", "normal", "color"].forEach(a => g.attributes[a] && sg.setAttribute(a, g.attributes[a]));
          sg.setAttribute("lobe", lobe);
          if (g.attributes.color) { const c = g.attributes.color, pk = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { const m = c.getX(i); const q = Math.pow(m, 1.5); pk[i * 3] = .80 * q; pk[i * 3 + 1] = .27 * q; pk[i * 3 + 2] = .31 * q; } g.setAttribute("color", new T.BufferAttribute(pk, 3)); } sg.setAttribute("inhaleD", d || new T.BufferAttribute(new Float32Array(n * 3), 3));
          const back = new T.Mesh(sg, backMat); back.renderOrder = 1;
          const shell = new T.Mesh(sg, shellMat); shell.renderOrder = 3;
          o.material = tissueMat; o.renderOrder = 4; o.visible = false;
          o.parent.add(back, shell);
          found.lobes.push({ shell, back, tissue: o }); found.morph.push(o);
        } else {
          const air = o.name === "trachea" || o.name === "bronchi";
          o.material = air ? bronchiMat : o.name === "artery" ? pArtMat : pVeinMat; o.renderOrder = 2;
          (air ? found.air : found.ves).push(o); found.morph.push(o);
        }
      });
      return found;
    }
    function mountGltf(gltf, name) {
      if (state.model) { root.remove(state.model); }
      real = adoptAnatomy(gltf.scene);
      const mdl = gltf.scene; const box = new T.Box3().setFromObject(mdl), size = box.getSize(new T.Vector3()), c = box.getCenter(new T.Vector3());
      const s = (real ? 3.05 : 2.6) / Math.max(size.x, size.y, size.z || 1); mdl.scale.setScalar(s); mdl.position.copy(c.multiplyScalar(-s)); mdl.position.y += real ? .02 : .1;
      const wrap = new T.Group(); wrap.add(mdl); root.add(wrap); state.model = wrap;
      lungs.forEach(L => L.pivot.visible = false); state.source = (real ? "anatomy:" : "local:") + name; applyLayers();
      let tris = 0; mdl.traverse(o => { if (o.isMesh) { tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
      return { name, triangles: Math.round(tris), source: state.source };
    }
    /* Parses only after GlbGuard accepts the bytes. External http(s) URIs never load. */
    function loadArrayBuffer(buf, name) {
      return new Promise((resolve, reject) => {
        if (!g.GlbGuard) return reject(new Error("GlbGuard required"));
        const verdict = g.GlbGuard.inspect(buf);
        if (!verdict.ok) {
          const err = new Error("external-url-refused");
          err.verdict = verdict;
          return reject(err);
        }
        if (!T.GLTFLoader) return reject(new Error("GLTFLoader unavailable"));
        new T.GLTFLoader().parse(buf, "", gltf => {
          try { resolve(mountGltf(gltf, name || "lungs.glb")); }
          catch (e) { reject(e); }
        }, err => reject(err));
      });
    }
    function loadLocalModel(file) {
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onerror = () => reject(r.error);
        r.onload = () => loadArrayBuffer(r.result, file && file.name).then(resolve, reject);
        r.readAsArrayBuffer(file);
      });
    }
    function clearModel() { if (state.model) root.remove(state.model); state.model = null; real = null; trachea.visible = true; lungs.forEach(L => L.pivot.visible = true); state.source = "procedural"; }

    /* animation loop */
    let last = performance.now(), frames = 0, fpsT = last, raf = 0, disposed = false, paused = false;
    const clock0 = performance.now();
    function tick(now) {
      if (disposed || paused) { raf = 0; return; }
      raf = requestAnimationFrame(tick);
      const dt = Math.min(.1, (now - last) / 1000); last = now; frames++;
      if (now - fpsT > 1000) { state.fps = Math.round(frames * 1000 / (now - fpsT)); frames = 0; fpsT = now; }
      renderer.info.reset();
      const t = (now - clock0) / 1000;
      state.shown += (state.exp - state.shown) * (state.reduced ? 1 : Math.min(1, dt * 7));
      const e = state.shown * state.shown * (3 - 2 * state.shown);
      // breathing deformation: lungs expand mostly downward (diaphragm) and outward
      lungs.forEach(L => { L.pivot.scale.set(1 + .055 * e, 1 + .085 * e, 1 + .06 * e); });
      if (real) real.morph.forEach(o => { if (o.morphTargetInfluences) o.morphTargetInfluences[0] = e; });
      else if (state.model) state.model.scale.setScalar(1 + .05 * e);
      shellMat.uniforms.uExp.value = backMat.uniforms.uExp.value = e;
      shellMat.uniforms.uTime.value = t;
      bronchiMat.emissiveIntensity = (state.mode === "holo" ? .22 : .15) + .25 * e;
      arteryMat.emissiveIntensity = .55 + .35 * e;
      under.intensity = 1 + .8 * e;
      pArtMat.emissiveIntensity = pVeinMat.emissiveIntensity = (state.mode === "ember" ? .3 : .35) + .3 * e;
      ringA.scale.setScalar(1 + .04 * e); ringA.material.opacity = .55 + .35 * e;
      aura.scale.setScalar(6.2 * (1 + .14 * e)); aura.material.opacity = (state.auraO || .3) * (.7 + .5 * e);
      if (!state.reduced) {
        const pos = pg.attributes.position.array, dir = state.flow || 0;
        for (let i = 0; i < PN; i++) {
          const j = i * 3, x = pos[j], y = pos[j + 1] - .1, z = pos[j + 2] + .4, r = Math.hypot(x, y, z) || 1;
          const v = (-dir * .55 + .02) * dt * (.4 + pseed[i]);           // inhale: drawn in, exhale: released out
          pos[j] += x / r * v; pos[j + 1] += y / r * v + .03 * dt; pos[j + 2] += z / r * v * .6;
          if (r < .55 && dir > 0) { const k = (2.6 + pseed[i] * .4) / r; pos[j] = x * k; pos[j + 1] = y * k + .1; pos[j + 2] = z * k * .7 - .4; }
          if (r > 3.3) { const k = (.7 + pseed[i] * .3) / r; pos[j] = x * k; pos[j + 1] = y * k + .1; pos[j + 2] = z * k - .4; }
        }
        pg.attributes.position.needsUpdate = true;
        bokeh.rotation.z = Math.sin(t * .05) * .08; bokeh.position.y = Math.sin(t * .11) * .15;
        if (state.sway && !state.userMoved) orbit.tTheta = Math.sin(t * .18) * .32;
      }
      const k = state.reduced ? 1 : Math.min(1, dt * 5);
      orbit.theta += (orbit.tTheta - orbit.theta) * k; orbit.phi += (orbit.tPhi - orbit.phi) * k; orbit.dist += (orbit.tDist - orbit.dist) * k;
      const cd = orbit.dist * (1 - .035 * e);                       // the camera leans in a touch on each inhale
      camera.position.set(orbit.target.x + cd * Math.sin(orbit.phi) * Math.sin(orbit.theta), orbit.target.y + cd * Math.cos(orbit.phi), orbit.target.z + cd * Math.sin(orbit.phi) * Math.cos(orbit.theta));
      state.fyC += (state.fy - state.fyC) * (state.reduced ? 1 : Math.min(1, dt * 3));
      if (state.W) camera.setViewOffset(state.W, state.H, 0, (.5 - state.fyC) * state.H, state.W, state.H);
      camera.lookAt(orbit.target);
      if (composer) { bloom.strength = .32 + .18 * e; composer.render(dt); } else renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(tick);

    setMode("holo");
    const gl = renderer.getContext();
    const tri = m => (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    const anatomy = {
      lungVertices: lungs.map(L => L.geo.attributes.position.count),
      lobes: lungs.map(L => [...new Set(L.geo.attributes.lobe.array)].sort()),
      widths: lungs.map(L => { L.geo.computeBoundingBox(); const b = L.geo.boundingBox; return +(b.max.x - b.min.x).toFixed(3); }),
      heights: lungs.map(L => +(L.geo.boundingBox.max.y - L.geo.boundingBox.min.y).toFixed(3)),
      bronchiTriangles: Math.round(bronchiMeshes.reduce((a, m) => a + tri(m), 0) + tri(trMesh)),
      vesselTriangles: Math.round(vesselMeshes.reduce((a, m) => a + tri(m), 0)),
      separateVesselMeshes: vesselMeshes.length, capillarySegments: capLines.reduce((a, l) => a + l.geometry.attributes.position.count / 2, 0),
      cartilageRings: rings.count
    };
    return {
      kind: "webgl",
      setExpansion(e, flow) { state.exp = Math.min(1, Math.max(0, +e || 0)); state.flow = flow || 0; },
      pause() { if (paused) return; paused = true; cancelAnimationFrame(raf); raf = 0; state.fps = 0; },
      resume() { if (disposed || !paused) return; paused = false; last = performance.now(); if (!raf) raf = requestAnimationFrame(tick); },
      setMode, setLayer, view, loadLocalModel, loadArrayBuffer, clearModel,
      bindControls,
      frame(fy, frac, snap) { state.fy = Math.min(1.6, Math.max(-.6, Number.isFinite(+fy) ? +fy : .5)); if (snap) state.fyC = state.fy; if (frac) orbit.tDist = Math.min(16, Math.max(3.2, 3.3 / (frac * 2 * Math.tan(camera.fov * Math.PI / 360)))); },
      setSway(on) { state.sway = !!on; if (on) state.userMoved = false; },
      setReducedMotion(on) { state.reduced = !!on; },
      stats() { const i = renderer.info.render; return { kind: "webgl", webgl2: renderer.capabilities.isWebGL2, renderer: (gl.getParameter(gl.VERSION) || "") + "", triangles: i.triangles, calls: i.calls, fps: state.fps, mode: state.mode, layers: { ...state.layers }, source: state.source, bloom: !!composer, expansion: state.exp, anatomy, visible: { bronchi: bronchiMeshes[0].visible, vessels: vesselMeshes[0].visible, rings: rings.visible, tissue: lungs[0].tissue.visible, model: !!state.model }, camera: { theta: +orbit.theta.toFixed(3), targetTheta: +orbit.tTheta.toFixed(3), dist: +orbit.dist.toFixed(2) }, pointers: pointers.size, lungScale: lungs[0].pivot.scale.y, paused }; },
      dispose() {
        disposed = true; cancelAnimationFrame(raf); ro.disconnect();
        releaseWatchers.forEach(finish => { window.removeEventListener("pointerup", finish); window.removeEventListener("pointercancel", finish); });
        releaseWatchers.clear(); pointers.clear();
        renderer.dispose(); host.removeChild(renderer.domElement);
      }
    };
  }

  /* ---------- 2D fallback (clearly not 3D) ---------- */
  function createFallback(host, state) {
    const c = document.createElement("canvas"); c.className = "fallback2d"; host.appendChild(c);
    c.setAttribute("aria-label", "תצוגת גיבוי דו־ממדית. WebGL לא זמין במכשיר הזה");
    const x = c.getContext("2d"); let raf = 0, paused = false;
    function draw() {
      if (paused) { raf = 0; return; }
      raf = requestAnimationFrame(draw);
      const w = c.width = host.clientWidth * (devicePixelRatio || 1), h = c.height = host.clientHeight * (devicePixelRatio || 1);
      x.clearRect(0, 0, w, h); const s = Math.min(w, h) / 600, e = state.exp;
      x.save(); x.translate(w / 2, h / 2); x.scale(s * (1 + .05 * e), s * (1 + .08 * e));
      for (const m of [-1, 1]) { x.beginPath(); x.ellipse(m * 110, 40, 95, 190, m * .12, 0, Math.PI * 2); x.fillStyle = "rgba(120,240,220,.18)"; x.strokeStyle = "rgba(150,255,240,.8)"; x.lineWidth = 3; x.fill(); x.stroke(); }
      x.strokeStyle = "rgba(150,255,240,.7)"; x.lineWidth = 14; x.beginPath(); x.moveTo(0, -240); x.lineTo(0, -120); x.stroke();
      x.restore();
      x.fillStyle = "#cfe"; x.font = `${14 * (devicePixelRatio || 1)}px sans-serif`; x.textAlign = "center"; x.fillText("תצוגת גיבוי דו־ממדית (לא WebGL)", w / 2, h - 20 * (devicePixelRatio || 1));
    }
    raf = requestAnimationFrame(draw);
    return {
      kind: "canvas2d",
      setExpansion(e) { state.exp = Math.min(1, Math.max(0, +e || 0)); },
      pause() { paused = true; cancelAnimationFrame(raf); raf = 0; },
      resume() { if (!paused) return; paused = false; if (!raf) raf = requestAnimationFrame(draw); },
      setMode() {}, setLayer() {}, view() {}, setSway() {}, setReducedMotion() {}, clearModel() {},
      loadLocalModel() { return Promise.reject(new Error("WebGL לא זמין")); },
      loadArrayBuffer() { return Promise.reject(new Error("WebGL לא זמין")); },
      stats() { return { kind: "canvas2d", webgl2: false, triangles: 0, fps: 0, source: "fallback", expansion: state.exp }; },
      dispose() { cancelAnimationFrame(raf); host.removeChild(c); }
    };
  }

  g.LivingLungs3D = { createLungScene, webglAvailable };
})(typeof window !== "undefined" ? window : globalThis);
