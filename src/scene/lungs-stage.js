import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { PARTICLE_COUNT, particlePose } from "./airflow.js";
import { FRONT_YAW, createViewRig, frontCamera } from "./orientation.js";

const MODEL_URL = "./models/lungs.glb";

const AIR_VERTEX = `
  attribute float aAlpha;
  attribute float aWarm;
  varying float vAlpha;
  varying float vWarm;
  void main() {
    vAlpha = aAlpha;
    vWarm = aWarm;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(118.0 / -mv.z, 5.0, 20.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const AIR_FRAGMENT = `
  varying float vAlpha;
  varying float vWarm;
  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float glow = smoothstep(0.5, 0.05, d);
    vec3 cool = mix(vec3(0.49, 0.80, 0.96), vec3(1.0), 0.45);
    vec3 warm = vec3(1.0, 0.94, 0.88);
    gl_FragColor = vec4(mix(cool, warm, vWarm), glow * vAlpha);
  }
`;

/**
 * Anatomical lungs on a bright studio stage.
 * Default view is straight-on: the model is turned 180° on Y so the larynx
 * (the front, -Z in the file) faces the camera. Inhale expands the real
 * `lungs` mesh and a single particle cloud follows the airway.
 */
export function mountLungs(container) {
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  const view = createViewRig({ reducedMotion: () => motionQuery.matches });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  camera.position.set(0, 0, 4.4);
  camera.lookAt(0, 0, 0);

  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  container.appendChild(renderer.domElement);

  const ambient = new THREE.AmbientLight(0xfff7f1, 0.62);
  const hemi = new THREE.HemisphereLight(0xf5fbff, 0xffe4d4, 0.48);
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(1.8, 3.1, 3.6);
  const rim = new THREE.DirectionalLight(0xb7e4ff, 0.95);
  rim.position.set(-3.1, 1.5, -2.4);
  const fill = new THREE.DirectionalLight(0xffd2bd, 0.42);
  fill.position.set(-0.4, -0.6, 2.8);
  const glow = new THREE.PointLight(0xffb199, 0.35, 9);
  glow.position.set(0, -0.15, 1.6);
  scene.add(ambient, hemi, key, rim, fill, glow);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room).texture;
  pmrem.dispose();
  room.dispose?.();

  const rig = new THREE.Group();
  rig.rotation.y = FRONT_YAW;
  scene.add(rig);

  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const alphas = new Float32Array(PARTICLE_COUNT);
  const warms = new Float32Array(PARTICLE_COUNT);
  const airGeo = new THREE.BufferGeometry();
  airGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  airGeo.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  airGeo.setAttribute("aWarm", new THREE.BufferAttribute(warms, 1));
  const airMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: AIR_VERTEX,
    fragmentShader: AIR_FRAGMENT,
  });
  const air = new THREE.Points(airGeo, airMat);
  air.frustumCulled = false;
  air.renderOrder = 2;
  rig.add(air);

  let lungsMesh = null;
  let tracheaMesh = null;
  let lungMat = null;
  let baseColor = null;
  const coolEmissive = new THREE.Color(0.07, 0.016, 0.02);
  const warmEmissive = new THREE.Color(0.48, 0.16, 0.08);
  const warmTint = new THREE.Color("#ff9078");
  let baseLungY = 0;
  let baseTrachY = 0;
  let look = null;
  let baseDist = 4.4;

  let target = 0;
  let current = 0;
  let smooth = true;
  let breathPhase = "idle";
  let breathProgress = 0;
  let airflowOn = true;
  let raf = 0;
  let disposed = false;

  function applyAmount(amount) {
    const a = Math.min(1, Math.max(0, amount));
    if (lungsMesh) {
      lungsMesh.scale.set(1 + 0.07 * a, 1 + 0.05 * a, 1 + 0.08 * a);
      lungsMesh.position.y = baseLungY - 0.045 * a;
      if (lungMat && baseColor) {
        lungMat.color.copy(baseColor).lerp(warmTint, 0.2 * a);
        lungMat.emissive.copy(coolEmissive).lerp(warmEmissive, a);
      }
    }
    if (tracheaMesh) {
      tracheaMesh.scale.set(1, 1, 1);
      tracheaMesh.position.y = baseTrachY + 0.03 * a;
    }
    glow.intensity = 0.28 + a * 1.25;
  }

  function updateAir(time) {
    air.visible = airflowOn;
    if (!airflowOn) return;
    const pos = airGeo.attributes.position;
    const alpha = airGeo.attributes.aAlpha;
    const warm = airGeo.attributes.aWarm;
    const reduced = motionQuery.matches && breathPhase === "idle";
    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const pose = particlePose({
        phase: reduced ? "hold" : breathPhase,
        progress: breathProgress,
        index: i,
        count: PARTICLE_COUNT,
      });
      const hover = pose.paused ? Math.sin(time * 0.002 + i) * 0.01 : 0;
      const expand = pose.t > 0.36 ? current : 0;
      const fan = pose.t > 0.45 ? (pose.t - 0.45) * ((i % 5) - 2) * 0.055 : 0;
      pos.setXYZ(
        i,
        pose.point[0] * (1 + 0.07 * expand) + fan * pose.side,
        pose.point[1] * (1 + 0.04 * expand) + hover,
        pose.point[2] * (1 + 0.08 * expand),
      );
      alpha.setX(i, pose.alpha);
      warm.setX(i, pose.warmth);
    }
    pos.needsUpdate = true;
    alpha.needsUpdate = true;
    warm.needsUpdate = true;
  }

  function resize() {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function frame(now) {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const follow = smooth ? 0.22 : 1;
    current += (target - current) * follow;
    if (!smooth) current = target;
    const pose = view.step(now);
    rig.rotation.y = pose.yaw;
    if (look) {
      const dist = baseDist / pose.zoom;
      camera.position.set(look.x, look.y, look.z + dist);
      camera.lookAt(look.x, look.y, look.z);
    }
    applyAmount(current);
    updateAir(now);
    renderer.render(scene, camera);
  }

  const loader = new GLTFLoader();
  loader.load(
    MODEL_URL,
    (gltf) => {
      gltf.scene.traverse((obj) => {
        if (!obj.isMesh) return;
        if (obj.name === "lungs") lungsMesh = obj;
        if (obj.name === "trachea_larynx") tracheaMesh = obj;
        obj.frustumCulled = true;
      });
      if (!lungsMesh || !tracheaMesh) {
        container.dataset.modelState = "error";
        return;
      }
      lungMat = Array.isArray(lungsMesh.material) ? lungsMesh.material[0] : lungsMesh.material;
      if (lungMat?.color) baseColor = lungMat.color.clone();
      if (lungMat && !lungMat.emissive) lungMat.emissive = new THREE.Color(0x000000);
      baseLungY = lungsMesh.position.y;
      baseTrachY = tracheaMesh.position.y;
      rig.add(gltf.scene);
      rig.rotation.y = FRONT_YAW;

      const box = new THREE.Box3().setFromObject(gltf.scene);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const fit = frontCamera([center.x, center.y, center.z], size.y, camera.fov);
      look = new THREE.Vector3(fit.target[0], fit.target[1], fit.target[2]);
      baseDist = fit.position[2] - fit.target[2];
      camera.position.set(fit.position[0], fit.position[1], fit.position[2]);
      camera.near = Math.max(0.01, baseDist / 40);
      camera.far = baseDist * 12;
      camera.lookAt(look);
      camera.updateProjectionMatrix();

      container.dataset.modelState = "ready";
      container.dataset.meshes = "lungs,trachea_larynx";
      container.dataset.view = "front";
    },
    undefined,
    () => {
      container.dataset.modelState = "error";
    },
  );

  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  raf = requestAnimationFrame(frame);

  const pointers = new Map();
  let pinchBase = 0;
  let pinchZoom = 1;

  function pointerDistance() {
    const pts = [...pointers.values()];
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  function onDown(event) {
    if (event.target?.closest?.("button, [data-stage-control]")) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    view.begin();
    container.setPointerCapture?.(event.pointerId);
    if (pointers.size >= 2) {
      pinchBase = pointerDistance();
      pinchZoom = view.zoom();
    }
  }
  function onMove(event) {
    const prev = pointers.get(event.pointerId);
    if (!prev) return;
    const next = { x: event.clientX, y: event.clientY };
    pointers.set(event.pointerId, next);
    if (pointers.size >= 2) {
      const dist = pointerDistance();
      if (pinchBase > 8) view.pinch(pinchZoom * (dist / pinchBase));
      return;
    }
    view.drag((next.x - prev.x) * 0.005);
  }
  function onUp(event) {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchBase = 0;
    if (pointers.size === 0) view.end(performance.now());
    else view.begin();
  }
  container.addEventListener("pointerdown", onDown);
  container.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
  window.addEventListener("pointercancel", onUp);

  return {
    setInhale(amount, immediate = false) {
      target = Math.min(1, Math.max(0, amount));
      smooth = !immediate;
      if (immediate) current = target;
    },
    setBreath({ amount = 0, phase = "idle", progress = 0, airflow = true, immediate = false } = {}) {
      target = Math.min(1, Math.max(0, amount));
      breathPhase = phase;
      breathProgress = progress;
      airflowOn = airflow !== false;
      smooth = !immediate;
      if (immediate) current = target;
    },
    setAirflow(enabled) {
      airflowOn = enabled !== false;
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      airGeo.dispose();
      airMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
