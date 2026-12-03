/* ==========================================================
   V3 "ATLAS" SKILLS STAGE — Three.js
   Background data-lattice behind the skill constellation.
   The active category (set by main.js) brightens its node.
   Lazy: the scene is only built when the stage scrolls in.
   ========================================================== */
import * as THREE from "../vendor/three/three.module.js";

const host = document.getElementById("skills-3d");
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const COPPER = 0xd6935c;
const JADE = 0x7ec4b0;
const BONE = 0xf2ede1;

if (host) {
  let started = false;

  const build = () => {
    if (started) return;
    if (host.parentElement.querySelectorAll(".stage-cat").length < 2) return;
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
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
    camera.position.set(0, 0.3, 7.2);

    scene.add(new THREE.AmbientLight(0xffffff, 0.35));
    const key = new THREE.DirectionalLight(0xfff0dd, 2.2);
    key.position.set(3, 5, 4);
    scene.add(key);
    const rim = new THREE.PointLight(JADE, 20, 14, 2);
    rim.position.set(-4, -2, 3);
    scene.add(rim);

    const root = new THREE.Group();
    root.rotation.set(0.35, -0.4, 0);
    scene.add(root);

    const lattice = new THREE.Mesh(
      new THREE.IcosahedronGeometry(2.35, 1),
      new THREE.MeshBasicMaterial({ color: BONE, wireframe: true, transparent: true, opacity: 0.055 })
    );
    root.add(lattice);

    const equator = new THREE.Mesh(
      new THREE.TorusGeometry(2.5, 0.004, 6, 180),
      new THREE.MeshBasicMaterial({ color: COPPER, transparent: true, opacity: 0.28 })
    );
    equator.rotation.set(1.35, 0.1, 0);
    root.add(equator);

    const knotMat = new THREE.MeshPhysicalMaterial({
      color: 0xb9793f,
      metalness: 1,
      roughness: 0.35,
      flatShading: true,
      envMapIntensity: 0.9,
    });
    const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.62, 0.14, 90, 8), knotMat);
    root.add(knot);

    /* The stage sits on a bone panel in light mode; metal without an env map
       reads as near-black there, so relax it and darken the wirework. */
    const isLight = () => document.documentElement.dataset.theme === "light";
    const applyTheme = () => {
      const light = isLight();
      lattice.material.color.setHex(light ? 0x2b2a20 : BONE);
      lattice.material.opacity = light ? 0.09 : 0.055;
      knotMat.metalness = light ? 0.35 : 1;
      knotMat.roughness = light ? 0.45 : 0.35;
    };
    applyTheme();
    new MutationObserver(applyTheme).observe(document.documentElement, {
      attributes: true, attributeFilter: ["data-theme"],
    });

    const nodeMat = new THREE.MeshBasicMaterial({ color: JADE, transparent: true, opacity: 0.55 });
    const cats = Array.from(host.parentElement.querySelectorAll(".stage-cat"));
    const nodeCount = Math.max(1, cats.length);
    const nodes = [];
    const nodeRadius = 2.65;
    for (let i = 0; i < nodeCount; i++) {
      const angle = (i / nodeCount) * Math.PI * 2 - Math.PI / 2;
      const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), nodeMat.clone());
      mesh.position.set(Math.cos(angle) * nodeRadius, Math.sin(i * 1.6) * 0.32, Math.sin(angle) * nodeRadius);
      mesh.userData.key = cats[i] ? cats[i].dataset.key : "";
      root.add(mesh);
      nodes.push(mesh);

      const halo = new THREE.Mesh(
        new THREE.TorusGeometry(0.2, 0.004, 4, 36),
        new THREE.MeshBasicMaterial({ color: COPPER, transparent: true, opacity: 0.12 })
      );
      halo.position.copy(mesh.position);
      halo.rotation.x = Math.PI / 2;
      mesh.userData.halo = halo;
      root.add(halo);
    }

    /* Active category index, mirrored from the DOM buttons */
    let active = -1;
    const sync = () => {
      const catsNow = host.parentElement.querySelectorAll(".stage-cat");
      active = -1;
      catsNow.forEach((el, i) => { if (el.classList.contains("is-active")) active = i; });
    };
    sync();

    const catWrap = host.parentElement.querySelector("#stage-categories");
    if (catWrap && "MutationObserver" in window) {
      new MutationObserver(sync).observe(catWrap, { subtree: true, attributes: true, attributeFilter: ["class"] });
    }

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

    /* Click / hover a 3D category node to drive the explorer */
    const stageEl = host.parentElement;
    const labelEl = document.getElementById("stage-3d-label");
    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2(-10, -10);
    let hovered = -1;

    const clearHover = () => {
      hovered = -1;
      stageEl.classList.remove("is-node-hover");
      if (labelEl) labelEl.hidden = true;
    };

    stageEl.addEventListener("pointermove", (e) => {
      if (e.target.closest("button, a, input, select, .stage-badge")) { clearHover(); return; }
      const rect = host.getBoundingClientRect();
      ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(nodes, false)[0];
      const next = hit ? nodes.indexOf(hit.object) : -1;
      if (next !== hovered) {
        hovered = next;
        stageEl.classList.toggle("is-node-hover", hovered >= 0);
        if (labelEl) {
          if (hovered >= 0 && cats[hovered]) {
            const text = cats[hovered].querySelector(".stage-cat-label");
            labelEl.textContent = cats[hovered].dataset.key ? (text ? text.textContent : "") : "";
            labelEl.hidden = false;
          } else {
            labelEl.hidden = true;
          }
        }
      }
    }, { passive: true });
    stageEl.addEventListener("pointerleave", clearHover);
    stageEl.addEventListener("click", (e) => {
      if (hovered < 0 || (e.target.closest && e.target.closest("button, a, input, select"))) return;
      const cat = cats[hovered];
      if (cat) cat.click();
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

    const renderFrame = () => {
      const t = (performance.now() - start) / 1000;

      root.rotation.y += 0.0016;
      root.rotation.x += ((0.35 + pointer.y * 0.3) - root.rotation.x) * 0.04;
      root.position.x += ((pointer.x * 0.35) - root.position.x) * 0.04;

      knot.rotation.x += 0.004;
      knot.rotation.z += 0.002;

      nodes.forEach((node, i) => {
        const isActive = i === active;
        const scaleTarget = isActive ? 2.1 : (i === hovered ? 1.6 : 1);
        node.scale.x += (scaleTarget - node.scale.x) * 0.08;
        node.scale.y = node.scale.z = node.scale.x;
        const light = isLight();
        node.material.color.setHex(isActive ? COPPER : (i === hovered ? (light ? 0x15160f : BONE) : (light ? 0x3f8f7d : JADE)));
        const idle = (light ? 0.72 : 0.42) + Math.sin(t * 1.4 + i) * 0.12;
        node.material.opacity = isActive ? 0.95 : (i === hovered ? 0.9 : idle);
        node.rotation.y += 0.01;

        const halo = node.userData.halo;
        if (halo) {
          halo.scale.setScalar(isActive ? 1 + Math.sin(t * 2) * 0.1 : (i === hovered ? 1.15 : 0.75));
          halo.material.opacity = isActive ? 0.55 : (i === hovered ? 0.5 : 0.1);
          halo.rotation.z += 0.004;
        }
      });

      if (labelEl && hovered >= 0 && nodes[hovered]) {
        const probe = new THREE.Vector3();
        nodes[hovered].getWorldPosition(probe);
        probe.project(camera);
        const w = host.clientWidth;
        const h = host.clientHeight;
        labelEl.style.transform =
          "translate(" + ((probe.x * 0.5 + 0.5) * w).toFixed(1) + "px," +
          ((-probe.y * 0.5 + 0.5) * h).toFixed(1) + "px) translate(-50%, -165%)";
      }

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
    }, { rootMargin: "220px" });
    io.observe(host);
  }
}
