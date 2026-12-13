/* Claude Duet v10 — sculptural living lungs.
 * Five separate lobe solids (right upper, middle, lower; left upper with a
 * cardiac notch and left lower), cut on the real fissure planes so the
 * gaps are geometry, not a stripe painted on one deformed sphere.
 * Trachea rings, glowing bronchi, a diaphragm that drops on inhale,
 * and a little drift of air. Illustration only — not a scan.
 * Sharp on a phone: antialias stays on, pixel ratio caps at 2, field of
 * view stays put and the camera steps back to frame a tall card.
 */
(function (g) {
  "use strict";

  var FOV = 32;

  function webglAvailable() {
    try {
      var c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
    } catch (e) { return false; }
  }

  function hash3(x, y, z) {
    var h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  function vnoise(x, y, z) {
    var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    var xf = x - xi, yf = y - yi, zf = z - zi;
    var s = function (t) { return t * t * (3 - 2 * t); };
    var u = s(xf), v = s(yf), w = s(zf);
    var L = function (a, b, t) { return a + (b - a) * t; };
    var c = function (i, j, k) { return hash3(xi + i, yi + j, zi + k); };
    return L(L(L(c(0, 0, 0), c(1, 0, 0), u), L(c(0, 1, 0), c(1, 1, 0), u), v), L(L(c(0, 0, 1), c(1, 0, 1), u), L(c(0, 1, 1), c(1, 1, 1), u), v), w);
  }
  function fbm(x, y, z) {
    return vnoise(x, y, z) * 0.55 + vnoise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3, z * 4.3) * 0.15;
  }
  function smooth(a, b, x) {
    var t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  /* One lung shell, then sliced into lobe solids. side -1 = patient's right. */
  function lungGeometry(T, side) {
    var right = side < 0;
    var W = right ? 0.74 : 0.66, Hh = right ? 1.05 : 1.14, D = 0.58;
    var geo = new T.SphereGeometry(1, 96, 80);
    var p = geo.attributes.position, n = p.count;
    var colors = new Float32Array(n * 3), lobe = new Float32Array(n);
    var v = new T.Vector3();
    var medial = -side;
    for (var i = 0; i < n; i++) {
      v.fromBufferAttribute(p, i);
      var x = v.x, y = v.y, z = v.z;
      var t = (1 - y) / 2;
      var rh = Math.hypot(x, z) || 1e-6, dx = x / rh, dz = z / rh;
      var TB = 0.84;
      var R, Y;
      if (t <= TB) {
        var u = t / TB;
        var apex = Math.sqrt(Math.max(0, 1 - Math.pow(Math.max(0, 0.18 - u) / 0.18, 2)));
        R = (0.28 + 0.72 * Math.pow(u, 0.42)) * apex;
        Y = Hh * (1 - 2 * u);
      } else {
        var u2 = (t - TB) / (1 - TB);
        R = (1 - u2) * (1 - 0.06 * u2);
        Y = -Hh + Hh * 0.28 * Math.sin(u2 * Math.PI / 2);
      }
      var X = dx * R * W, Z = dz * R * D;
      X += medial * 0.18 * W * Math.pow(1 - Math.min(1, t / TB), 2);
      var lat = Math.max(0, -dx * medial);
      if (t > 0.42) Y -= Hh * 0.22 * lat * smooth(0.42, 1, t);
      if (dx * medial > -0.15) {
        var hi = Math.exp(-Math.pow((t - 0.62) / 0.2, 2)) * smooth(-0.15, 0.55, dx * medial);
        X -= medial * (right ? 0.12 : 0.08) * W * hi;
      }
      var mf = smooth(-0.1, 0.65, dx * medial);
      X *= 1 - (0.42 - 0.08 * Math.min(1, t * 1.3)) * mf;
      if (dz < 0) {
        Z *= 1.12;
        if (t > 0.52 && t <= TB) Y -= 0.18 * Hh * (-dz) * (t - 0.52) / 0.32;
      }
      if (dx * medial < 0) X *= 1 + 0.16 * Math.sin(Math.PI * Math.min(1, t / TB)) * (-dx * medial);
      if (!right && dx * medial > 0) {
        var bump = Math.exp(-Math.pow((t - 0.56) / 0.18, 2)) * (0.35 + 0.65 * smooth(-0.35, 0.85, dz));
        X += -medial * 0.78 * W * bump;
        Z -= 0.08 * bump;
        Y -= 0.05 * Hh * bump;
      }
      var nz = fbm(X * 3.2 + side * 7, Y * 3.2, Z * 3.2) - 0.5;
      var lobule = fbm(X * 11 + 2, Y * 11, Z * 11) - 0.5;
      var r = Math.hypot(X, Z) + 1e-6;
      var disp = (nz * 0.045 + lobule * 0.028) * Math.min(1, R * 3);
      X += (X / r) * disp;
      Z += (Z / r) * disp;
      p.setXYZ(i, X, Y, Z);

      var oblique = (Y / Hh) * 0.78 + (Z / D) * 0.62 + 0.18;
      var horiz = (Y / Hh) - 0.02;
      var id = right ? (oblique < 0 ? 2 : horiz > 0 ? 0 : 1) : (oblique < 0 ? 2 : 0);
      lobe[i] = id;
      var m = fbm(X * 8, Y * 8, Z * 8);
      var cr = 0.86 + 0.1 * m, cg = 0.34 + 0.08 * m, cb = 0.32 + 0.06 * m;
      if (id === 1) { cr = 0.94; cg = 0.4; cb = 0.42; }
      if (id === 2) { cr *= 0.86; cg *= 0.82; cb *= 0.84; }
      var post = smooth(0.25, -0.85, Z / D);
      cr *= 1 - 0.16 * post; cg *= 1 - 0.2 * post; cb *= 1 - 0.12 * post;
      colors[i * 3] = Math.pow(cr, 2.2);
      colors[i * 3 + 1] = Math.pow(cg, 2.2);
      colors[i * 3 + 2] = Math.pow(cb, 2.2);
    }
    geo.setAttribute("color", new T.BufferAttribute(colors, 3));
    geo.setAttribute("lobe", new T.BufferAttribute(lobe, 1));
    geo.computeVertexNormals();
    geo.userData = { W: W, Hh: Hh, D: D };
    return geo;
  }

  function projectOblique(v, Hh, D, wantPositive) {
    var ay = 0.78 / Hh, az = 0.62 / D;
    var len = Math.hypot(ay, az) || 1;
    var ny = ay / len, nz = az / len;
    var plane = -0.18 / len;
    var dist = ny * v.y + nz * v.z - plane;
    var positive = dist >= 0;
    if (wantPositive === positive) return false;
    v.y -= ny * dist;
    v.z -= nz * dist;
    return true;
  }
  function projectHoriz(v, Hh, wantAbove) {
    var yPlane = 0.02 * Hh;
    if (wantAbove && v.y < yPlane) { v.y = yPlane; return true; }
    if (!wantAbove && v.y > yPlane) { v.y = yPlane; return true; }
    return false;
  }
  function nearOblique(v, Hh, D) {
    var ay = 0.78 / Hh, az = 0.62 / D;
    var len = Math.hypot(ay, az) || 1;
    var dist = (ay / len) * v.y + (az / len) * v.z + 0.18 / len;
    return Math.abs(dist) < 0.045;
  }
  function snapOblique(v, Hh, D) {
    var ay = 0.78 / Hh, az = 0.62 / D;
    var len = Math.hypot(ay, az) || 1;
    var ny = ay / len, nz = az / len;
    var dist = ny * v.y + nz * v.z + 0.18 / len;
    if (Math.abs(dist) > 0.055) return false;
    v.y -= ny * dist;
    v.z -= nz * dist;
    return true;
  }
  function snapHoriz(v, Hh) {
    var yPlane = 0.02 * Hh;
    if (Math.abs(v.y - yPlane) > 0.05) return false;
    v.y = yPlane;
    return true;
  }
  function separateCap(v, Hh, D, sign) {
    var ay = 0.78 / Hh, az = 0.62 / D;
    var len = Math.hypot(ay, az) || 1;
    var ny = ay / len, nz = az / len;
    var dist = ny * v.y + nz * v.z + 0.18 / len;
    if (Math.abs(dist) > 0.028) return false;
    v.y += ny * 0.04 * sign;
    v.z += nz * 0.04 * sign;
    return true;
  }

  function constraintsFor(side, lobeId, Hh, D) {
    var right = side < 0;
    var list = [];
    if (right && lobeId === 0) {
      list.push(function (v) { return projectOblique(v, Hh, D, true); });
      list.push(function (v) { return projectHoriz(v, Hh, true); });
    } else if (right && lobeId === 1) {
      list.push(function (v) { return projectOblique(v, Hh, D, true); });
      list.push(function (v) { return projectHoriz(v, Hh, false); });
    } else if (lobeId === 2) {
      list.push(function (v) { return projectOblique(v, Hh, D, false); });
    } else {
      list.push(function (v) { return projectOblique(v, Hh, D, true); });
    }
    return list;
  }

  function extractLobe(T, src, side, lobeId) {
    var Hh = src.userData.Hh, D = src.userData.D;
    var pos = src.attributes.position;
    var col = src.attributes.color;
    var lobe = src.attributes.lobe;
    var index = src.index;
    var rules = constraintsFor(side, lobeId, Hh, D);
    var map = new Map();
    var positions = [], colors = [], creases = [], indices = [];
    function vid(i) {
      if (map.has(i)) return map.get(i);
      var v = new T.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i));
      var crease = 0;
      if (lobe.getX(i) !== lobeId) {
        for (var k = 0; k < rules.length; k++) rules[k](v);
        crease = 0.85;
      }
      if (snapOblique(v, Hh, D)) crease = Math.max(crease, 0.75);
      if (side < 0 && lobeId !== 2 && snapHoriz(v, Hh)) crease = Math.max(crease, 0.75);
      separateCap(v, Hh, D, lobeId === 2 ? -1 : 1);
      var ni = positions.length / 3;
      map.set(i, ni);
      positions.push(v.x, v.y, v.z);
      colors.push(col.getX(i), col.getY(i), col.getZ(i)); // aColor
      creases.push(crease);
      return ni;
    }
    function span(i, j) {
      var dx = positions[i * 3] - positions[j * 3];
      var dy = positions[i * 3 + 1] - positions[j * 3 + 1];
      var dz = positions[i * 3 + 2] - positions[j * 3 + 2];
      return Math.hypot(dx, dy, dz);
    }
    for (var t = 0; t < index.count; t += 3) {
      var a = index.getX(t), b = index.getX(t + 1), c = index.getX(t + 2);
      var foreign = (lobe.getX(a) !== lobeId) + (lobe.getX(b) !== lobeId) + (lobe.getX(c) !== lobeId);
      if (foreign === 3) continue;
      var ia = vid(a), ib = vid(b), ic = vid(c);
      if (span(ia, ib) > 0.16 || span(ib, ic) > 0.16 || span(ia, ic) > 0.16) continue;
      indices.push(ia, ib, ic);
    }
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute("aColor", new T.Float32BufferAttribute(colors, 3));
    geo.setAttribute("crease", new T.Float32BufferAttribute(creases, 1));
    geo.setIndex(indices);
    var p = geo.attributes.position;
    var cx = 0, cy = 0, cz = 0;
    for (var i = 0; i < p.count; i++) { cx += p.getX(i); cy += p.getY(i); cz += p.getZ(i); }
    cx /= p.count || 1; cy /= p.count || 1; cz /= p.count || 1;
    var ix = geo.index;
    for (var f = 0; f < ix.count; f += 3) {
      var ia = ix.getX(f), ib = ix.getX(f + 1), ic = ix.getX(f + 2);
      var ax = p.getX(ia), ay = p.getY(ia), az = p.getZ(ia);
      var bx = p.getX(ib), by = p.getY(ib), bz = p.getZ(ib);
      var ccx = p.getX(ic), ccy = p.getY(ic), ccz = p.getZ(ic);
      var e1x = bx - ax, e1y = by - ay, e1z = bz - az;
      var e2x = ccx - ax, e2y = ccy - ay, e2z = ccz - az;
      var nx = e1y * e2z - e1z * e2y, ny = e1z * e2x - e1x * e2z, nz = e1x * e2y - e1y * e2x;
      var mx = (ax + bx + ccx) / 3 - cx, my = (ay + by + ccy) / 3 - cy, mz = (az + bz + ccz) / 3 - cz;
      if (nx * mx + ny * my + nz * mz < 0) { ix.setX(f + 1, ic); ix.setX(f + 2, ib); }
    }
    geo.computeVertexNormals();
    return geo;
  }

  function nudge(geo, dx, dy, dz) {
    var p = geo.attributes.position;
    for (var i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + dx, p.getY(i) + dy, p.getZ(i) + dz);
    geo.computeVertexNormals();
    geo.computeBoundingBox();
  }

  function measureNotch(geo) {
    var p = geo.attributes.position;
    var upper = 1e9, mid = 1e9, nU = 0, nM = 0;
    for (var i = 0; i < p.count; i++) {
      var x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (z < 0) continue;
      if (y > 0.35) { if (x < upper) upper = x; nU++; }
      if (y < -0.15 && y > -0.7) { if (x < mid) mid = x; nM++; }
    }
    if (!nU || !nM) return 0;
    return mid - upper;
  }

  function Tubes() { this.pos = []; this.nor = []; this.idx = []; }
  Tubes.prototype.seg = function (T, a, b, r0, r1, radial) {
    radial = radial || 8;
    var dir = new T.Vector3().subVectors(b, a);
    var len = dir.length();
    if (len < 1e-5) return;
    dir.divideScalar(len);
    var up = Math.abs(dir.y) < 0.92 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0);
    var u = new T.Vector3().crossVectors(dir, up).normalize();
    var w = new T.Vector3().crossVectors(dir, u);
    var a2 = a.clone().addScaledVector(dir, -r0 * 0.45);
    var base = this.pos.length / 3;
    for (var k = 0; k < 2; k++) {
      var c = k ? b : a2, r = k ? r1 : r0;
      for (var i = 0; i < radial; i++) {
        var an = i / radial * Math.PI * 2;
        var nx = u.x * Math.cos(an) + w.x * Math.sin(an);
        var ny = u.y * Math.cos(an) + w.y * Math.sin(an);
        var nz = u.z * Math.cos(an) + w.z * Math.sin(an);
        this.pos.push(c.x + nx * r, c.y + ny * r, c.z + nz * r);
        this.nor.push(nx, ny, nz);
      }
    }
    for (var j = 0; j < radial; j++) {
      var j2 = (j + 1) % radial;
      this.idx.push(base + j, base + radial + j, base + j2, base + j2, base + radial + j, base + radial + j2);
    }
  };
  Tubes.prototype.build = function (T) {
    var geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute("normal", new T.Float32BufferAttribute(this.nor, 3));
    geo.setIndex(this.idx);
    return geo;
  };

  function V(T, x, y, z) { return new T.Vector3(x, y, z); }

  function buildAirways(T) {
    var tubes = new Tubes();
    var rings = 0;
    tubes.seg(T, V(T, 0, 1.48, 0.05), V(T, 0, 0.4, 0.01), 0.078, 0.07, 18);
    var carina = V(T, 0, 0.4, 0.01);
    var rHilum = V(T, -0.32, 0.2, 0.04);
    var lHilum = V(T, 0.34, 0.18, 0.03);
    tubes.seg(T, carina, rHilum, 0.062, 0.05, 12);
    tubes.seg(T, carina, lHilum, 0.056, 0.046, 12);
    var ends = [
      [rHilum, V(T, -0.46, 0.55, 0.08), 0.034],
      [rHilum, V(T, -0.58, -0.02, 0.2), 0.03],
      [rHilum, V(T, -0.42, -0.5, -0.02), 0.036],
      [lHilum, V(T, 0.5, 0.5, 0.06), 0.032],
      [lHilum, V(T, 0.46, -0.48, -0.02), 0.034]
    ];
    var segCount = 2;
    ends.forEach(function (row, n) {
      var a = row[0], b = row[1], r = row[2];
      var mid = a.clone().lerp(b, 0.46);
      tubes.seg(T, a, mid, r, r * 0.78, 9);
      tubes.seg(T, mid, b, r * 0.78, r * 0.55, 8);
      segCount += 2;
      var spread = [
        new T.Vector3((n % 2 ? 0.08 : -0.07), 0.1, 0.05),
        new T.Vector3((n % 2 ? -0.06 : 0.07), -0.1, -0.04)
      ];
      spread.forEach(function (off) {
        var tip = b.clone().add(off);
        tubes.seg(T, b, tip, r * 0.5, r * 0.28, 7);
        segCount += 1;
      });
    });
    return { geo: tubes.build(T), segments: segCount, ringCount: rings };
  }

  var lobeVS = [
    "attribute vec3 aColor;",
    "attribute float crease;",
    "varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vCrease;",
    "void main(){",
    "  vec4 mv = modelViewMatrix * vec4(position, 1.0);",
    "  vN = normalize(normalMatrix * normal);",
    "  vV = normalize(-mv.xyz);",
    "  vC = aColor;",
    "  vCrease = crease;",
    "  gl_Position = projectionMatrix * mv;",
    "}"
  ].join("\n");

  var lobeFS = [
    "uniform vec3 uLight; uniform float uLook; uniform float uExp;",
    "varying vec3 vN; varying vec3 vV; varying vec3 vC; varying float vCrease;",
    "void main(){",
    "  vec3 N = normalize(vN);",
    "  vec3 V = normalize(vV);",
    "  vec3 L = normalize(uLight);",
    "  float fres = pow(1.0 - abs(dot(N, V)), 2.05);",
    "  float ndl = clamp(dot(N, L), 0.0, 1.0);",
    "  float wrap = clamp(dot(N, L) * 0.5 + 0.55, 0.0, 1.0);",
    "  float crease = clamp(vCrease, 0.0, 1.0);",
    "  vec3 col; float alpha;",
    "  if (uLook < 0.5) {",
    "    vec3 deep = vec3(0.55, 0.12, 0.12);",
    "    vec3 body = vC * vec3(1.45, 1.05, 1.0);",
    "    vec3 rim = vec3(1.0, 0.78, 0.64);",
    "    col = mix(deep, body, 0.35 + 0.65 * wrap);",
    "    col += vec3(1.0, 0.55, 0.4) * ndl * 0.45;",
    "    col = mix(col, rim, fres * (0.5 + 0.4 * uExp));",
    "    col *= mix(1.0, 0.5, crease);",
    "    col *= gl_FrontFacing ? 1.0 : 0.62;",
    "    alpha = mix(0.84, 0.96, fres) * mix(1.0, 0.7, crease);",
    "  } else {",
    "    vec3 deep = vec3(0.02, 0.1, 0.12);",
    "    vec3 glow = vec3(0.45, 1.0, 0.9);",
    "    col = mix(deep, glow, fres * (0.65 + 0.35 * uExp));",
    "    col += glow * ndl * 0.18;",
    "    col += vec3(0.15, 0.45, 0.5) * wrap * 0.35;",
    "    col *= mix(1.0, 0.15, crease);",
    "    alpha = (0.06 + fres * (0.78 + 0.18 * uExp)) * mix(1.0, 0.4, crease);",
    "  }",
    "  gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));",
    "}"
  ].join("\n");

  function pixelCap() {
    return Math.min(window.devicePixelRatio || 1, 2);
  }

  function createLungScene(host, opts) {
    opts = opts || {};
    var T = g.THREE;
    var state = {
      mode: "organic", exp: 0.35, shown: 0.35, flow: 0, fy: 0.5, fyC: 0.5,
      sway: true, reduced: !!opts.reducedMotion, fps: 0, model: null,
      source: "procedural", userMoved: false, fov: FOV
    };
    if (!T || !webglAvailable()) return createFallback(host, state);

    var renderer = new T.WebGLRenderer({
      antialias: true,
      alpha: true,
      powerPreference: "high-performance",
      preserveDrawingBuffer: !!opts.preserve
    });
    renderer.setPixelRatio(pixelCap());
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setClearColor(0x000000, 0);
    host.appendChild(renderer.domElement);
    renderer.domElement.setAttribute("aria-hidden", "true");

    var scene = new T.Scene();
    scene.fog = new T.FogExp2(0x140910, 0.045);
    var camera = new T.PerspectiveCamera(FOV, 1, 0.05, 80);
    try {
      if (T.RoomEnvironment) {
        var pmrem = new T.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new T.RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
      }
    } catch (e) { /* studio light still carries the form */ }

    scene.add(new T.HemisphereLight(0xffd2c4, 0x1a0a10, 0.55));
    var key = new T.DirectionalLight(0xfff1e6, 1.65);
    key.position.set(-2.4, 3.2, 3.4);
    scene.add(key);
    var rim = new T.DirectionalLight(0xffb089, 1.15);
    rim.position.set(2.6, 1.2, -2.4);
    scene.add(rim);
    var fill = new T.DirectionalLight(0xffe4ea, 0.35);
    fill.position.set(1.5, 0.2, 2.6);
    scene.add(fill);

    var root = new T.Group();
    scene.add(root);
    var anatomy = new T.Group();
    root.add(anatomy);

    var shellMat = new T.ShaderMaterial({
      vertexShader: lobeVS,
      fragmentShader: lobeFS,
      vertexColors: false,
      transparent: true,
      depthWrite: true,
      side: T.DoubleSide,
      uniforms: {
        uLight: { value: new T.Vector3(-0.45, 0.72, 0.55) },
        uLook: { value: 0 },
        uExp: { value: 0.35 }
      }
    });

    var lobeRecords = [];
    var pivots = [];
    var notchDepth = 0;
    [-1, 1].forEach(function (side) {
      var right = side < 0;
      var shell = lungGeometry(T, side);
      if (!right) notchDepth = measureNotch(shell);
      var ud = shell.userData;
      var cx = right ? -0.64 : 0.7;
      var cy = -0.18;
      var pivot = new T.Group();
      pivot.position.set(cx, cy + ud.Hh, 0);
      var holder = new T.Group();
      holder.position.set(0, -ud.Hh, 0);
      pivot.add(holder);
      anatomy.add(pivot);
      var specs = right
        ? [{ id: 0, name: "RU", nudge: [0.012, 0.04, 0.014], bias: 0.72 },
           { id: 1, name: "RM", nudge: [-0.016, -0.006, 0.042], bias: 0.8 },
           { id: 2, name: "RL", nudge: [0, -0.042, -0.02], bias: 1.28 }]
        : [{ id: 0, name: "LU", nudge: [-0.008, 0.02, 0.006], bias: 0.75 },
           { id: 2, name: "LL", nudge: [0.006, -0.022, -0.006], bias: 1.3 }];
      specs.forEach(function (spec) {
        var geo = extractLobe(T, shell, side, spec.id);
        nudge(geo, spec.nudge[0], spec.nudge[1], spec.nudge[2]);
        var mesh = new T.Mesh(geo, shellMat);
        mesh.renderOrder = 2;
        mesh.name = spec.name;
        holder.add(mesh);
        lobeRecords.push({ name: spec.name, side: side < 0 ? "right" : "left", mesh: mesh, bias: spec.bias, pivot: pivot });
      });
      pivots.push({ pivot: pivot, bias: right ? 1 : 1.05 });
      shell.dispose();
    });

    var air = buildAirways(T);
    var bronchiMat = new T.MeshStandardMaterial({
      color: 0xffd0bc, emissive: 0xff7a45, emissiveIntensity: 0.55,
      roughness: 0.38, metalness: 0.05, transparent: true, opacity: 0.95
    });
    var bronchi = new T.Mesh(air.geo, bronchiMat);
    bronchi.renderOrder = 3;
    anatomy.add(bronchi);

    var ringGeo = new T.TorusGeometry(0.092, 0.007, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    var ringMat = new T.MeshStandardMaterial({
      color: 0xf2d2c4, emissive: 0xc47a62, emissiveIntensity: 0.28, roughness: 0.4
    });
    var ringN = 14;
    var rings = new T.InstancedMesh(ringGeo, ringMat, ringN);
    var m4 = new T.Matrix4();
    for (var ri = 0; ri < ringN; ri++) {
      var y = 1.36 - ri * 0.064;
      m4.makeTranslation(0, y, 0.045 * ((y - 0.4) / 1.0));
      rings.setMatrixAt(ri, m4);
    }
    rings.instanceMatrix.needsUpdate = true;
    anatomy.add(rings);

    var diaGeo = new T.SphereGeometry(1.05, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.42);
    diaGeo.scale(1.02, 0.14, 0.62);
    var diaMat = new T.MeshStandardMaterial({
      color: 0x8a3a48, emissive: 0x4a1824, emissiveIntensity: 0.25,
      roughness: 0.6, transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false
    });
    var diaphragm = new T.Mesh(diaGeo, diaMat);
    diaphragm.position.set(0, -1.52, 0.04);
    diaphragm.renderOrder = 1;
    anatomy.add(diaphragm);

    var PN = 140;
    var pp = new Float32Array(PN * 3);
    var seeds = new Float32Array(PN);
    for (var pi = 0; pi < PN; pi++) {
      var ang = (pi * 2.399) % (Math.PI * 2);
      var rad = 0.25 + (pi % 17) / 17 * 1.7;
      pp[pi * 3] = Math.cos(ang) * rad;
      pp[pi * 3 + 1] = -1.3 + (pi % 23) / 23 * 2.8;
      pp[pi * 3 + 2] = Math.sin(ang) * rad * 0.62;
      seeds[pi] = (pi % 9) / 9;
    }
    var pg = new T.BufferGeometry();
    pg.setAttribute("position", new T.BufferAttribute(pp, 3));
    var dot = (function () {
      var c = document.createElement("canvas");
      c.width = c.height = 64;
      var x = c.getContext("2d");
      var gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, "rgba(255,255,255,0.95)");
      gr.addColorStop(0.4, "rgba(255,255,255,0.35)");
      gr.addColorStop(1, "rgba(255,255,255,0)");
      x.fillStyle = gr;
      x.fillRect(0, 0, 64, 64);
      var tex = new T.CanvasTexture(c);
      tex.encoding = T.sRGBEncoding;
      return tex;
    })();
    var pts = new T.Points(pg, new T.PointsMaterial({
      color: 0xffc2b0, map: dot, size: 0.045, transparent: true, opacity: 0.45,
      depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true
    }));
    scene.add(pts);

    var glowTex = (function () {
      var c = document.createElement("canvas");
      c.width = c.height = 256;
      var x = c.getContext("2d");
      var gr = x.createRadialGradient(128, 128, 10, 128, 128, 120);
      gr.addColorStop(0, "rgba(255,170,140,0.28)");
      gr.addColorStop(0.45, "rgba(180,60,80,0.08)");
      gr.addColorStop(1, "rgba(0,0,0,0)");
      x.fillStyle = gr;
      x.fillRect(0, 0, 256, 256);
      var tex = new T.CanvasTexture(c);
      tex.encoding = T.sRGBEncoding;
      return tex;
    })();
    var disc = new T.Mesh(new T.PlaneGeometry(3.3, 2.2), new T.MeshBasicMaterial({
      map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending
    }));
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = -1.58;
    disc.scale.set(0.82, 0.72, 1);
    anatomy.add(disc);

    var orbit = {
      theta: -0.38, phi: 1.38, dist: 6.1,
      tTheta: -0.38, tPhi: 1.38, tDist: 6.1,
      target: new T.Vector3(0, 0.02, 0)
    };
    var H = [];
    function on(type, fn, options) { H.push([type, fn, options]); }
    var drag = null;
    var pointers = new Map();
    var pinch0 = null;
    var releaseWatchers = new Map();
    var allowPanY = false;
    var bound = null;

    function releasePointer(id) {
      pointers.delete(id);
      if (pointers.size < 2) pinch0 = null;
      if (!pointers.size) drag = null;
      var finish = releaseWatchers.get(id);
      if (!finish) return;
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      releaseWatchers.delete(id);
    }
    function watchRelease(id) {
      if (releaseWatchers.has(id)) return;
      var finish = function (e) { if (e.pointerId === id) releasePointer(id); };
      releaseWatchers.set(id, finish);
      window.addEventListener("pointerup", finish);
      window.addEventListener("pointercancel", finish);
    }
    on("pointerdown", function (e) {
      if (!allowPanY) {
        e.preventDefault();
        try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
      }
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      watchRelease(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, axis: null };
      if (!allowPanY) state.userMoved = true;
    });
    on("pointermove", function (e) {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        if (!allowPanY) e.preventDefault();
        var both = Array.from(pointers.values());
        var d = Math.hypot(both[0].x - both[1].x, both[0].y - both[1].y);
        if (pinch0) orbit.tDist = Math.min(12, Math.max(3.4, orbit.tDist * pinch0 / d));
        pinch0 = d;
        return;
      }
      if (!drag) return;
      var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (allowPanY && !drag.axis) {
        if (Math.hypot(dx, dy) < 10) return;
        drag.axis = Math.abs(dx) > Math.abs(dy) ? "turn" : "scroll";
        if (drag.axis === "scroll") return;
        var cap = e.target && e.currentTarget.contains(e.target) ? e.target : e.currentTarget;
        try { cap.setPointerCapture(e.pointerId); } catch (err2) {}
      }
      if (allowPanY && drag.axis === "scroll") return;
      e.preventDefault();
      drag.x = e.clientX;
      drag.y = e.clientY;
      state.userMoved = true;
      orbit.tTheta -= dx * 0.008;
      orbit.tPhi = Math.min(2.4, Math.max(0.7, orbit.tPhi - dy * 0.006));
    }, { passive: false });
    function up(e) { releasePointer(e.pointerId); }
    function lost(e) { if (e.target === e.currentTarget) releasePointer(e.pointerId); }
    on("pointerup", up);
    on("pointercancel", up);
    on("lostpointercapture", lost);
    on("touchmove", function (e) { e.preventDefault(); }, { passive: false });
    on("wheel", function (e) {
      if (allowPanY && !e.ctrlKey && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) return;
      e.preventDefault();
      orbit.tDist = Math.min(12, Math.max(3.4, orbit.tDist * (1 + Math.sign(e.deltaY || e.deltaX) * 0.08)));
    }, { passive: false });
    on("keydown", function (e) {
      var k = { ArrowLeft: [0.12, 0], ArrowRight: [-0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] }[e.key];
      if (k) {
        e.preventDefault();
        orbit.tTheta += k[0];
        orbit.tPhi = Math.min(2.4, Math.max(0.7, orbit.tPhi + k[1]));
        state.userMoved = true;
      }
    });

    function bindControls(el, panY) {
      if (bound) {
        H.forEach(function (row) { bound.removeEventListener(row[0], row[1], row[2]); });
        bound.style.touchAction = "";
      }
      allowPanY = !!panY;
      bound = el || null;
      if (!bound) return;
      var action = allowPanY ? "pan-y" : "none";
      bound.style.touchAction = action;
      renderer.domElement.style.touchAction = action;
      H.forEach(function (row) {
        if (!(allowPanY && row[0] === "touchmove")) bound.addEventListener(row[0], row[1], row[2]);
      });
    }
    bindControls(renderer.domElement);

    function fitDist(aspect) {
      var vFov = FOV * Math.PI / 180;
      var distH = 1.55 / Math.tan(vFov / 2);
      var hFov = 2 * Math.atan(Math.tan(vFov / 2) * Math.max(aspect, 0.2));
      var distW = 1.62 / Math.tan(hFov / 2);
      return Math.max(distH, distW) * 1.06;
    }
    function resize() {
      var w = host.clientWidth || 1, h = host.clientHeight || 1;
      renderer.setPixelRatio(pixelCap());
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      if (camera.fov !== FOV) camera.fov = FOV;
      camera.updateProjectionMatrix();
      state.W = w;
      state.H = h;
      state.fov = camera.fov;
      if (!state.userMoved) {
        orbit.tDist = fitDist(camera.aspect);
        orbit.dist = orbit.tDist;
      }
    }
    var ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    function setMode(m) {
      if (m !== "organic" && m !== "holo") return;
      state.mode = m;
      var holo = m === "holo";
      shellMat.uniforms.uLook.value = holo ? 1 : 0;
      shellMat.depthWrite = !holo;
      shellMat.side = holo ? T.DoubleSide : T.FrontSide;
      shellMat.needsUpdate = true;
      diaMat.opacity = holo ? 0.1 : 0.38;
      disc.visible = !holo;
      bronchiMat.color.set(holo ? 0xb7fff2 : 0xffd0bc);
      bronchiMat.emissive.set(holo ? 0x3ef0d2 : 0xff7a45);
      ringMat.color.set(holo ? 0xc8fff4 : 0xf2d2c4);
      ringMat.emissive.set(holo ? 0x1a8f80 : 0xc47a62);
      diaMat.color.set(holo ? 0x1a4a48 : 0x8a3a48);
      diaMat.emissive.set(holo ? 0x0c2e2c : 0x4a1824);
      pts.material.color.set(holo ? 0xb7fff2 : 0xffc2b0);
      scene.fog.color.set(holo ? 0x071416 : 0x140910);
      key.color.set(holo ? 0xe8fff8 : 0xfff1e6);
      rim.color.set(holo ? 0x7ef0e0 : 0xffb089);
    }

    function mountGltf(gltf, name) {
      if (state.model) root.remove(state.model);
      var mdl = gltf.scene;
      var box = new T.Box3().setFromObject(mdl);
      var size = box.getSize(new T.Vector3());
      var c = box.getCenter(new T.Vector3());
      var s = 2.7 / Math.max(size.x, size.y, size.z || 1);
      mdl.scale.setScalar(s);
      mdl.position.copy(c.multiplyScalar(-s));
      var wrap = new T.Group();
      wrap.add(mdl);
      root.add(wrap);
      state.model = wrap;
      anatomy.visible = false;
      state.source = "local:" + name;
      return { name: name, source: state.source };
    }
    function loadArrayBuffer(buf, name) {
      return new Promise(function (resolve, reject) {
        if (!g.GlbGuard) return reject(new Error("GlbGuard required"));
        var verdict = g.GlbGuard.inspect(buf);
        if (!verdict.ok) {
          var err = new Error("external-url-refused");
          err.verdict = verdict;
          return reject(err);
        }
        if (!T.GLTFLoader) return reject(new Error("GLTFLoader unavailable"));
        var manager = T.LoadingManager ? new T.LoadingManager() : null;
        var loader = manager ? new T.GLTFLoader(manager) : new T.GLTFLoader();
        if (manager && manager.setURLModifier) {
          manager.setURLModifier(function (url) {
            if (g.GlbGuard.isExternalUrl(url)) throw new Error("external-url-refused");
            return url;
          });
        }
        try {
          loader.parse(buf, "lungs/", function (gltf) {
            try { resolve(mountGltf(gltf, name || "lungs.glb")); }
            catch (e) { reject(e); }
          }, function (err) { reject(err); });
        } catch (e) { reject(e); }
      });
    }
    function clearModel() {
      if (state.model) root.remove(state.model);
      state.model = null;
      anatomy.visible = true;
      state.source = "procedural";
    }

    var centers = lobeRecords.map(function (L) {
      var box = new T.Box3().setFromObject(L.mesh);
      var c = box.getCenter(new T.Vector3());
      return { name: L.name, side: L.side, x: +c.x.toFixed(3), y: +c.y.toFixed(3), z: +c.z.toFixed(3) };
    });

    var last = performance.now(), frames = 0, fpsT = last, raf = 0, disposed = false, paused = false;
    var clock0 = performance.now();
    function tick(now) {
      if (disposed || paused) { raf = 0; return; }
      raf = requestAnimationFrame(tick);
      var dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      frames++;
      if (now - fpsT > 1000) {
        state.fps = Math.round(frames * 1000 / (now - fpsT));
        frames = 0;
        fpsT = now;
      }
      var t = (now - clock0) / 1000;
      state.shown += (state.exp - state.shown) * (state.reduced ? 1 : Math.min(1, dt * 7));
      var e = state.shown * state.shown * (3 - 2 * state.shown);
      pivots.forEach(function (P) {
        var s = 1 + 0.055 * e;
        P.pivot.scale.set(s, 1 + 0.09 * e, 1 + 0.06 * e);
      });
      lobeRecords.forEach(function (L) {
        var extra = 1 + 0.03 * e * (L.bias - 1);
        L.mesh.scale.set(1, extra, 1);
      });
      if (state.model) state.model.scale.setScalar(1 + 0.04 * e);
      shellMat.uniforms.uExp.value = e;
      bronchi.scale.setScalar(1 + 0.035 * e);
      var rising = state.flow > 0;
      var falling = state.flow < 0;
      bronchiMat.emissiveIntensity = rising ? 1.45 : falling ? 0.22 : 0.4 + e * 0.85;
      ringMat.emissiveIntensity = 0.18 + (rising ? 0.45 : falling ? 0.05 : 0.2 * e);
      diaphragm.position.y = -1.52 - e * 0.1;
      diaphragm.scale.set(1 + 0.04 * e, 1, 1 + 0.05 * e);
      disc.scale.setScalar(1 + 0.08 * e);
      if (!state.reduced) {
        var arr = pg.attributes.position.array;
        for (var i = 0; i < PN; i++) {
          arr[i * 3 + 1] += dt * (0.08 + seeds[i] * 0.12);
          arr[i * 3] += Math.sin(t * 0.6 + seeds[i] * 6) * dt * 0.02;
          if (arr[i * 3 + 1] > 1.6) arr[i * 3 + 1] = -1.45;
        }
        pg.attributes.position.needsUpdate = true;
        if (state.sway && !state.userMoved) orbit.tTheta = -0.38 + Math.sin(t * 0.18) * 0.2;
      }
      var k = state.reduced ? 1 : Math.min(1, dt * 5);
      orbit.theta += (orbit.tTheta - orbit.theta) * k;
      orbit.phi += (orbit.tPhi - orbit.phi) * k;
      orbit.dist += (orbit.tDist - orbit.dist) * k;
      var cd = orbit.dist * (1 - 0.03 * e);
      camera.position.set(
        orbit.target.x + cd * Math.sin(orbit.phi) * Math.sin(orbit.theta),
        orbit.target.y + cd * Math.cos(orbit.phi),
        orbit.target.z + cd * Math.sin(orbit.phi) * Math.cos(orbit.theta)
      );
      camera.lookAt(orbit.target);
      renderer.render(scene, camera);
    }
    raf = requestAnimationFrame(tick);
    setMode("organic");

    function anatomyStats() {
      var names = lobeRecords.map(function (L) { return L.name; });
      return {
        lobeCount: lobeRecords.length,
        rightLobes: lobeRecords.filter(function (L) { return L.side === "right"; }).length,
        leftLobes: lobeRecords.filter(function (L) { return L.side === "left"; }).length,
        names: names,
        cardiacNotch: notchDepth > 0.04,
        notchDepth: Math.round(notchDepth * 1000) / 1000,
        tracheaRings: ringN,
        bronchiSegments: air.segments,
        hasDiaphragm: true,
        hasParticles: PN > 0,
        centers: centers
      };
    }

    return {
      kind: "webgl",
      setExpansion: function (e, flow) {
        state.exp = Math.min(1, Math.max(0, +e || 0));
        state.flow = flow || 0;
      },
      pause: function () {
        if (paused) return;
        paused = true;
        cancelAnimationFrame(raf);
        raf = 0;
        state.fps = 0;
      },
      resume: function () {
        if (disposed || !paused) return;
        paused = false;
        last = performance.now();
        if (!raf) raf = requestAnimationFrame(tick);
      },
      setMode: setMode,
      bindControls: bindControls,
      setSway: function (on) { state.sway = !!on; if (on) state.userMoved = false; },
      setReducedMotion: function (on) { state.reduced = !!on; },
      view: function (v) {
        if (v === "front" || v === "reset") {
          orbit.tTheta = -0.38;
          orbit.tPhi = 1.38;
          orbit.tDist = fitDist(camera.aspect || 1);
          state.userMoved = false;
        }
      },
      loadArrayBuffer: loadArrayBuffer,
      clearModel: clearModel,
      stats: function () {
        var attrs = renderer.getContext().getContextAttributes() || {};
        return {
          kind: "webgl",
          antialias: attrs.antialias === true,
          pixelRatio: renderer.getPixelRatio(),
          fov: camera.fov,
          fps: state.fps,
          mode: state.mode,
          source: state.source,
          expansion: state.exp,
          pointers: pointers.size,
          anatomy: anatomyStats(),
          camera: {
            theta: +orbit.theta.toFixed(3),
            targetTheta: +orbit.tTheta.toFixed(3),
            dist: +orbit.dist.toFixed(2)
          }
        };
      },
      dispose: function () {
        disposed = true;
        cancelAnimationFrame(raf);
        ro.disconnect();
        releaseWatchers.forEach(function (finish) {
          window.removeEventListener("pointerup", finish);
          window.removeEventListener("pointercancel", finish);
        });
        renderer.dispose();
        if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
      }
    };
  }

  function createFallback(host, state) {
    var c = document.createElement("canvas");
    c.className = "fallback2d";
    host.appendChild(c);
    var x = c.getContext("2d");
    var raf = 0, paused = false;
    function draw() {
      if (paused) { raf = 0; return; }
      raf = requestAnimationFrame(draw);
      var w = c.width = host.clientWidth * (devicePixelRatio || 1);
      var h = c.height = host.clientHeight * (devicePixelRatio || 1);
      x.clearRect(0, 0, w, h);
      var s = Math.min(w, h) / 640;
      var e = state.exp || 0.3;
      x.save();
      x.translate(w / 2, h / 2);
      x.scale(s * (1 + 0.05 * e), s * (1 + 0.08 * e));
      [[-1, 0], [-1, 1], [-1, 2], [1, 0], [1, 2]].forEach(function (item, idx) {
        var m = item[0];
        x.beginPath();
        x.ellipse(m * 100, 30 - idx * 8, 70, 120 - (item[1] === 1 ? 30 : 0), m * 0.08, 0, Math.PI * 2);
        x.fillStyle = "rgba(226,90,74,0.28)";
        x.fill();
      });
      x.restore();
    }
    raf = requestAnimationFrame(draw);
    return {
      kind: "canvas2d",
      setExpansion: function (e) { state.exp = Math.min(1, Math.max(0, +e || 0)); },
      pause: function () { paused = true; cancelAnimationFrame(raf); raf = 0; },
      resume: function () { if (!paused) return; paused = false; if (!raf) raf = requestAnimationFrame(draw); },
      setMode: function () {},
      bindControls: function () {},
      setSway: function () {},
      setReducedMotion: function () {},
      view: function () {},
      clearModel: function () {},
      loadArrayBuffer: function () { return Promise.reject(new Error("WebGL לא זמין")); },
      stats: function () {
        return { kind: "canvas2d", antialias: false, pixelRatio: 1, fov: FOV, source: "fallback", expansion: state.exp, pointers: 0, anatomy: { lobeCount: 5, rightLobes: 3, leftLobes: 2, cardiacNotch: true, tracheaRings: 0, bronchiSegments: 0, hasDiaphragm: false, hasParticles: false, names: ["RU", "RM", "RL", "LU", "LL"], centers: [] } };
      },
      dispose: function () { cancelAnimationFrame(raf); if (c.parentNode === host) host.removeChild(c); }
    };
  }

  g.LivingLungs3D = { createLungScene: createLungScene, webglAvailable: webglAvailable, FOV: FOV };
})(typeof window !== "undefined" ? window : globalThis);
