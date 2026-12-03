/* ==========================================================
   V3.1 "ATLAS" PROCESS RAIL — Three.js
   Ten workflow checkpoints on a spatial rail. The checkpoint
   that is centred in the viewport (set by main.js) lights up,
   and a pulse travels along the rail to it.
   Desktop-only; on mobile the timeline alone carries the story.
   ========================================================== */
import * as THREE from "../vendor/three/three.module.js";

const host = document.getElementById("process-3d");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wide = window.matchMedia("(min-width: 981px)");
const COPPER = 0xd6935c;
const JADE = 0x7ec4b0;
const BONE = 0xf2ede1;

if (host) {
  let started = false;

  const build = () => {
    if (started || !wide.matches || !host.clientHeight) return;
    const steps = document.querySelectorAll("#timeline .timeline-step");
    if (steps.length < 2) return;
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
    host.appendChild(renderer.domElement);

    const count = steps.length;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 40);
    camera.position.set(0.15, 0, 6.4);

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const key = new THREE.DirectionalLight(0xfff0dd, 1.6);
    key.position.set(2, 4, 5);
    scene.add(key);

    const root = new THREE.Group();
    scene.add(root);

    const points = [];
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1);
      points.push(new THREE.Vector3(
        Math.sin(i * 0.9) * 0.82,
        2.15 - t * 4.3,
        Math.cos(i * 1.15) * 0.34
      ));
    }
    const curve = new THREE.CatmullRomCurve3(points);

    const rail = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 160, 0.006, 5, false),
      new THREE.MeshBasicMaterial({ color: BONE, transparent: true, opacity: 0.16 })
    );
    root.add(rail);

    const nodeGeo = new THREE.IcosahedronGeometry(0.085, 0);
    const nodes = points.map((p, i) => {
      const mat = new THREE.MeshBasicMaterial({ color: BONE, transparent: true, opacity: 0.42 });
      const node = new THREE.Mesh(nodeGeo, mat);
      node.position.copy(p);
      root.add(node);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.16, 0.004, 4, 32),
        new THREE.MeshBasicMaterial({ color: COPPER, transparent: true, opacity: 0 })
      );
      halo.position.copy(p);
      halo.rotation.x = Math.PI / 2;
      node.userData.halo = halo;
      node.userData.index = i;
      root.add(halo);
      return node;
    });

    const pulse = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 12, 12),
      new THREE.MeshBasicMaterial({ color: JADE })
    );
    root.add(pulse);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.003, 4, 140),
      new THREE.MeshBasicMaterial({ color: JADE, transparent: true, opacity: 0.18 })
    );
    ring.rotation.set(1.2, 0.2, 0);
    root.add(ring);

    let active = 0;
    const sync = () => {
      let index = 0;
      steps.forEach((el, i) => { if (el.classList.contains("is-current")) index = i; });
      active = Math.max(0, Math.min(count - 1, index));
    };
    sync();
    window.addEventListener("process:step", (e) => {
      const i = Number(e.detail && e.detail.index);
      if (!Number.isNaN(i)) active = Math.max(0, Math.min(count - 1, i));
    });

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
    let pulseT = 0;

    const renderFrame = () => {
      const t = (performance.now() - start) / 1000;

      nodes.forEach((node, i) => {
        const on = i === active;
        const scaleTarget = on ? 2.1 : 1;
        node.scale.x += (scaleTarget - node.scale.x) * 0.08;
        node.scale.y = node.scale.z = node.scale.x;
        node.material.color.setHex(on ? COPPER : (i < active ? JADE : BONE));
        node.material.opacity = on ? 1 : (i < active ? 0.62 : 0.32);
        node.rotation.y += 0.008;

        const halo = node.userData.halo;
        halo.scale.setScalar(on ? 1 + Math.sin(t * 2.4) * 0.12 : 0.01);
        halo.material.opacity = on ? 0.75 : 0;
      });

      const targetT = count > 1 ? active / (count - 1) : 0;
      pulseT += (targetT - pulseT) * 0.05;
      const p = curve.getPointAt(Math.min(1, Math.max(0, pulseT)));
      pulse.position.copy(p);
      pulse.scale.setScalar(1 + Math.sin(t * 3) * 0.18);

      root.rotation.y += (Math.sin(t * 0.22) * 0.12 - root.rotation.y) * 0.03;
      root.rotation.x = Math.sin(t * 0.3) * 0.02;
      ring.rotation.z += 0.002;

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
    }, { rootMargin: "300px" });
    io.observe(host);
  }
}
