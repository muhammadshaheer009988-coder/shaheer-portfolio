/* ==========================================================
   V3.1 "ATLAS" CAPABILITY INDEX — Three.js
   A six-face monolith that indexes the six service clusters.
   Click a face (or a cluster header) to focus a capability.
   Built only on wide, fine-pointer viewports; CSS hides the
   stage elsewhere, so mobile keeps a fast text-only deck.
   ========================================================== */
import * as THREE from "../vendor/three/three.module.js";

const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wide = window.matchMedia("(min-width: 1081px)");
const COLORS = [0xd6935c, 0x7ec4b0, 0xe9e2d2];

const FACE_ROTATION = [
  { x: 0, y: 0 },            // 0 front  (+z)
  { x: 0, y: -Math.PI / 2 }, // 1 right  (+x)
  { x: 0, y: Math.PI / 2 },  // 2 left   (-x)
  { x: Math.PI / 2, y: 0 },  // 3 top    (+y)
  { x: -Math.PI / 2, y: 0 }, // 4 bottom (-y)
  { x: 0, y: Math.PI },      // 5 back   (-z)
];

// BoxGeometry material order: +x, -x, +y, -y, +z, -z
const MATERIAL_TO_CLUSTER = [1, 2, 3, 4, 0, 5];

function faceTexture(index, label, count) {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  const accent = "#" + COLORS[index % COLORS.length].toString(16).padStart(6, "0");

  ctx.fillStyle = "#0f110d";
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = "rgba(242,237,225,0.08)";
  ctx.lineWidth = 1;
  for (let i = 1; i < 8; i++) {
    const p = (size / 8) * i;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }

  ctx.strokeStyle = accent;
  ctx.globalAlpha = 0.7;
  ctx.strokeRect(26, 26, size - 52, size - 52);
  ctx.globalAlpha = 1;

  ctx.fillStyle = accent;
  ctx.font = "500 24px 'Courier New', monospace";
  ctx.fillText(String(index + 1).padStart(2, "0") + " / 06", 52, 92);

  ctx.fillStyle = "#f2ede1";
  ctx.font = "italic 54px Georgia, 'Times New Roman', serif";
  const words = label.split(" ");
  let line = "";
  let y = 210;
  words.forEach((word) => {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > size - 104 && line) {
      ctx.fillText(line, 52, y);
      y += 62;
      line = word;
    } else {
      line = test;
    }
  });
  if (line) ctx.fillText(line, 52, y);

  ctx.fillStyle = "rgba(242,237,225,0.55)";
  ctx.font = "400 20px 'Courier New', monospace";
  ctx.fillText(count.toUpperCase(), 52, size - 118);

  ctx.fillStyle = "rgba(126,196,176,0.8)";
  ctx.beginPath();
  ctx.arc(size - 70, size - 74, 6, 0, Math.PI * 2);
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function boot(host) {
  const stage = host.closest(".services-stage");
  if (!stage) return;
  let started = false;
  let disposed = false;

  const build = () => {
    if (started || !wide.matches) return;
    const clusters = Array.from(document.querySelectorAll(".service-cluster"));
    if (!clusters.length) return;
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
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 50);
    camera.position.set(0, 0.55, 6.4);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const key = new THREE.DirectionalLight(0xfff0dd, 2.1);
    key.position.set(3, 5, 4);
    scene.add(key);
    const jade = new THREE.PointLight(0x7ec4b0, 12, 16, 2);
    jade.position.set(-4, -2, 3);
    scene.add(jade);

    const float = new THREE.Group();
    scene.add(float);

    const cube = new THREE.Group();
    float.add(cube);

    const labels = clusters.slice(0, 6).map((el) => el.dataset.label || "Capability");
    const counts = clusters.slice(0, 6).map((el) => {
      const c = el.querySelector(".cluster-count");
      return c ? c.textContent : "";
    });

    const faceMaterials = [];
    for (let i = 0; i < 6; i++) {
      const clusterIndex = MATERIAL_TO_CLUSTER[i];
      faceMaterials.push(new THREE.MeshBasicMaterial({
        map: faceTexture(clusterIndex, labels[clusterIndex] || "Capability", counts[clusterIndex] || ""),
      }));
    }
    const box = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.15, 2.15), faceMaterials);
    cube.add(box);

    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(2.17, 2.17, 2.17)),
      new THREE.LineBasicMaterial({ color: 0xf2ede1, transparent: true, opacity: 0.35 })
    );
    cube.add(edges);

    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(2.5, 2.5, 2.5),
      new THREE.MeshBasicMaterial({ color: 0xd6935c, wireframe: true, transparent: true, opacity: 0.09 })
    );
    float.add(shell);

    const baseRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.95, 0.006, 6, 180),
      new THREE.MeshBasicMaterial({ color: 0xd6935c, transparent: true, opacity: 0.4 })
    );
    baseRing.rotation.x = Math.PI / 2;
    baseRing.position.y = -1.55;
    float.add(baseRing);

    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.003, 6, 160),
      new THREE.MeshBasicMaterial({ color: 0x7ec4b0, transparent: true, opacity: 0.25 })
    );
    halo.rotation.set(Math.PI / 2.4, 0.2, 0);
    float.add(halo);

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-10, -10);
    let target = FACE_ROTATION[0];
    let hoverFace = -1;

    const focus = (index) => {
      const i = Math.max(0, Math.min(FACE_ROTATION.length - 1, index));
      target = FACE_ROTATION[i];
    };

    const initial = clusters.findIndex((el) => el.classList.contains("is-active"));
    if (initial > 0) focus(initial);

    window.addEventListener("services:focus", (e) => {
      if (e.detail && Number.isFinite(e.detail.index)) focus(e.detail.index);
    });

    const canHover = window.matchMedia("(pointer: fine)").matches;

    const updatePointer = (clientX, clientY) => {
      const rect = host.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    if (canHover) {
      stage.addEventListener("pointermove", (e) => {
        updatePointer(e.clientX, e.clientY);
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObject(box, false)[0];
        hoverFace = hit ? hit.face.materialIndex : -1;
        stage.classList.toggle("is-face-hover", hoverFace >= 0);
      }, { passive: true });
      stage.addEventListener("pointerleave", () => {
        pointer.set(-10, -10);
        hoverFace = -1;
        stage.classList.remove("is-face-hover");
      });
      stage.addEventListener("click", (e) => {
        updatePointer(e.clientX, e.clientY);
        raycaster.setFromCamera(pointer, camera);
        const hit = raycaster.intersectObject(box, false)[0];
        if (hit) {
          const clusterIndex = MATERIAL_TO_CLUSTER[hit.face.materialIndex];
          window.dispatchEvent(new CustomEvent("services:select", { detail: { index: clusterIndex } }));
        }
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

    const renderFrame = () => {
      const t = (performance.now() - start) / 1000;

      cube.rotation.x += ((target.x + Math.sin(t * 0.4) * 0.02) - cube.rotation.x) * 0.045;
      cube.rotation.y += ((target.y + Math.sin(t * 0.33) * 0.03) - cube.rotation.y) * 0.045;

      float.position.y = Math.sin(t * 0.7) * 0.08;
      float.rotation.z = Math.sin(t * 0.25) * 0.015;
      shell.rotation.y -= 0.002;
      shell.rotation.x += 0.0008;
      halo.rotation.z += 0.003;
      baseRing.rotation.z += 0.0015;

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

    wide.addEventListener("change", (e) => {
      if (!e.matches) {
        disposed = true;
        if (raf) window.cancelAnimationFrame(raf);
        raf = 0;
        renderer.dispose();
        host.textContent = "";
      } else if (disposed) {
        disposed = false;
        started = false;
        build();
      }
    });
  };

  if (reduceMotion || !("IntersectionObserver" in window)) {
    let tries = 0;
    const warm = () => { build(); if (!started && tries++ < 40) setTimeout(warm, 250); };
    warm();
  } else {
    let retry = 0;
    const io = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) return;
      const attempt = () => {
        build();
        if (started) io.disconnect();
        else if (retry++ < 60) setTimeout(attempt, 250);
      };
      attempt();
    }, { rootMargin: "260px" });
    io.observe(host);
  }
}

let hostTries = 0;
const waitForHost = () => {
  const host = document.getElementById("services-3d");
  if (host) boot(host);
  else if (hostTries++ < 80) setTimeout(waitForHost, 150);
};
waitForHost();
