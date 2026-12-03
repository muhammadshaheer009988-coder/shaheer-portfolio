/* ==========================================================
   V3 "ATLAS" ARCHITECTURE STAGE — Three.js
   Exploded plate model of the system layers. Hovering a layer
   in the list lifts and lights the matching plate.
   ========================================================== */
import * as THREE from "../vendor/three/three.module.js";

const host = document.getElementById("arch-3d");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const BONE = 0xf2ede1;

const LAYERS = [
  { color: 0xd6935c, w: 3.6, d: 2.3, y: 1.35 },
  { color: 0xe9e2d2, w: 3.15, d: 1.95, y: 0.5 },
  { color: 0x7ec4b0, w: 3.35, d: 2.1, y: -0.35 },
  { color: 0x8a8578, w: 2.9, d: 1.8, y: -1.2 },
];

if (host) {
  let started = false;

  const build = () => {
    if (started) return;
    started = true;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    } catch (err) {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 60);
    camera.position.set(5.4, 3.7, 6.4);
    camera.lookAt(0, 0.1, 0);

    scene.add(new THREE.HemisphereLight(0xf2ede1, 0x0b0c0a, 1.1));
    const key = new THREE.DirectionalLight(0xfff0dd, 2.6);
    key.position.set(4, 6, 5);
    scene.add(key);
    const rim = new THREE.PointLight(0xd6935c, 24, 18, 2);
    rim.position.set(-5, -1, 2);
    scene.add(rim);

    const root = new THREE.Group();
    root.rotation.set(0, -0.42, 0);
    scene.add(root);

    const grid = new THREE.GridHelper(9, 18, 0xd6935c, 0x2a2c24);
    grid.material.transparent = true;
    grid.material.opacity = 0.18;
    grid.position.y = -1.85;
    scene.add(grid);

    const plates = [];
    const edgeMat = new THREE.LineBasicMaterial({ color: BONE, transparent: true, opacity: 0.3 });
    const beamMat = new THREE.MeshBasicMaterial({ color: BONE, transparent: true, opacity: 0.1 });

    LAYERS.forEach((layer, i) => {
      const geo = new THREE.BoxGeometry(layer.w, 0.09, layer.d);
      const mat = new THREE.MeshPhysicalMaterial({
        color: layer.color,
        metalness: 0.85,
        roughness: 0.32,
        clearcoat: 0.4,
        clearcoatRoughness: 0.25,
        envMapIntensity: 0.8,
        emissive: layer.color,
        emissiveIntensity: 0,
        transparent: true,
        opacity: 0.94,
      });
      const plate = new THREE.Mesh(geo, mat);
      plate.position.set(0, layer.y, 0);
      plate.userData.baseY = layer.y;
      plate.userData.index = i;

      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat.clone());
      edges.material.opacity = 0.32;
      plate.add(edges);

      root.add(plate);
      plates.push(plate);

      // corner guide beams to the plate below
      if (i < LAYERS.length - 1) {
        const nx = LAYERS[i + 1];
        [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
          const x = (layer.w / 2 - 0.12) * sx * 0.86;
          const z = (layer.d / 2 - 0.12) * sz * 0.86;
          const h = layer.y - nx.y - 0.14;
          const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, h, 5), beamMat);
          beam.position.set(x, layer.y - 0.06 - h / 2, z);
          root.add(beam);
        });
      }
    });

    let active = 0;
    let userLocked = false;
    const captionEl = document.querySelector(".arch-caption span");
    const layerNames = Array.from(document.querySelectorAll(".arch-layer h3")).map((el) => el.textContent.trim());

    const setActive = (idx, fromUser) => {
      active = Math.max(0, Math.min(LAYERS.length - 1, idx));
      if (fromUser) userLocked = true;
      document.querySelectorAll(".arch-layer").forEach((el) => {
        el.classList.toggle("is-active", Number(el.dataset.layer) === active);
      });
      if (captionEl) {
        const name = layerNames[active] || "System layer";
        captionEl.textContent = name + " — layer " + String(active + 1).padStart(2, "0");
      }
    };

    document.querySelectorAll(".arch-layer").forEach((el) => {
      const idx = Number(el.dataset.layer);
      el.addEventListener("mouseenter", () => setActive(idx, true));
      el.addEventListener("focusin", () => setActive(idx, true));
      el.addEventListener("click", () => setActive(idx, true));
    });
    setActive(0, false);

    const pointer = { x: 0, y: 0 };
    const canHover = window.matchMedia("(pointer: fine)").matches;
    if (canHover && !reduceMotion) {
      host.parentElement.addEventListener("pointermove", (e) => {
        const rect = host.parentElement.getBoundingClientRect();
        pointer.x = (e.clientX - rect.left) / rect.width - 0.5;
        pointer.y = (e.clientY - rect.top) / rect.height - 0.5;
      });
      host.parentElement.addEventListener("pointerleave", () => {
        pointer.x = 0;
        pointer.y = 0;
      });
    }

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    resize();
    if ("ResizeObserver" in window) new ResizeObserver(resize).observe(host);
    else window.addEventListener("resize", resize);

    let visible = true;
    let raf = 0;
    const start = performance.now();
    let lastCycle = 0;

    const renderFrame = () => {
      const t = (performance.now() - start) / 1000;

      if (!userLocked && t - lastCycle > 4.2) {
        lastCycle = t;
        setActive((active + 1) % LAYERS.length, false);
      }

      root.rotation.y += ((pointer.x * 0.4 - 0.42) - root.rotation.y) * 0.03;
      root.rotation.x += ((pointer.y * 0.16) - root.rotation.x) * 0.03;
      root.rotation.z = Math.sin(t * 0.3) * 0.012;

      plates.forEach((plate, i) => {
        const isActive = i === active;
        const targetY = plate.userData.baseY + (isActive ? 0.16 : 0);
        plate.position.y += (targetY - plate.position.y) * 0.09;
        const mat = plate.material;
        mat.emissiveIntensity += ((isActive ? 0.28 : 0) - mat.emissiveIntensity) * 0.09;
        plate.children[0].material.opacity = isActive ? 0.7 : 0.3;
      });

      renderer.render(scene, camera);
    };

    const loop = () => {
      if (!visible || document.hidden) { raf = 0; return; }
      renderFrame();
      raf = window.requestAnimationFrame(loop);
    };

    renderFrame();

    if (!reduceMotion) {
      raf = window.requestAnimationFrame(loop);
      if ("IntersectionObserver" in window) {
        new IntersectionObserver((entries) => {
          visible = entries[0].isIntersecting;
          if (visible && !raf) raf = window.requestAnimationFrame(loop);
        }, { threshold: 0.05 }).observe(host);
      }
      document.addEventListener("visibilitychange", () => {
        if (!document.hidden && visible && !raf) raf = window.requestAnimationFrame(loop);
      });
    }
  };

  if (reduceMotion || !("IntersectionObserver" in window)) {
    build();
  } else {
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) {
        build();
        io.disconnect();
      }
    }, { rootMargin: "200px" });
    io.observe(host);
  }
}
