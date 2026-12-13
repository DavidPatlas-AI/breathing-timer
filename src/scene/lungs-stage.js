import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const MODEL_URL = "./models/lungs.glb";

/**
 * Anatomical lungs on a bright studio stage.
 * Inhale expands the real `lungs` mesh (rib cage + a small downward diaphragm
 * shift) and only lifts `trachea_larynx` by about 1.5% of model height.
 */
export function mountLungs(container) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
  camera.position.set(1.15, 0.12, 4.35);
  camera.lookAt(0, -0.02, 0);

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
  scene.add(rig);

  let lungsMesh = null;
  let tracheaMesh = null;
  let lungMat = null;
  let baseColor = null;
  const coolEmissive = new THREE.Color(0.07, 0.016, 0.02);
  const warmEmissive = new THREE.Color(0.48, 0.16, 0.08);
  const warmTint = new THREE.Color("#ff9078");
  let baseLungY = 0;
  let baseTrachY = 0;

  let target = 0;
  let current = 0;
  let smooth = true;
  let yaw = 0.28;
  let targetYaw = 0.28;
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

  function resize() {
    const width = container.clientWidth || 1;
    const height = container.clientHeight || 1;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function frame() {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const follow = smooth ? 0.22 : 1;
    current += (target - current) * follow;
    if (!smooth) current = target;
    yaw += (targetYaw - yaw) * 0.14;
    rig.rotation.y = yaw;
    applyAmount(current);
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

      const box = new THREE.Box3().setFromObject(rig);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const halfFov = THREE.MathUtils.degToRad(camera.fov * 0.5);
      const dist = (size.y * 0.58) / Math.tan(halfFov);
      camera.position.set(center.x + dist * 0.52, center.y + size.y * 0.04, center.z + dist * 0.96);
      camera.near = Math.max(0.01, dist / 40);
      camera.far = dist * 12;
      camera.lookAt(center.x, center.y - size.y * 0.03, center.z);
      camera.updateProjectionMatrix();

      container.dataset.modelState = "ready";
      container.dataset.meshes = "lungs,trachea_larynx";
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

  let dragging = false;
  let lastX = 0;
  function onDown(event) {
    dragging = true;
    lastX = event.clientX;
    container.setPointerCapture?.(event.pointerId);
  }
  function onMove(event) {
    if (!dragging) return;
    const dx = event.clientX - lastX;
    lastX = event.clientX;
    targetYaw = Math.min(0.95, Math.max(-0.85, targetYaw + dx * 0.005));
  }
  function onUp() {
    dragging = false;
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
    destroy() {
      disposed = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
      container.removeEventListener("pointerdown", onDown);
      container.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
