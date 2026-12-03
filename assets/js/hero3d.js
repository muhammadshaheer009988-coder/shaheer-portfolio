/* ==========================================================
   V3 "ATLAS" HERO — Three.js
   A machined bronze core inside a gyroscopic instrument:
   exploded rings, orbital nodes and dust. Static fallback image
   stays visible when WebGL is unavailable or motion is reduced.
   ========================================================== */
import * as THREE from "../vendor/three/three.module.js";

const frame = document.getElementById("hero-frame");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const COPPER = 0xd6935c;
const JADE = 0x7ec4b0;
const BONE = 0xf2ede1;
const INK = 0x14150f;

function createEnvironment(renderer) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#0a0b09";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const warm = ctx.createRadialGradient(250, 140, 10, 250, 140, 430);
  warm.addColorStop(0, "rgba(214, 147, 92, 0.85)");
  warm.addColorStop(0.4, "rgba(150, 90, 45, 0.22)");
  warm.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = warm;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const cool = ctx.createRadialGradient(800, 390, 10, 800, 390, 360);
  cool.addColorStop(0, "rgba(126, 196, 176, 0.5)");
  cool.addColorStop(0.45, "rgba(40, 90, 80, 0.16)");
  cool.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = cool;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Long studio highlight for a crisp machined reflection
  ctx.fillStyle = "rgba(242, 237, 225, 0.75)";
  ctx.beginPath();
  ctx.ellipse(440, 52, 260, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(214, 147, 92, 0.5)";
  ctx.beginPath();
  ctx.ellipse(180, 330, 140, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromEquirectangular(tex).texture;
  tex.dispose();
  pmrem.dispose();
  return env;
}

function glowTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
  g.addColorStop(0, "rgba(214, 147, 92, 0.4)");
  g.addColorStop(0.5, "rgba(126, 196, 176, 0.1)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function boot() {
  if (!frame) return;

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (err) {
    return; // static image remains
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0, 0.25, 8.4);

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.setAttribute("aria-hidden", "true");
  frame.appendChild(renderer.domElement);

  scene.environment = createEnvironment(renderer);
  scene.environmentIntensity = 0.8;

  /* ---------------- Lights ---------------- */
  scene.add(new THREE.HemisphereLight(0xd6935c, 0x0a0b09, 0.45));
  scene.add(new THREE.AmbientLight(0xffffff, 0.1));

  const key = new THREE.DirectionalLight(0xfff1de, 2.9);
  key.position.set(4, 6, 5);
  scene.add(key);

  const rim = new THREE.PointLight(JADE, 26, 18, 2);
  rim.position.set(-5, -2, 4);
  scene.add(rim);

  const warm = new THREE.PointLight(COPPER, 34, 16, 2);
  warm.position.set(3, -3.2, -2.5);
  scene.add(warm);

  /* ---------------- Halo ---------------- */
  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: 0.8,
    })
  );
  glow.scale.set(6.2, 6.2, 1);
  glow.position.set(0, 0, -1);
  scene.add(glow);

  /* ---------------- Instrument ---------------- */
  const root = new THREE.Group();
  root.rotation.set(0.2, -0.5, 0);
  scene.add(root);

  const tilt = new THREE.Group();
  root.add(tilt);

  const coreMat = new THREE.MeshPhysicalMaterial({
    color: COPPER,
    metalness: 1,
    roughness: 0.28,
    clearcoat: 0.6,
    clearcoatRoughness: 0.2,
    flatShading: true,
    envMapIntensity: 1.4,
    emissive: 0x2a1508,
    emissiveIntensity: 0.5,
  });
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.28, 1), coreMat);
  tilt.add(core);

  const cage = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.34, 1),
    new THREE.MeshBasicMaterial({ color: BONE, wireframe: true, transparent: true, opacity: 0.13 })
  );
  tilt.add(cage);

  const heart = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshBasicMaterial({ color: JADE, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending })
  );
  tilt.add(heart);

  // Spindle through the core
  const spindle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 4.6, 6),
    new THREE.MeshBasicMaterial({ color: BONE, transparent: true, opacity: 0.22 })
  );
  tilt.add(spindle);

  const ringCopper = new THREE.MeshBasicMaterial({ color: COPPER, transparent: true, opacity: 0.55 });
  const ringJade = new THREE.MeshBasicMaterial({ color: JADE, transparent: true, opacity: 0.3 });
  const ringBone = new THREE.MeshBasicMaterial({ color: BONE, transparent: true, opacity: 0.14 });

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.02, 0.007, 8, 220), ringCopper);
  ring1.rotation.set(1.3, 0.18, 0.3);
  tilt.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.0045, 8, 240), ringJade);
  ring2.rotation.set(-1.02, 0.5, -0.22);
  tilt.add(ring2);

  const ring3 = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.0035, 8, 180), ringBone);
  ring3.rotation.set(0.55, -0.85, 0.65);
  tilt.add(ring3);

  // Dashed outer calibration ring (segments)
  const dashMat = new THREE.MeshBasicMaterial({ color: BONE, transparent: true, opacity: 0.18 });
  const dashGroup = new THREE.Group();
  for (let i = 0; i < 24; i += 2) {
    const seg = new THREE.Mesh(
      new THREE.TorusGeometry(2.92, 0.006, 6, 5, Math.PI * 2 / 24 * 0.55),
      dashMat
    );
    seg.rotation.z = (Math.PI * 2 * i) / 24;
    dashGroup.add(seg);
  }
  dashGroup.rotation.set(1.45, 0.12, 0);
  tilt.add(dashGroup);

  /* ---------------- Orbital nodes ---------------- */
  const nodes = [];
  const nodeBronze = new THREE.MeshPhysicalMaterial({
    color: 0xb9793f,
    metalness: 1,
    roughness: 0.32,
    flatShading: true,
    envMapIntensity: 1.3,
  });
  const nodeJade = new THREE.MeshBasicMaterial({ color: JADE });

  const nodeCount = 6;
  for (let i = 0; i < nodeCount; i++) {
    const isGem = i % 2 === 0;
    const mesh = isGem
      ? new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), nodeBronze)
      : new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 12), nodeJade);
    const orbit = {
      mesh,
      radius: 1.7 + (i % 3) * 0.34,
      speed: 0.1 + i * 0.03,
      angle: (Math.PI * 2 * i) / nodeCount,
      yAxis: 0.5 + (i % 3) * 0.32,
      phase: i * 1.6,
    };
    tilt.add(mesh);
    nodes.push(orbit);
  }

  /* ---------------- Dust ---------------- */
  const particleCount = window.innerWidth < 720 ? 240 : 420;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);
  const boneColor = new THREE.Color(BONE);
  const jadeColor = new THREE.Color(JADE);

  for (let i = 0; i < particleCount; i++) {
    const r = 2.2 + Math.random() * 2.6;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi) * 0.8;
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const c = Math.random() > 0.84 ? jadeColor : boneColor;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const particles = new THREE.Points(
    pGeo,
    new THREE.PointsMaterial({
      size: 0.028,
      vertexColors: true,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    })
  );
  scene.add(particles);

  /* ---------------- Interaction ---------------- */
  const pointer = { x: 0, y: 0 };
  const targetTilt = { x: 0, y: 0 };
  const canHover = window.matchMedia("(pointer: fine)").matches;

  if (canHover && !reduceMotion) {
    frame.addEventListener("pointermove", (e) => {
      const rect = frame.getBoundingClientRect();
      pointer.x = (e.clientX - rect.left) / rect.width - 0.5;
      pointer.y = (e.clientY - rect.top) / rect.height - 0.5;
    });
    frame.addEventListener("pointerleave", () => {
      pointer.x = 0;
      pointer.y = 0;
    });
  }

  let scrollY = window.scrollY || 0;
  window.addEventListener("scroll", () => { scrollY = window.scrollY || 0; }, { passive: true });

  /* ---------------- Resize ---------------- */
  const resize = () => {
    const w = frame.clientWidth || 1;
    const h = frame.clientHeight || 1;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  };
  resize();
  if ("ResizeObserver" in window) new ResizeObserver(resize).observe(frame);
  else window.addEventListener("resize", resize);

  /* ---------------- Loop ---------------- */
  const clockStart = performance.now();
  let visible = true;
  let raf = 0;

  const renderFrame = () => {
    const t = (performance.now() - clockStart) / 1000;

    targetTilt.x = pointer.y * 0.32;
    targetTilt.y = pointer.x * 0.5;

    tilt.rotation.x += (targetTilt.x - tilt.rotation.x) * 0.045;
    tilt.rotation.y += (targetTilt.y - tilt.rotation.y) * 0.045;

    root.rotation.y += 0.0017;
    root.rotation.z = Math.sin(t * 0.2) * 0.025;
    root.position.y = Math.sin(t * 0.5) * 0.055 - scrollY * 0.0003;

    const heroProgress = Math.min(1, scrollY / Math.max(1, window.innerHeight * 0.85));
    camera.position.z = 8.4 + heroProgress * 1.15;
    camera.position.y = 0.25 + heroProgress * 0.35;

    core.rotation.y += 0.0026;
    core.rotation.x = Math.sin(t * 0.28) * 0.08;
    cage.rotation.y -= 0.0015;
    heart.rotation.y += 0.004;
    heart.scale.setScalar(1 + Math.sin(t * 1.5) * 0.07);

    ring1.rotation.z += 0.0012;
    ring2.rotation.z -= 0.0008;
    ring3.rotation.y += 0.0015;
    dashGroup.rotation.z -= 0.0004;

    nodes.forEach((s) => {
      s.angle += s.speed * 0.01;
      s.mesh.position.set(
        Math.cos(s.angle) * s.radius,
        Math.sin(s.angle * 1.4 + s.phase) * s.yAxis * 0.55,
        Math.sin(s.angle) * s.radius
      );
      s.mesh.rotation.x += 0.02;
      s.mesh.rotation.y += 0.015;
    });

    particles.rotation.y = t * 0.017;
    glow.material.opacity = 0.7 + Math.sin(t * 0.85) * 0.1;

    renderer.render(scene, camera);
  };

  const loop = () => {
    if (!visible || document.hidden) {
      raf = 0;
      return;
    }
    renderFrame();
    raf = window.requestAnimationFrame(loop);
  };

  const start = () => {
    if (!raf && !reduceMotion) raf = window.requestAnimationFrame(loop);
  };

  renderer.domElement.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    frame.classList.remove("is-live");
  });

  renderFrame();
  frame.classList.add("is-live");

  if (!reduceMotion) {
    start();
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(
        (entries) => {
          visible = entries[0].isIntersecting;
          if (visible) start();
        },
        { threshold: 0.05 }
      );
      io.observe(frame);
    }
    document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
  }
}

boot();
