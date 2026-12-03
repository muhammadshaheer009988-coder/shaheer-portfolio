/* ==========================================================
   MUHAMMAD SHAHEER — PORTFOLIO ENGINE V2
   Vanilla JS · no dependencies · config-driven
   Public content is hydrated from /api/content when the Node
   backend is present, with config.js as the honest fallback.
   ========================================================== */
(function () {
  "use strict";

  const CFG = window.SITE_CONFIG;
  if (!CFG) {
    console.error("SITE_CONFIG missing — check assets/js/config.js");
    return;
  }

  const I = CFG.identity || {};
  const S = CFG.socials || {};
  const SITE = CFG.site || {};
  const CONTACT = CFG.contact || {};
  const BRIEF = CFG.brief || {};
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let remoteTheme = null;
  let remoteCopy = {};
  let remoteSections = null;
  let pendingProject = "";

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

  function h(tag, attrs, ...kids) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === "class") node.className = v;
        else if (k === "text") node.textContent = v;
        else if (k === "html") node.innerHTML = v;
        else if (k === "dataset") Object.assign(node.dataset, v);
        else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
        else node.setAttribute(k, v === true ? "" : v);
      }
    }
    kids.flat().forEach((kid) => {
      if (kid == null || kid === false) return;
      node.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    });
    return node;
  }

  const icon = (name, cls) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("aria-hidden", "true");
    if (cls) svg.setAttribute("class", cls);
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#icon-" + name);
    svg.append(use);
    return svg;
  };

  const isUrl = (v) => typeof v === "string" && /^https?:\/\//i.test(v.trim());
  const waLink = (num) => {
    const digits = String(num || "").replace(/\D/g, "");
    return digits ? "https://wa.me/" + digits : "";
  };
  const cleanUrl = (v) => String(v || "").replace(/\/+$/, "");
  const truthy = (v) => v === true || v === 1 || v === "1" || v === "true";
  const enabledSkill = (s) => s && s.enabled !== false && s.enabled !== 0 && s.enabled !== "0";

  /* ----------------------------------------------------------
     REMOTE CONTENT (optional backend)
     ---------------------------------------------------------- */
  async function loadContent() {
    const endpoint = (SITE.contentEndpoint || "").trim();
    if (!endpoint) return null;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2600);
    try {
      const res = await fetch(endpoint, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
        cache: "no-store",
      });
      window.clearTimeout(timer);
      if (!res.ok) return null;
      const data = await res.json();
      return data && (data.content || data.profile || data.settings) ? data : null;
    } catch (err) {
      window.clearTimeout(timer);
      return null;
    }
  }

  function mergeProfile(profile) {
    if (!profile || typeof profile !== "object") return;
    const map = {
      name: "name", monogram: "monogram", title: "title", tagline: "tagline",
      description: "description", heroHeadline: "heroHeadline", heroText: "heroText",
      availability: "availability", email: "email", phone: "phone", photo: "photo",
      cv: "cv", location: "location",
    };
    Object.entries(map).forEach(([src, target]) => {
      if (profile[src] != null && String(profile[src]).trim() !== "") I[target] = profile[src];
    });
    if (Array.isArray(profile.positions) && profile.positions.length) I.positions = profile.positions;
  }

  function normalizeSkill(s) {
    return {
      name: s.name,
      icon: s.icon || "code",
      description: s.description || "",
      enabled: enabledSkill(s),
      learning: truthy(s.learning) || truthy(s.learningStatus) || truthy(s.learning_status),
      experience: s.experience || s.experienceDescription || "",
    };
  }

  function applyRemoteContent(data) {
    if (!data) return;
    const content = data.content || {};
    mergeProfile(data.profile || content.profile);

    if (data.settings) {
      const st = data.settings;
      if (st.socials && typeof st.socials === "object") Object.assign(S, st.socials);
      if (st.siteTitle) CFG.seo.title = st.siteTitle;
      if (st.seoDescription) CFG.seo.description = st.seoDescription;
      if (st.seoTitle) CFG.seo.title = st.seoTitle;
      if (st.seoKeywords) {
        CFG.seo.keywords = String(st.seoKeywords).split(",").map((k) => k.trim()).filter(Boolean);
      }
      if (st.ogImage) CFG.seo.ogImage = st.ogImage;
      if (st.contactEmail) I.email = st.contactEmail;
      if (st.contactPhone) I.phone = st.contactPhone;
      if (st.availability) I.availability = st.availability;
      if (st.themeDefault === "light" || st.themeDefault === "dark") remoteTheme = st.themeDefault;
      if (st.aboutText) I.aboutText = st.aboutText;
      remoteCopy = {
        footerTagline: st.footerTagline || "",
        footerNote: st.footerNote || "",
        contactIntro: st.contactIntro || "",
        responseTime: st.responseTime || "",
      };
      if (st.showSections && typeof st.showSections === "object") remoteSections = st.showSections;
    }

    if (Array.isArray(content.skills) && content.skills.length) {
      const map = {};
      (CFG.skillCategories || []).forEach((c) => (map[c.key] = []));
      const byLabel = {};
      (CFG.skillCategories || []).forEach((c) => (byLabel[String(c.label).toLowerCase()] = c.key));
      content.skills.forEach((raw) => {
        if (!raw || !raw.name) return;
        let key = raw.categoryKey || raw.category_key || raw.category;
        if (!map[key]) key = byLabel[String(key || "").toLowerCase()];
        if (!map[key]) return;
        map[key].push(normalizeSkill(raw));
      });
      const total = Object.values(map).reduce((a, list) => a + list.length, 0);
      if (total) CFG.skills = map;
    }

    if (Array.isArray(content.services)) {
      CFG.services = content.services.filter((s) => s && s.enabled !== false).map((s) => ({
        slug: s.slug,
        icon: s.icon || "settings",
        title: s.title,
        text: s.text || s.description || "",
        features: Array.isArray(s.features) ? s.features : [],
        stack: Array.isArray(s.stack) ? s.stack : (Array.isArray(s.technologies) ? s.technologies : []),
      }));
    }

    if (Array.isArray(content.projects)) {
      CFG.projects = content.projects.filter((p) => p && p.enabled !== false);
    }

    if (Array.isArray(content.certificates)) {
      CFG.certificates = content.certificates.filter((c) => c && c.enabled !== false);
    }

    if (Array.isArray(content.experience)) CFG.experience = content.experience;
    if (Array.isArray(content.education)) CFG.education = content.education;
    if (Array.isArray(content.process)) CFG.process = content.process;
    if (Array.isArray(content.strengths)) CFG.strengths = content.strengths;

    if (content.brief && typeof content.brief === "object") {
      if (content.brief.title) BRIEF.title = content.brief.title;
      if (content.brief.intro) BRIEF.intro = content.brief.intro;
    }
  }

  /* ----------------------------------------------------------
     PERSONAL DETAILS
     ---------------------------------------------------------- */
  function applyIdentity() {
    const fullName = I.name || "Muhammad Shaheer";
    document.querySelectorAll("[data-name]").forEach((n) => (n.textContent = fullName));
    document.querySelectorAll("[data-monogram]").forEach((n) => (n.textContent = I.monogram || "MS"));

    const loaderMono = $("#loader-monogram");
    if (loaderMono) loaderMono.textContent = I.monogram || "MS";

    const parts = fullName.trim().split(/\s+/);
    const first = $("[data-first-name]");
    const last = $("[data-last-name]");
    if (first) first.textContent = parts[0] || fullName;
    if (last) last.textContent = parts.slice(1).join(" ") || "";

    const eb = $(".hero-eyebrow");
    if (eb) eb.textContent = (I.title || "Full Stack Web Developer") + " — " + (I.location || "Pakistan");
    $$(".brand-role").forEach((n) => { if (I.title) n.textContent = I.title; });

    const sub = $(".hero-sub");
    if (sub && I.heroText) sub.textContent = I.heroText;

    const headline = $("#hero-headline");
    if (headline && I.heroHeadline) {
      const words = String(I.heroHeadline).trim().split(/\s+/);
      headline.textContent = "";
      if (words.length > 2) {
        headline.append(document.createTextNode(words.slice(0, -2).join(" ") + " "));
        headline.append(h("span", { class: "accent", text: words.slice(-2).join(" ") }));
      } else {
        headline.append(h("span", { class: "accent", text: words.join(" ") }));
      }
    }

    const aboutDescription = $("#about-description");
    if (aboutDescription) aboutDescription.textContent = I.aboutText || I.description || aboutDescription.textContent;

    const avail = $("[data-availability]");
    if (avail && I.availability) avail.textContent = I.availability;

    const footerTagline = $("[data-footer-tagline]");
    if (footerTagline && remoteCopy.footerTagline) footerTagline.textContent = remoteCopy.footerTagline;
    const footerNote = $("[data-footer-note]");
    if (footerNote && remoteCopy.footerNote) footerNote.textContent = remoteCopy.footerNote;
    const contactIntro = $("[data-contact-intro]");
    if (contactIntro && remoteCopy.contactIntro) contactIntro.textContent = remoteCopy.contactIntro;

    const loc = $("[data-location]");
    if (loc && I.location) loc.textContent = I.location;

    const roles = $("#hero-roles");
    if (roles && Array.isArray(I.positions)) {
      roles.textContent = "";
      I.positions.forEach((role) => roles.append(h("span", { class: "role-chip", text: role })));
    }

    if (I.photo) {
      const portrait = $(".about-portrait");
      const mono = $(".portrait-monogram");
      if (portrait && !$(".about-portrait > img")) {
        const img = h("img", { src: I.photo, alt: "Portrait of " + fullName, loading: "lazy" });
        portrait.insertBefore(img, portrait.firstChild);
        if (mono) mono.remove();
      }
    }

    if (I.cv) {
      const wrap = $("#about-cv");
      const view = $("#cv-view");
      const dl = $("#cv-download");
      if (wrap && view && dl) {
        wrap.hidden = false;
        view.href = I.cv;
        dl.href = I.cv;
        dl.setAttribute("download", I.cv.split("/").pop() || "Muhammad-Shaheer-CV.pdf");
      }
    }

    const year = $("#year");
    if (year) year.textContent = new Date().getFullYear();

    document.title = (CFG.seo && CFG.seo.title) || fullName + " — Full Stack Web Developer";

    const desc = (CFG.seo && CFG.seo.description) || "";
    const setMeta = (selector, attr, value) => {
      const el = document.querySelector(selector);
      if (el && value) el.setAttribute(attr, value);
    };
    if (desc) {
      setMeta('meta[name="description"]', "content", desc);
      setMeta('meta[property="og:description"]', "content", desc);
      setMeta('meta[name="twitter:description"]', "content", desc);
    }
    const base = cleanUrl(SITE.url || "");
    if (base) {
      const canonical = $('link[rel="canonical"]');
      if (canonical) canonical.href = base + "/";
      setMeta('meta[property="og:url"]', "content", base + "/");
      const ogImg = (CFG.seo && CFG.seo.ogImage) || "assets/img/hero-v3.jpg";
      const absImg = /^https?:\/\//i.test(ogImg) ? ogImg : base + "/" + ogImg.replace(/^\//, "");
      setMeta('meta[property="og:image"]', "content", absImg);
      setMeta('meta[name="twitter:image"]', "content", absImg);
    }
    setMeta('meta[property="og:title"]', "content", (CFG.seo && CFG.seo.title) || document.title);
    setMeta('meta[name="twitter:title"]', "content", (CFG.seo && CFG.seo.title) || document.title);

    if (BRIEF.title) {
      const t = $("#brief-title");
      if (t) t.textContent = BRIEF.title;
    }
    if (BRIEF.intro) {
      const intro = $("#brief-intro");
      if (intro) intro.textContent = BRIEF.intro;
    }
  }

  /* ----------------------------------------------------------
     SOCIAL + CONTACT LINKS
     ---------------------------------------------------------- */
  function socialEntries() {
    const list = [];
    if (isUrl(S.linkedin)) list.push({ key: "linkedin", label: "LinkedIn", url: S.linkedin.trim() });
    if (isUrl(S.facebook)) list.push({ key: "facebook", label: "Facebook", url: S.facebook.trim() });
    if (isUrl(S.github)) list.push({ key: "github", label: "GitHub", url: S.github.trim() });
    if (isUrl(S.twitter)) list.push({ key: "twitter", label: "X / Twitter", url: S.twitter.trim() });
    if (waLink(S.whatsapp)) list.push({ key: "whatsapp", label: "WhatsApp", url: waLink(S.whatsapp) });
    return list;
  }

  function renderSocials() {
    const entries = socialEntries();
    const footer = $("#footer-socials");
    const mobile = $("#mobile-socials");
    const connect = $("#footer-connect");
    const fab = $("#whatsapp-fab");

    if (footer) {
      footer.textContent = "";
      entries.forEach((s) => {
        footer.append(h("a", { href: s.url, target: "_blank", rel: "noopener", "aria-label": s.label, title: s.label }, icon(s.key)));
      });
      if (!entries.length) {
        footer.append(h("a", { href: "#contact", "aria-label": "Contact", title: "Contact" }, icon("mail")));
      }
    }
    if (mobile) {
      mobile.textContent = "";
      entries.forEach((s) => {
        mobile.append(h("a", { href: s.url, target: "_blank", rel: "noopener", text: s.label }));
      });
    }
    if (connect) {
      if (I.email) {
        connect.append(h("li", null, h("a", { href: "mailto:" + I.email, text: I.email })));
      }
      entries.filter((s) => s.key !== "whatsapp").forEach((s) => {
        connect.append(h("li", null, h("a", { href: s.url, target: "_blank", rel: "noopener", text: s.label + " ↗" })));
      });
      if (waLink(S.whatsapp)) {
        connect.append(h("li", null, h("a", { href: waLink(S.whatsapp), target: "_blank", rel: "noopener", text: "WhatsApp Chat ↗" })));
      }
      connect.append(h("li", null, h("a", { href: "#brief", text: "Start a project brief" })));
      connect.append(h("li", null, h("a", { href: "#contact", text: "Send a message" })));
    }
    if (fab && waLink(S.whatsapp)) {
      fab.href = waLink(S.whatsapp);
      fab.hidden = false;
    }
  }

  function renderContactList() {
    const wrap = $("#contact-list");
    if (!wrap) return;
    wrap.textContent = "";
    const rows = [];
    const addRow = (ico, k, v, href, external, copyValue) => {
      const value = href
        ? h("a", {
            class: "v",
            href,
            target: external ? "_blank" : null,
            rel: external ? "noopener" : null,
            text: v,
          })
        : h("span", { class: "v", text: v });
      const txt = h("div", { class: "txt" }, h("span", { class: "k", text: k }), value);
      if (copyValue) {
        txt.append(
          h("button", {
            class: "copy-btn",
            type: "button",
            "aria-label": "Copy " + k,
            text: "Copy",
            onclick: async (event) => {
              const btn = event.currentTarget;
              try {
                await navigator.clipboard.writeText(copyValue);
                btn.textContent = "Copied";
                toast(k + " copied to clipboard.", "success");
                window.setTimeout(() => { btn.textContent = "Copy"; }, 1800);
              } catch {
                toast("Copy blocked by the browser.", "error");
              }
            },
          })
        );
      }
      rows.push(h("div", { class: "contact-row" }, h("span", { class: "ico" }, icon(ico)), txt));
    };

    if (I.email) addRow("mail", "Email", I.email, "mailto:" + I.email, false, I.email);
    if (isUrl(S.linkedin)) addRow("linkedin", "LinkedIn", S.linkedin.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""), S.linkedin, true);
    if (isUrl(S.facebook)) addRow("facebook", "Facebook", S.facebook.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""), S.facebook, true);
    if (isUrl(S.github)) addRow("github", "GitHub", S.github.replace(/^https?:\/\/(www\.)?/i, "").replace(/\/$/, ""), S.github, true);
    if (waLink(S.whatsapp)) addRow("whatsapp", "WhatsApp", I.phone || "Chat on WhatsApp", waLink(S.whatsapp), true, I.phone ? I.phone.replace(/\s/g, "") : "");
    if (I.phone && !waLink(S.whatsapp)) addRow("whatsapp", "Phone", I.phone, "tel:" + I.phone.replace(/\s/g, ""), false, I.phone.replace(/\s/g, ""));
    if (remoteCopy.responseTime) addRow("clock", "Response time", remoteCopy.responseTime, "", false);

    if (!rows.length) {
      rows.push(
        h("div", { class: "contact-row" },
          h("span", { class: "ico" }, icon("info")),
          h("div", { class: "txt" },
            h("span", { class: "k", text: "Direct links" }),
            h("span", { class: "v contact-unavailable", text: "Email & social links will appear here once added in the admin dashboard." })
          )
        )
      );
    }
    wrap.append(...rows);
  }

  /* ----------------------------------------------------------
     THEME
     ---------------------------------------------------------- */
  function applyTheme(theme, persist) {
    const next = theme === "light" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    const btn = $("#theme-toggle");
    if (btn) {
      const sun = $(".icon-sun", btn);
      const moon = $(".icon-moon", btn);
      const isLight = next === "light";
      if (sun) sun.style.display = isLight ? "none" : "block";
      if (moon) moon.style.display = isLight ? "block" : "none";
      btn.setAttribute("aria-label", isLight ? "Switch to dark theme" : "Switch to light theme");
      btn.setAttribute("title", isLight ? "Switch to dark theme" : "Switch to light theme");
    }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", next === "light" ? "#F1EDE3" : "#0C0D0B");
    if (persist) {
      try { localStorage.setItem("ms-theme", next); } catch (e) { /* storage blocked */ }
    }
  }

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem("ms-theme"); } catch (e) { /* ignore */ }
    const initial = saved === "light" || saved === "dark" ? saved : (remoteTheme || "dark");
    applyTheme(initial, false);
    const btn = $("#theme-toggle");
    if (btn) {
      btn.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme");
        applyTheme(current === "light" ? "dark" : "light", true);
        toast(current === "light" ? "Dark mode enabled" : "Light mode enabled", "info");
      });
    }
  }

  /* ----------------------------------------------------------
     LOADER
     ---------------------------------------------------------- */
  function initLoader() {
    const loader = $("#loader");
    if (!loader) return () => {};
    document.documentElement.style.overflow = "hidden";
    const label = $("#loader-label");
    const messages = ["Calibrating environment", "Assembling 3D systems", "Syncing portfolio data", "Preparing interface"];
    let idx = 0;
    const ticker = window.setInterval(() => {
      idx = (idx + 1) % messages.length;
      if (label) label.textContent = messages[idx];
    }, 700);

    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearInterval(ticker);
      loader.classList.add("is-done");
      document.documentElement.style.overflow = "";
      window.setTimeout(() => loader.setAttribute("hidden", ""), 900);
    };
    window.setTimeout(finish, 4200); // safety net if boot fails
    return finish;
  }

  /* ----------------------------------------------------------
     NAVIGATION
     ---------------------------------------------------------- */
  function initNav() {
    const nav = $("#nav");
    const hamburger = $("#hamburger");
    const menu = $("#mobile-menu");
    const progress = $("#scroll-progress");
    const topBtn = $("#back-to-top");

    const setScrolled = () => {
      const y = window.scrollY || 0;
      if (nav) nav.classList.toggle("is-scrolled", y > 24);
      document.body.classList.toggle("scrolled", y > 600);
      if (progress) {
        const max = document.documentElement.scrollHeight - window.innerHeight;
        progress.style.transform = "scaleX(" + (max > 0 ? clamp(y / max, 0, 1) : 0) + ")";
      }
    };
    setScrolled();
    window.addEventListener("scroll", setScrolled, { passive: true });

    const closeMenu = () => {
      document.body.classList.remove("menu-open");
      document.documentElement.style.overflow = "";
      if (hamburger) {
        hamburger.setAttribute("aria-expanded", "false");
        hamburger.setAttribute("aria-label", "Open menu");
      }
      if (menu) menu.setAttribute("aria-hidden", "true");
    };
    const openMenu = () => {
      document.body.classList.add("menu-open");
      document.documentElement.style.overflow = "hidden";
      if (hamburger) {
        hamburger.setAttribute("aria-expanded", "true");
        hamburger.setAttribute("aria-label", "Close menu");
      }
      if (menu) menu.setAttribute("aria-hidden", "false");
    };
    if (hamburger) {
      hamburger.addEventListener("click", () => {
        document.body.classList.contains("menu-open") ? closeMenu() : openMenu();
      });
    }
    $$(".mobile-link").forEach((a) => a.addEventListener("click", closeMenu));
    window.addEventListener("resize", () => { if (window.innerWidth > 980) closeMenu(); });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && document.body.classList.contains("menu-open")) closeMenu();
    });

    if (topBtn) {
      topBtn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }));
    }

    const links = $$(".nav-link");
    const targets = ["home", "about", "skills", "services", "projects", "process", "certificates", "brief", "contact"]
      .map((id) => document.getElementById(id))
      .filter((el) => el && !el.hidden);
    const spy = () => {
      let activeId = "home";
      const line = window.scrollY + window.innerHeight * 0.32;
      targets.forEach((sec) => { if (sec.offsetTop <= line) activeId = sec.id; });
      links.forEach((l) => {
        const isActive = l.getAttribute("href") === "#" + activeId;
        l.classList.toggle("is-active", isActive);
        if (isActive) l.setAttribute("aria-current", "true");
        else l.removeAttribute("aria-current");
      });
    };
    spy();
    window.addEventListener("scroll", spy, { passive: true });
  }

  /* ----------------------------------------------------------
     REVEAL ANIMATIONS
     ---------------------------------------------------------- */
  function initReveal() {
    const items = $$("[data-reveal]");
    if (!items.length) return;
    if (reducedMotion || !("IntersectionObserver" in window)) {
      items.forEach((el) => el.classList.add("is-revealed"));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-revealed");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -60px 0px" });
    items.forEach((el) => io.observe(el));
    const sweep = () => {
      const line = window.innerHeight * 0.95;
      items.forEach((el) => {
        if (el.classList.contains("is-revealed")) return;
        const r = el.getBoundingClientRect();
        if (r.top < line) {
          el.classList.add("is-revealed");
          io.unobserve(el);
        }
      });
    };
    let queued = false;
    window.addEventListener("scroll", () => {
      if (queued) return;
      queued = true;
      window.requestAnimationFrame(() => { queued = false; sweep(); });
    }, { passive: true });
    window.addEventListener("load", sweep, { once: true });
    setTimeout(sweep, 800);
  }

  /* ----------------------------------------------------------
     CUSTOM CURSOR
     ---------------------------------------------------------- */
  function initCursor() {
    if (reducedMotion || !window.matchMedia("(pointer: fine)").matches) return;
    const dot = $("#cursor-dot");
    const ring = $("#cursor-ring");
    if (!dot || !ring) return;
    document.body.classList.add("has-cursor");
    let mx = window.innerWidth / 2, my = window.innerHeight / 2;
    let rx = mx, ry = my;

    document.addEventListener("mousemove", (e) => {
      mx = e.clientX; my = e.clientY;
      dot.style.transform = "translate(" + mx + "px," + my + "px)";
    }, { passive: true });

    const loop = () => {
      rx += (mx - rx) * 0.16;
      ry += (my - ry) * 0.16;
      ring.style.transform = "translate(" + rx + "px," + ry + "px)";
      window.requestAnimationFrame(loop);
    };
    loop();

    const selector = "a, button, .project-card, .service-card, .cert-card, .skill-chip-btn, .stage-cat, .stage-skill, input, select, textarea, .brief-feature";
    document.addEventListener("mouseover", (e) => {
      if (e.target.closest && e.target.closest(selector)) document.body.classList.add("cursor-hover");
    });
    document.addEventListener("mouseout", (e) => {
      if (e.target.closest && e.target.closest(selector)) document.body.classList.remove("cursor-hover");
    });
    document.addEventListener("mouseleave", () => document.body.classList.remove("cursor-hover"));
  }

  /* ----------------------------------------------------------
     HERO PARALLAX
     ---------------------------------------------------------- */
  function initHeroParallax() {
    const hero = $("#home");
    const visual = $(".hero-visual");
    if (!hero || !visual || reducedMotion || !window.matchMedia("(pointer: fine)").matches) return;
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
    hero.addEventListener("pointermove", (e) => {
      const rect = hero.getBoundingClientRect();
      tx = (e.clientX - rect.left) / rect.width - 0.5;
      ty = (e.clientY - rect.top) / rect.height - 0.5;
      visual.style.setProperty("--mx", tx.toFixed(4));
      visual.style.setProperty("--my", ty.toFixed(4));
      if (!raf) raf = window.requestAnimationFrame(() => {
        cx += (tx - cx) * 0.08;
        cy += (ty - cy) * 0.08;
        visual.style.setProperty("--px", cx.toFixed(4));
        visual.style.setProperty("--py", cy.toFixed(4));
        raf = 0;
      });
    }, { passive: true });
    hero.addEventListener("pointerleave", () => {
      visual.style.setProperty("--px", "0");
      visual.style.setProperty("--py", "0");
    });
  }

  /* ----------------------------------------------------------
     SPATIAL POLISH — 3D tilt for capability + case cards,
     plus the chapter rail that tracks the active section.
     ---------------------------------------------------------- */
  function initTilt() {
    if (reducedMotion || !window.matchMedia("(pointer: fine)").matches) return;
    const MAX = 3.4;
    document.addEventListener("pointermove", (e) => {
      const el = e.target.closest && e.target.closest("[data-tilt]");
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      el.style.setProperty("--ty", (x * MAX * 2).toFixed(2) + "deg");
      el.style.setProperty("--tx", (-y * MAX * 1.6).toFixed(2) + "deg");
      el.style.setProperty("--gx", ((x + 0.5) * 100).toFixed(1) + "%");
      el.style.setProperty("--gy", ((y + 0.5) * 100).toFixed(1) + "%");
    }, { passive: true });
    document.addEventListener("pointerout", (e) => {
      const el = e.target.closest && e.target.closest("[data-tilt]");
      if (el && !el.contains(e.relatedTarget)) {
        el.style.setProperty("--tx", "0deg");
        el.style.setProperty("--ty", "0deg");
      }
    }, { passive: true });
  }

  function initChapterRail() {
    const rail = $("#chapter-rail");
    if (!rail) return;
    const links = $$("a[data-chapter]", rail);
    const map = new Map();
    links.forEach((a) => {
      const section = document.getElementById(a.dataset.chapter);
      if (section) map.set(section, a);
    });
    const setActive = (id) => {
      links.forEach((a) => a.classList.toggle("is-active", a.dataset.chapter === id));
    };
    if (!("IntersectionObserver" in window)) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          setActive(entry.target.id);
          entry.target.classList.add("is-inview");
        }
      });
    }, { rootMargin: "-38% 0px -50% 0px", threshold: 0 });
    map.forEach((_, section) => io.observe(section));
    const revealIo = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) entry.target.classList.add("is-inview"); });
    }, { rootMargin: "0px 0px -12% 0px", threshold: 0.05 });
    $$("main > .section, .hero").forEach((s) => revealIo.observe(s));
    setActive("home");
  }

  /* ----------------------------------------------------------
     SKILLS EXPLORER
     ---------------------------------------------------------- */
  function initSkillsExplorer() {
    const stage = $("#skill-stage");
    const stageCatsWrap = $("#stage-categories");
    const stageSkillsWrap = $("#stage-skills");
    const links = $("#skill-links");
    const tabs = $("#skill-tabs");
    const chipsWrap = $("#skill-chips");
    const title = $("#skill-panel-title");
    const count = $("#skill-panel-count");
    const search = $("#skill-search");
    const searchClear = $("#skill-search-clear");
    const stageBadge = $("#stage-badge-text");
    const coreLabel = $("#skill-core-label");
    const learningCount = $("#skills-learning-count");
    const detail = $("#skill-detail");
    if (!tabs || !chipsWrap) return;

    const categories = (CFG.skillCategories || []).filter((c) => {
      const list = (CFG.skills && CFG.skills[c.key]) || [];
      return list.some(enabledSkill);
    });
    if (!categories.length) {
      chipsWrap.append(h("p", { class: "form-status is-info", text: "Skills will appear here once enabled in the admin dashboard." }));
      return;
    }

    const getList = (key) => ((CFG.skills && CFG.skills[key]) || []).filter(enabledSkill);
    const totalSkills = categories.reduce((a, c) => a + getList(c.key).length, 0);
    const totalLearning = categories.reduce((a, c) => a + getList(c.key).filter((s) => s.learning).length, 0);
    const catByKey = {};
    categories.forEach((c) => (catByKey[c.key] = c));

    let activeKey = categories[0].key;
    let query = "";
    let activeSkill = null;

    if (stageBadge) stageBadge.textContent = categories.length + " categories · " + totalSkills + " published skills";
    if (learningCount && totalLearning) learningCount.textContent = totalLearning + " " + (totalLearning === 1 ? "skill is" : "skills are") + " marked as currently learning.";

    const detailIcon = $("#skill-detail-icon");
    const detailName = $("#skill-detail-name");
    const detailCat = $("#skill-detail-cat");
    const detailDesc = $("#skill-detail-desc");
    const detailMeta = $("#skill-detail-meta");

    function showSkill(key, skill) {
      activeSkill = skill;
      if (!detail) return;
      if (detailName) detailName.textContent = skill.name;
      if (detailDesc) detailDesc.textContent = skill.description || "Part of the verified professional stack.";
      if (detailCat) detailCat.textContent = catByKey[key] ? catByKey[key].label : "";
      if (detailIcon) {
        detailIcon.textContent = "";
        detailIcon.append(icon(skill.icon || "code"));
      }
      if (detailMeta) {
        detailMeta.textContent = "";
        detailMeta.append(h("span", { class: "skill-badge is-published", text: "Published" }));
        if (skill.learning) detailMeta.append(h("span", { class: "skill-badge is-learning", text: "Currently learning" }));
        if (skill.experience) detailMeta.append(h("span", { class: "skill-exp", text: skill.experience }));
      }
      detail.hidden = false;
      const rect = detail.getBoundingClientRect();
      if (rect.bottom > window.innerHeight - 24) {
        detail.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest" });
      }
    }

    function closeDetail() {
      if (detail) detail.hidden = true;
      activeSkill = null;
    }

    /* category tabs */
    const tabEls = new Map();
    categories.forEach((cat, i) => {
      const btn = h("button", {
        class: "skill-tab" + (i === 0 ? " is-active" : ""),
        type: "button",
        role: "tab",
        "aria-selected": i === 0 ? "true" : "false",
        dataset: { key: cat.key },
      },
        h("span", { class: "tab-ico" }, icon(cat.icon || "code")),
        h("span", { class: "tab-label", text: cat.label }),
      );
      btn.addEventListener("click", () => selectCategory(cat.key));
      tabs.append(btn);
      tabEls.set(cat.key, btn);
    });

    /* stage category constellation */
    const STAGE_SHORT = {
      frontend: "Frontend", backend: "Backend", databases: "Database",
      security: "Security", fullstack: "Full Stack", apis: "APIs",
      devops: "DevOps", engineering: "Engineering", design: "Design", tools: "Tools",
    };
    const stageCatEls = new Map();
    categories.forEach((cat) => {
      const btn = h("button", {
        class: "stage-cat",
        type: "button",
        "aria-label": cat.label + " skills",
        title: cat.label,
        dataset: { key: cat.key },
      },
        h("span", { class: "stage-cat-ico" }, icon(cat.icon || "code")),
        h("span", { class: "stage-cat-label", text: STAGE_SHORT[cat.key] || cat.label }),
      );
      btn.addEventListener("click", () => selectCategory(cat.key));
      if (stageCatsWrap) stageCatsWrap.append(btn);
      stageCatEls.set(cat.key, btn);
    });

    let stageSkillEls = [];
    let stageSkillData = [];

    function rebuildStageSkills() {
      if (!stageSkillsWrap) return;
      stageSkillsWrap.textContent = "";
      stageSkillEls = [];
      stageSkillData = [];
      const list = getList(activeKey).slice(0, 12);
      list.forEach((skill, i) => {
        const btn = h("button", {
          class: "stage-skill",
          type: "button",
          "aria-label": "View " + skill.name + " details",
          dataset: { index: i },
        },
          h("span", { class: "stage-skill-dot" }),
          h("span", { class: "stage-skill-name", text: skill.name }),
        );
        btn.addEventListener("click", () => showSkill(activeKey, skill));
        stageSkillsWrap.append(btn);
        stageSkillEls.push(btn);
        stageSkillData.push(skill);
      });

      if (links) {
        links.textContent = "";
        const defs = document.createElementNS("http://www.w3.org/2000/svg", "defs");
        const grad = document.createElementNS("http://www.w3.org/2000/svg", "linearGradient");
        grad.setAttribute("id", "skillLinkGrad");
        grad.setAttribute("x1", "0%"); grad.setAttribute("y1", "0%");
        grad.setAttribute("x2", "100%"); grad.setAttribute("y2", "100%");
        const s1 = document.createElementNS("http://www.w3.org/2000/svg", "stop");
        s1.setAttribute("offset", "0%"); s1.setAttribute("stop-color", "#D6935C");
        const s2 = document.createElementNS("http://www.w3.org/2000/svg", "stop");
        s2.setAttribute("offset", "100%"); s2.setAttribute("stop-color", "#7EC4B0");
        grad.append(s1, s2);
        defs.append(grad);
        links.append(defs);
        stageSkillEls.forEach(() => {
          const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
          line.setAttribute("stroke", "url(#skillLinkGrad)");
          line.setAttribute("stroke-width", "1");
          line.setAttribute("stroke-opacity", "0.3");
          links.append(line);
        });
      }
    }

    /* panel */
    function renderPanel() {
      chipsWrap.textContent = "";
      closeDetail();
      let list;
      let heading;
      let counter;

      if (query) {
        const q = query.toLowerCase();
        list = [];
        categories.forEach((cat) => {
          getList(cat.key).forEach((s) => {
            if ((s.name + " " + (s.description || "") + " " + cat.label).toLowerCase().includes(q)) {
              list.push({ skill: s, key: cat.key });
            }
          });
        });
        list.sort((a, b) => a.skill.name.localeCompare(b.skill.name));
        heading = "Search results";
        counter = list.length + (list.length === 1 ? " match" : " matches") + " for “" + query + "”";
      } else {
        const cat = catByKey[activeKey];
        list = getList(activeKey).map((s) => ({ skill: s, key: activeKey }));
        heading = cat.label;
        counter = list.length + (list.length === 1 ? " technology" : " technologies");
      }

      if (title) title.textContent = heading;
      if (count) count.textContent = counter;

      if (!list.length) {
        chipsWrap.append(h("p", { class: "skills-empty", text: "No published skills match that search." }));
        return;
      }

      list.forEach((entry, i) => {
        const skill = entry.skill;
        const cat = catByKey[entry.key];
        const btn = h("button", {
          class: "skill-chip-btn" + (skill.learning ? " is-learning" : ""),
          type: "button",
          style: "--i:" + Math.min(i, 24),
        },
          h("span", { class: "chip-ico" }, icon(skill.icon || "code")),
          h("span", { class: "chip-text" },
            h("span", { class: "chip-label", text: skill.name }),
            query ? h("span", { class: "chip-cat", text: cat ? cat.label : "" }) : null,
            skill.learning ? h("span", { class: "chip-learning", text: "Learning" }) : null
          ),
        );
        btn.addEventListener("click", () => showSkill(entry.key, skill));
        chipsWrap.append(btn);
      });
    }

    function selectCategory(key) {
      if (!catByKey[key]) return;
      activeKey = key;
      query = "";
      if (search) search.value = "";
      if (searchClear) searchClear.hidden = true;
      tabEls.forEach((el, k) => {
        const on = k === key;
        el.classList.toggle("is-active", on);
        el.setAttribute("aria-selected", on ? "true" : "false");
      });
      stageCatEls.forEach((el, k) => el.classList.toggle("is-active", k === key));
      if (coreLabel) coreLabel.textContent = catByKey[key].label;
      rebuildStageSkills();
      renderPanel();
      const activeTab = tabEls.get(key);
      if (activeTab && activeTab.scrollIntoView) {
        activeTab.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest", inline: "center" });
      }
    }

    if (search) {
      search.addEventListener("input", () => {
        query = search.value.trim();
        if (searchClear) searchClear.hidden = !query;
        renderPanel();
      });
    }
    if (searchClear) {
      searchClear.addEventListener("click", () => {
        if (search) search.value = "";
        query = "";
        searchClear.hidden = true;
        renderPanel();
        if (search) search.focus();
      });
    }
    const detailClose = $("#skill-detail-close");
    if (detailClose) detailClose.addEventListener("click", closeDetail);

    window.addEventListener("skills:select", (e) => {
      const key = e.detail && e.detail.key;
      if (key && catByKey[key]) selectCategory(key);
    });

    /* stage animation */
    let w = 0, hgt = 0, rot = 0, pox = 0, poy = 0;
    let visible = true;
    let raf = 0;
    let last = performance.now();

    const measure = () => {
      if (!stage) return;
      const rect = stage.getBoundingClientRect();
      w = rect.width; hgt = rect.height;
      if (links) {
        links.setAttribute("viewBox", "0 0 " + Math.max(1, w) + " " + Math.max(1, hgt));
        links.setAttribute("width", w);
        links.setAttribute("height", hgt);
      }
    };

    const draw = () => {
      if (!stage || !w || !hgt) return;
      const catRadiusX = w * 0.385;
      const catRadiusY = hgt * 0.37;
      const skillRadiusX = w * 0.225;
      const skillRadiusY = hgt * 0.215;
      const rotOffset = pox * 0.35;

      stageCatEls.forEach((el, key) => {
        const i = categories.findIndex((c) => c.key === key);
        const angle = (i / categories.length) * Math.PI * 2 + rot + rotOffset - Math.PI / 2;
        const x = Math.cos(angle) * catRadiusX;
        const y = Math.sin(angle) * catRadiusY + poy * 14;
        const depth = (Math.sin(angle) + 1) / 2;
        const scale = 0.82 + depth * 0.26;
        el.style.transform = "translate(-50%, -50%) translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) scale(" + scale.toFixed(3) + ")";
        el.style.opacity = (0.7 + depth * 0.3).toFixed(3);
        el.style.zIndex = String(20 + Math.round(depth * 10));
      });

      const n = stageSkillEls.length;
      stageSkillEls.forEach((el, j) => {
        const angle = (j / Math.max(1, n)) * Math.PI * 2 - rot * 1.9 + rotOffset * 1.4 + Math.PI / 5;
        const x = Math.cos(angle) * skillRadiusX;
        const y = Math.sin(angle) * skillRadiusY;
        const depth = (Math.sin(angle) + 1) / 2;
        const scale = 0.8 + depth * 0.2;
        el.style.transform = "translate(-50%, -50%) translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px) scale(" + scale.toFixed(3) + ")";
        el.style.opacity = (0.68 + depth * 0.32).toFixed(3);
        el.style.zIndex = String(10 + Math.round(depth * 8));

        if (links && links.children[j + 1]) {
          const line = links.children[j + 1];
          line.setAttribute("x1", (w / 2).toFixed(1));
          line.setAttribute("y1", (hgt / 2).toFixed(1));
          line.setAttribute("x2", (w / 2 + x).toFixed(1));
          line.setAttribute("y2", (hgt / 2 + y).toFixed(1));
        }
      });
    };

    const loop = (now) => {
      const dt = Math.min(48, now - last);
      last = now;
      if (!reducedMotion) rot += dt * 0.000055;
      pox += ((stage && stage.matches(":hover") ? stagePointer.x : 0) - pox) * 0.04;
      poy += ((stage && stage.matches(":hover") ? stagePointer.y : 0) - poy) * 0.04;
      draw();
      raf = visible ? window.requestAnimationFrame(loop) : 0;
    };

    const stagePointer = { x: 0, y: 0 };
    if (stage) {
      stage.addEventListener("pointermove", (e) => {
        const rect = stage.getBoundingClientRect();
        stagePointer.x = (e.clientX - rect.left) / rect.width - 0.5;
        stagePointer.y = (e.clientY - rect.top) / rect.height - 0.5;
      }, { passive: true });
      stage.addEventListener("pointerleave", () => { stagePointer.x = 0; stagePointer.y = 0; });
    }

    const startLoop = () => {
      if (!raf && !reducedMotion) {
        last = performance.now();
        raf = window.requestAnimationFrame(loop);
      }
    };

    measure();
    window.addEventListener("resize", () => { measure(); draw(); });
    if ("ResizeObserver" in window && stage) new ResizeObserver(() => { measure(); draw(); }).observe(stage);

    if (stage && !reducedMotion && "IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        visible = entries[0].isIntersecting;
        if (visible) startLoop();
      }, { threshold: 0.05 }).observe(stage);
    }

    selectCategory(activeKey);
    measure();
    draw();
    startLoop();
  }

  /* ----------------------------------------------------------
     SERVICES
     ---------------------------------------------------------- */
  function serviceCategory(svc) {
    const t = ((svc.slug || "") + " " + svc.title).toLowerCase();
    if (t.includes("e-commerce") || t.includes("ecommerce")) return "E-Commerce";
    if (t.includes("admin")) return "Admin Dashboard";
    if (t.includes("portfolio")) return "Portfolio";
    if (t.includes("saas")) return "SaaS Platform";
    if (t.includes("rest api") || t.includes("backend")) return "API Development";
    if (t.includes("database")) return "Database System";
    if (t.includes("custom") || t.includes("inventory") || t.includes("customer") || t.includes("booking") || t.includes("management")) return "Custom Software";
    if (t.includes("security") || t.includes("bug") || t.includes("performance") || t.includes("redesign") || t.includes("website")) return "Business Website";
    return "Other";
  }

  const SERVICE_CLUSTERS = [
    { key: "websites", label: "Websites", slugs: ["corporate-websites", "business-websites", "personal-portfolios", "website-redesign"] },
    { key: "applications", label: "Applications", slugs: ["full-stack-applications", "saas-platforms", "booking-systems", "inventory-management", "customer-management", "custom-software"] },
    { key: "commerce", label: "Commerce & Payments", slugs: ["ecommerce-platforms", "payment-integrations"] },
    { key: "middleware", label: "Middleware & Data", slugs: ["admin-dashboards", "backend-architectures", "rest-apis", "database-driven-applications"] },
    { key: "identity", label: "Identity & Security", slugs: ["authentication-systems", "security-improvements"] },
    { key: "quality", label: "Quality & Growth", slugs: ["performance-optimization", "bug-fixing"] },
  ];

  function initServices() {
    const mount = $("#services-grid");
    if (!mount) return;
    const services = (CFG.services || []).filter((s) => s && s.title);
    const buckets = SERVICE_CLUSTERS.map((c) => ({ ...c, items: [] }));
    const bySlug = {};
    buckets.forEach((b) => b.slugs.forEach((slug) => { bySlug[slug] = b; }));

    services.forEach((svc) => {
      const bucket = bySlug[svc.slug] || buckets[1];
      bucket.items.push(svc);
    });

    const stage = h("div", { class: "services-stage", "data-reveal": "" },
      h("div", { class: "services-3d", id: "services-3d", "aria-hidden": "true" }),
      h("div", { class: "services-stage-hud" },
        h("span", { class: "services-hud-index", id: "services-hud-index", text: "01" }),
        h("div", { class: "services-hud-copy" },
          h("span", { class: "services-hud-kicker", text: "Capability cluster" }),
          h("strong", { id: "services-hud-name", text: buckets[0].label })
        )
      ),
      h("p", { class: "services-stage-note", text: "Six clusters on one standard. Select a face on the 3D index or a cluster to cross-reference the build." })
    );

    const deck = h("div", { class: "services-deck" });
    const clusterEls = [];
    const hudIndex = $("#services-hud-index", stage);
    const hudName = $("#services-hud-name", stage);
    let activeCluster = 0;

    function setActiveCluster(index) {
      activeCluster = clamp(index, 0, buckets.length - 1);
      clusterEls.forEach((el, i) => el.classList.toggle("is-active", i === activeCluster));
      if (hudIndex) hudIndex.textContent = String(activeCluster + 1).padStart(2, "0");
      if (hudName) hudName.textContent = buckets[activeCluster].label;
      window.dispatchEvent(new CustomEvent("services:focus", { detail: { index: activeCluster, key: buckets[activeCluster].key } }));
    }

    buckets.forEach((bucket, ci) => {
      if (!bucket.items.length) return;
      const list = h("div", { class: "cluster-grid" });
      bucket.items.forEach((svc) => {
        const features = h("ul", { class: "service-features" });
        (svc.features || []).slice(0, 4).forEach((f) => features.append(h("li", null, icon("check"), h("span", { text: f }))));
        const stack = h("div", { class: "service-stack" });
        (svc.stack || []).slice(0, 6).forEach((t) => stack.append(h("span", { text: t })));
        const request = h("button", { class: "service-request", type: "button" },
          "Request This Service",
          icon("arrow-up-right")
        );
        request.addEventListener("click", () => prefillBrief({ service: svc }));

        list.append(
          h("article", { class: "service-card", "data-tilt": "" },
            h("div", { class: "service-card-top" },
              h("span", { class: "service-icon" }, icon(svc.icon || "settings")),
              h("span", { class: "service-num", text: projectOrdinal(svc, bucket.items) })
            ),
            h("h4", { text: svc.title }),
            h("p", { class: "service-text", text: svc.text }),
            stack,
            features,
            request
          )
        );
      });

      const cluster = h("section", {
        class: "service-cluster" + (ci === 0 ? " is-active" : ""),
        id: "cluster-" + bucket.key,
        dataset: { cluster: ci, key: bucket.key, label: bucket.label },
      },
        h("div", { class: "cluster-head", role: "presentation" },
          h("span", { class: "cluster-num", text: String(ci + 1).padStart(2, "0") }),
          h("h3", { text: bucket.label }),
          h("span", { class: "cluster-count", text: bucket.items.length + (bucket.items.length === 1 ? " service" : " services") })
        ),
        list
      );
      cluster.querySelector(".cluster-head").addEventListener("click", () => setActiveCluster(ci));
      deck.append(cluster);
      clusterEls.push(cluster);
    });

    mount.append(h("div", { class: "services-shell" }, stage, deck));

    window.addEventListener("services:select", (e) => {
      const index = Number(e.detail && e.detail.index);
      if (Number.isNaN(index)) return;
      setActiveCluster(index);
      const target = clusterEls[index];
      if (target) target.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
    });
  }

  function projectOrdinal(svc, list) {
    const i = list.indexOf(svc);
    return String(i + 1).padStart(2, "0");
  }

  /* ----------------------------------------------------------
     PROJECTS
     ---------------------------------------------------------- */
  const FALLBACK_PROJECT_LABELS = {
    business: "Business Website",
    ecommerce: "E-Commerce",
    portfolio: "Portfolio",
    webapp: "Web Application",
    saas: "SaaS Platform",
    admin: "Admin Dashboard",
    api: "API Development",
    database: "Database System",
    custom: "Custom Software",
    other: "Other",
  };

  function projectLabel(key) {
    const found = (CFG.projectCategories || []).find((c) => c.key === key);
    return found ? found.label : (FALLBACK_PROJECT_LABELS[key] || "Project");
  }

  function getProjects() {
    return (CFG.projects || []).filter((p) => p && p.enabled !== false && p.title);
  }

  function initProjects() {
    const grid = $("#projects-grid");
    const filters = $("#project-filters");
    const toolbar = $("#project-toolbar");
    const search = $("#project-search");
    const sort = $("#project-sort");
    const empty = $("#projects-empty");
    if (!grid) return;
    const projects = getProjects();

    if (!projects.length) {
      if (toolbar) toolbar.hidden = true;
      if (filters) filters.hidden = true;
      if (empty) {
        empty.hidden = false;
        const es = CFG.projectsEmptyState;
        if (es) {
          const h3 = $("h3", empty);
          const p = $("p", empty);
          if (h3) h3.textContent = es.title;
          if (p) p.textContent = es.text;
        }
      }
      return;
    }
    if (empty) empty.hidden = true;
    if (toolbar) toolbar.hidden = false;

    let activeFilter = "all";
    let query = "";
    let sortMode = "featured";

    const presentCategories = (CFG.projectCategories || []).filter((c) => projects.some((p) => p.category === c.key));
    if (!presentCategories.length) {
      Array.from(new Set(projects.map((p) => p.category))).forEach((key) => {
        presentCategories.push({ key, label: projectLabel(key) });
      });
    }

    const filterButtons = [];
    const addFilter = (key, label, active) => {
      const btn = h("button", {
        class: "filter-btn" + (active ? " is-active" : ""),
        type: "button",
        role: "tab",
        "aria-selected": active ? "true" : "false",
        text: label,
      });
      btn.addEventListener("click", () => {
        activeFilter = key;
        filterButtons.forEach((b) => {
          const on = b === btn;
          b.classList.toggle("is-active", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
        render();
      });
      filterButtons.push(btn);
      filters.append(btn);
    };
    addFilter("all", "All Projects", true);
    presentCategories.forEach((c) => addFilter(c.key, c.label, false));

    function matches(p) {
      if (activeFilter !== "all" && p.category !== activeFilter) return false;
      if (!query) return true;
      const hay = [p.title, p.description, p.detail, p.challenge, p.outcome, projectLabel(p.category)]
        .concat(p.stack || [], p.features || [])
        .join(" ")
        .toLowerCase();
      return hay.includes(query);
    }

    function sortList(list) {
      const arr = list.slice();
      if (sortMode === "az") arr.sort((a, b) => String(a.title).localeCompare(String(b.title)));
      else if (sortMode === "newest" || sortMode === "oldest") {
        const dir = sortMode === "newest" ? -1 : 1;
        arr.sort((a, b) => {
          const da = Date.parse(a.createdAt || a.created_at || "") || 0;
          const db = Date.parse(b.createdAt || b.created_at || "") || 0;
          return (da - db) * dir;
        });
      } else {
        arr.sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)));
      }
      return arr;
    }

    function render() {
      grid.textContent = "";
      const list = sortList(projects.filter(matches));
      const none = !list.length;
      if (empty) {
        empty.hidden = !none;
        if (none) {
          const h3 = $("h3", empty);
          const p = $("p", empty);
          const link = $("a", empty);
          if (query || activeFilter !== "all") {
            if (h3) h3.textContent = "No matching projects";
            if (p) p.textContent = "Try a different search term or category. Every published project here is real work.";
            if (link) {
              link.textContent = "Clear filters";
              link.href = "#projects";
              link.onclick = (ev) => {
                ev.preventDefault();
                query = "";
                activeFilter = "all";
                if (search) search.value = "";
                filterButtons.forEach((b, i) => {
                  const on = i === 0;
                  b.classList.toggle("is-active", on);
                  b.setAttribute("aria-selected", on ? "true" : "false");
                });
                render();
              };
            }
          } else if (CFG.projectsEmptyState) {
            if (h3) h3.textContent = CFG.projectsEmptyState.title;
            if (p) p.textContent = CFG.projectsEmptyState.text;
            if (link) link.onclick = null;
          }
        }
      }

      list.forEach((p, i) => {
        const media = h("div", { class: "project-media" });
        if (p.image) {
          media.append(h("img", { src: p.image, alt: (p.title || "Project") + " screenshot", loading: "lazy", decoding: "async" }));
        } else {
          media.append(h("div", { class: "project-media-fallback" }, icon("layers")));
        }
        media.append(h("span", { class: "project-cat", text: projectLabel(p.category) }));
        if (p.featured) media.append(h("span", { class: "project-featured", text: "Featured" }));

        const stack = h("div", { class: "project-stack" });
        (p.stack || []).slice(0, 5).forEach((t) => stack.append(h("span", { text: t })));

        const links = h("div", { class: "project-quick-links" });
        if (isUrl(p.liveUrl)) links.append(h("span", { class: "quick-link" }, icon("external"), "Live"));
        if (isUrl(p.githubUrl)) links.append(h("span", { class: "quick-link" }, icon("github"), "Code"));
        if (!links.children.length) links.append(h("span", { class: "quick-link" }, "Case study"));

        const card = h("article", {
          class: "project-card",
          tabindex: "0",
          role: "button",
          "aria-label": "View case study: " + p.title,
          "data-tilt": "",
          dataset: { project: p.id },
          style: "animation-delay:" + Math.min(i * 0.05, 0.35) + "s",
        },
          media,
          h("div", { class: "project-body" },
            h("h3", { text: p.title }),
            h("p", { text: p.description || "" }),
            stack
          ),
          h("div", { class: "project-foot" },
            links,
            h("span", { class: "project-arrow" }, icon("arrow-up-right"))
          )
        );
        card.addEventListener("click", () => openProject(p));
        card.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openProject(p);
          }
        });
        grid.append(card);
      });
    }

    if (search) {
      search.addEventListener("input", () => { query = search.value.trim().toLowerCase(); render(); });
    }
    if (sort) sort.addEventListener("change", () => { sortMode = sort.value; render(); });
    render();
  }

  function openProject(p) {
    const modal = $("#project-modal");
    if (!modal) return;
    const img = $("#modal-image");
    const media = $(".modal-media", modal);
    const cat = $("#modal-category");
    const title = $("#modal-title");
    const desc = $("#modal-desc");
    const stack = $("#modal-stack");
    const features = $("#modal-features");
    const actions = $("#modal-actions");
    const caseBlock = $("#modal-case");
    const challenge = $("#modal-challenge");
    const outcome = $("#modal-outcome");
    const gallery = $("#modal-gallery");

    if (p.image && img) {
      img.src = p.image;
      img.alt = (p.title || "Project") + " screenshot";
      if (media) media.style.display = "";
      modal.classList.remove("no-media");
    } else if (media) {
      media.style.display = "none";
      modal.classList.add("no-media");
    }
    if (cat) cat.textContent = projectLabel(p.category);
    if (title) title.textContent = p.title || "Project";
    if (desc) desc.textContent = p.detail || p.description || "";

    if (stack) {
      stack.textContent = "";
      (p.stack || []).forEach((t) => stack.append(h("span", { text: t })));
    }
    if (features) {
      features.textContent = "";
      (p.features || []).forEach((f) => features.append(h("li", { text: f })));
    }

    if (caseBlock) {
      const hasCase = Boolean(p.challenge || p.outcome);
      caseBlock.hidden = !hasCase;
      if (challenge) challenge.textContent = p.challenge || "";
      if (outcome) outcome.textContent = p.outcome || "";
      if (challenge) challenge.closest(".modal-block").hidden = !p.challenge;
      if (outcome) outcome.closest(".modal-block").hidden = !p.outcome;
    }

    if (gallery) {
      gallery.textContent = "";
      const images = (p.gallery || []).filter(Boolean);
      gallery.hidden = !images.length;
      images.forEach((src) => {
        gallery.append(h("img", { src, alt: (p.title || "Project") + " gallery image", loading: "lazy" }));
      });
    }

    if (actions) {
      actions.textContent = "";
      if (isUrl(p.liveUrl)) {
        actions.append(h("a", { class: "btn btn-gold btn-sm", href: p.liveUrl, target: "_blank", rel: "noopener" }, "Live Website", icon("external")));
      }
      if (isUrl(p.githubUrl)) {
        actions.append(h("a", { class: "btn btn-ghost btn-sm", href: p.githubUrl, target: "_blank", rel: "noopener" }, "Source Code", icon("github")));
      }
      if (!actions.children.length) actions.style.display = "none";
      else actions.style.display = "";
      modal.classList.toggle("has-links", actions.children.length > 0);
    }

    document.documentElement.style.overflow = "hidden";
    if (typeof modal.showModal === "function") modal.showModal();
    else modal.setAttribute("open", "");

    if (p && p.id != null && p.id !== "") {
      try { history.replaceState(null, "", "#project-" + encodeURIComponent(p.id)); } catch (e) { /* ignore */ }
    }

    document.documentElement.style.overflow = "hidden";
    if (typeof modal.showModal === "function") modal.showModal();
    else modal.setAttribute("open", "");

    const scroll = $(".modal-scroll", modal);
    if (scroll) scroll.scrollTop = 0;
    const progressBar = $("#modal-progress");
    if (progressBar) progressBar.style.transform = "scaleX(0)";
    const closeBtn = $("#modal-close");
    if (closeBtn) closeBtn.focus();
  }

  function initProjectModal() {
    const modal = $("#project-modal");
    if (!modal) return;
    const close = () => {
      if (typeof modal.close === "function") modal.close();
      else modal.removeAttribute("open");
      document.documentElement.style.overflow = "";
      if (location.hash.indexOf("#project-") === 0) {
        try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* ignore */ }
      }
    };
    const btn = $("#modal-close");
    if (btn) btn.addEventListener("click", close);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) close();
    });
    modal.addEventListener("close", () => { document.documentElement.style.overflow = ""; });

    const scrollEl = $(".modal-scroll", modal);
    const bar = $("#modal-progress");
    if (scrollEl && bar) {
      scrollEl.addEventListener("scroll", () => {
        const max = scrollEl.scrollHeight - scrollEl.clientHeight;
        bar.style.transform = "scaleX(" + (max > 0 ? scrollEl.scrollTop / max : 0) + ")";
      }, { passive: true });
    }
  }

  /* ----------------------------------------------------------
     CERTIFICATES
     ---------------------------------------------------------- */
  function certField(cert, ...keys) {
    for (const k of keys) {
      if (cert[k] != null && cert[k] !== "") return cert[k];
    }
    return "";
  }

  function initCertificates() {
    const section = $("#certificates");
    const grid = $("#certificates-grid");
    if (!section || !grid) return;
    const certs = (CFG.certificates || []).filter((c) => c && c.enabled !== false && c.title);
    if (!certs.length) return;

    section.hidden = false;
    const footerLink = $("#footer-cert-link");
    const mobileLink = $("#mobile-cert-link");
    if (footerLink) footerLink.hidden = false;
    if (mobileLink) mobileLink.hidden = false;

    certs.forEach((cert) => {
      const image = certField(cert, "image", "imagePath", "image_path");
      const media = h("div", { class: "cert-media" });
      if (image) media.append(h("img", { src: image, alt: cert.title + " certificate", loading: "lazy" }));
      else media.append(h("div", { class: "cert-media-fallback" }, icon("file")));

      const card = h("article", {
        class: "cert-card",
        tabindex: "0",
        role: "button",
        "aria-label": "View certificate: " + cert.title,
      },
        media,
        h("div", { class: "cert-body" },
          h("span", { class: "cert-issuer", text: certField(cert, "issuer", "organization", "issuerName") }),
          h("h3", { text: cert.title }),
          h("div", { class: "cert-meta" },
            h("span", { text: certField(cert, "issueDate", "issue_date", "date") }),
            h("span", { class: "cert-verified" }, icon("check"), "Verified")
          )
        )
      );
      const open = () => openCertificate(cert);
      card.addEventListener("click", open);
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
      });
      grid.append(card);
    });
  }

  function openCertificate(cert) {
    const modal = $("#cert-modal");
    if (!modal) return;
    const img = $("#cert-modal-image");
    const media = $("#cert-modal-media");
    const title = $("#cert-modal-title");
    const issuer = $("#cert-modal-issuer");
    const date = $("#cert-modal-date");
    const credential = $("#cert-modal-credential");
    const actions = $("#cert-modal-actions");
    const image = certField(cert, "image", "imagePath", "image_path");
    const file = certField(cert, "file", "filePath", "file_path");
    const verify = certField(cert, "verifyUrl", "verify_url", "verificationUrl", "verification_url");
    const credentialId = certField(cert, "credentialId", "credential_id", "credentialID");
    const issueDate = certField(cert, "issueDate", "issue_date", "date");
    const issuerName = certField(cert, "issuer", "organization", "issuerName");

    if (image && img) {
      img.src = image;
      img.alt = cert.title + " certificate";
      if (media) media.style.display = "";
      modal.classList.remove("no-media");
    } else if (media) {
      media.style.display = "none";
      modal.classList.add("no-media");
    }
    if (title) title.textContent = cert.title;
    if (issuer) issuer.textContent = issuerName || "";
    if (date) {
      date.textContent = issueDate || "Not provided";
      const block = date.closest(".modal-block");
      if (block) block.hidden = !issueDate;
    }
    if (credential) {
      credential.textContent = credentialId || "";
      const block = credential.closest(".modal-block");
      if (block) block.hidden = !credentialId;
    }
    if (actions) {
      actions.textContent = "";
      if (verify && isUrl(verify)) {
        actions.append(h("a", { class: "btn btn-gold btn-sm", href: verify, target: "_blank", rel: "noopener" }, "Verify Credential", icon("external")));
      }
      if (file && isUrl(file)) {
        actions.append(h("a", { class: "btn btn-ghost btn-sm", href: file, target: "_blank", rel: "noopener" }, "Open Certificate File", icon("file")));
      }
      actions.style.display = actions.children.length ? "" : "none";
      modal.classList.toggle("has-links", actions.children.length > 0);
    }

    document.documentElement.style.overflow = "hidden";
    if (typeof modal.showModal === "function") modal.showModal();
    else modal.setAttribute("open", "");

    document.documentElement.style.overflow = "hidden";
    if (typeof modal.showModal === "function") modal.showModal();
    else modal.setAttribute("open", "");
    const closeBtn = $("#cert-modal-close");
    if (closeBtn) closeBtn.focus();
  }

  function initCertModal() {
    const modal = $("#cert-modal");
    if (!modal) return;
    const close = () => {
      if (typeof modal.close === "function") modal.close();
      else modal.removeAttribute("open");
      document.documentElement.style.overflow = "";
    };
    const btn = $("#cert-modal-close");
    if (btn) btn.addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    modal.addEventListener("close", () => { document.documentElement.style.overflow = ""; });
  }

  /* ----------------------------------------------------------
     PROCESS / STRENGTHS / CREDENTIALS
     ---------------------------------------------------------- */
  function initProcess() {
    const timeline = $("#timeline");
    const progress = $("#timeline-progress");
    if (!timeline) return;
    const steps = CFG.process || [];
    const section = $("#process");
    if (!steps.length) {
      if (section) section.hidden = true;
      return;
    }
    steps.forEach((step, i) => {
      timeline.append(
        h("div", { class: "timeline-step", "data-step": i },
          h("span", { class: "timeline-dot", text: String(i + 1).padStart(2, "0") }),
          h("h3", { text: step.title }),
          h("p", { text: step.text })
        )
      );
    });

    const stepEls = $$(".timeline-step", timeline);
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => { if (entry.isIntersecting) entry.target.classList.add("is-seen"); });
      }, { rootMargin: "-20% 0px -30% 0px" });
      stepEls.forEach((el) => io.observe(el));

      const currentIo = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            stepEls.forEach((el) => el.classList.toggle("is-current", el === entry.target));
            window.dispatchEvent(new CustomEvent("process:step", { detail: { index: Number(entry.target.dataset.step) } }));
          }
        });
      }, { rootMargin: "-42% 0px -42% 0px", threshold: 0 });
      stepEls.forEach((el) => currentIo.observe(el));
    } else {
      stepEls.forEach((el) => el.classList.add("is-seen"));
    }

    const updateLine = () => {
      if (!progress) return;
      const rect = timeline.getBoundingClientRect();
      const total = rect.height - 20;
      const passed = window.innerHeight * 0.62 - rect.top;
      progress.style.height = clamp(passed, 0, total) + "px";
    };
    updateLine();
    window.addEventListener("scroll", updateLine, { passive: true });
    window.addEventListener("resize", updateLine);
  }

  function initStrengths() {
    const grid = $("#strengths-grid");
    if (!grid) return;
    (CFG.strengths || []).forEach((item, i) => {
      grid.append(
        h("div", { class: "strength-item", "data-reveal": "", style: "--delay:" + Math.min(i * 0.03, 0.27) + "s" },
          h("span", { class: "strength-num", text: String(i + 1).padStart(2, "0") }),
          h("div", null,
            h("h3", { text: item.title }),
            h("p", { text: item.text })
          )
        )
      );
    });
  }

  function initCredentials() {
    const section = $("#credentials");
    const body = $("#credentials-body");
    if (!section || !body) return;
    const groups = [
      { key: "experience", title: "Professional Experience", fields: ["role", "company", "period", "location", "summary"] },
      { key: "education", title: "Education", fields: ["degree", "institution", "period", "summary"] },
    ];
    let hasAny = false;

    groups.forEach((group) => {
      const list = CFG[group.key];
      if (!Array.isArray(list) || !list.length) return;
      hasAny = true;
      const block = h("div", { class: "credential-block" }, h("h3", { text: group.title }));
      list.forEach((item) => {
        const head = group.key === "experience" ? item.role : item.degree;
        const org = group.key === "experience" ? [item.company, item.location].filter(Boolean).join(" · ") : item.institution;
        block.append(
          h("div", { class: "credential-item" },
            h("span", { class: "period", text: item.period || "" }),
            h("div", null,
              h("h4", { text: head || "" }),
              h("p", { class: "org", text: org || "" }),
              item.summary ? h("p", { text: item.summary }) : null
            )
          )
        );
      });
      body.append(block);
    });

    if (hasAny) {
      section.hidden = false;
      if (I.cv) {
        body.append(
          h("div", { class: "about-cv" },
            h("a", { class: "btn btn-gold btn-sm", href: I.cv, target: "_blank", rel: "noopener" }, "View Full CV", icon("eye")),
            h("a", { class: "btn btn-ghost btn-sm", href: I.cv, download: "" }, "Download CV", icon("download"))
          )
        );
      }
    }
  }

  /* ----------------------------------------------------------
     TOASTS
     ---------------------------------------------------------- */
  function toast(message, type) {
    const wrap = $("#toast-wrap");
    if (!wrap) return;
    const node = h("div", { class: "toast" + (type ? " is-" + type : "") },
      icon(type === "err" ? "alert" : type === "ok" ? "check" : "info"),
      h("span", { text: message })
    );
    wrap.append(node);
    while (wrap.children.length > 3) wrap.firstElementChild.remove();
    window.setTimeout(() => {
      node.classList.add("is-out");
      window.setTimeout(() => node.remove(), 380);
    }, 4600);
  }

  /* ----------------------------------------------------------
     PROJECT BRIEF (MULTI-STEP)
     ---------------------------------------------------------- */
  let prefillBrief = () => {};

  function initBrief() {
    const form = $("#brief-form");
    if (!form) return;
    const shell = $(".brief-shell");
    if (!shell) return;

    const steps = $$(".brief-step", form);
    const stepTags = $$("#brief-steps li");
    const progressBar = $("#brief-progress-bar");
    const backBtn = $("#brief-back");
    const nextBtn = $("#brief-next");
    const submitBtn = $("#brief-submit");
    const status = $("#brief-status");
    const success = $("#brief-success");
    const successRef = $("#brief-ref");
    const countLabel = $("#brief-step-count");
    const summary = $("#brief-summary");
    const consent = $("#bf-consent");
    const consentError = $("#bf-consent-error");
    const started = $("#bf-started");
    const totalSteps = steps.length;
    let current = 0;
    let submitting = false;

    if (started) started.value = String(Date.now());

    /* populate selects */
    const projectType = $("#bf-project-type");
    (BRIEF.projectTypes || []).forEach((t) => projectType && projectType.append(h("option", { value: t, text: t })));
    const category = $("#bf-category");
    (CFG.projectCategories || []).forEach((c) => category && category.append(h("option", { value: c.label, text: c.label })));
    const budget = $("#bf-budget");
    (BRIEF.budgets || []).forEach((b) => budget && budget.append(h("option", { value: b, text: b })));
    const timeline = $("#bf-timeline");
    (BRIEF.timelines || []).forEach((t) => timeline && timeline.append(h("option", { value: t, text: t })));

    const featuresWrap = $("#bf-features");
    if (featuresWrap) {
      (BRIEF.features || []).forEach((f) => {
        const input = h("input", { type: "checkbox", name: "features", value: f, id: "feat-" + f.toLowerCase().replace(/[^a-z0-9]+/g, "-") });
        const label = h("label", { class: "brief-feature", for: input.id }, input, h("span", null, icon("check"), h("em", { text: f })));
        featuresWrap.append(label);
      });
    }

    const getVal = (id) => {
      const el = document.getElementById(id);
      return el ? String(el.value || "").trim() : "";
    };
    const selectedFeatures = () => $$('input[name="features"]:checked', form).map((el) => el.value);

    const fieldWrap = (el) => el && el.closest(".field");
    function setError(el, msg) {
      if (!el) return;
      const wrap = fieldWrap(el);
      const err = wrap ? $(".field-error", wrap) : null;
      if (wrap) wrap.classList.toggle("has-error", Boolean(msg));
      if (err) err.textContent = msg || "";
      if (msg) el.setAttribute("aria-invalid", "true");
      else el.removeAttribute("aria-invalid");
    }
    function clearErrors() {
      $$(".field", form).forEach((f) => f.classList.remove("has-error"));
      $$(".field-error", form).forEach((e) => (e.textContent = ""));
      $$("[aria-invalid]", form).forEach((e) => e.removeAttribute("aria-invalid"));
      if (consentError) consentError.textContent = "";
    }
    function fail(el, msg, first) {
      setError(el, msg);
      if (!first.el) first.el = el;
    }

    function validateStep(step) {
      clearErrors();
      const first = { el: null };
      if (step === 0) {
        const name = $("#bf-name");
        const email = $("#bf-email");
        const country = $("#bf-country");
        if (!getVal("bf-name") || getVal("bf-name").length < 2) fail(name, "Please enter your full name (2+ characters).", first);
        const emailVal = getVal("bf-email");
        if (!emailVal) fail(email, "Please enter your email address.", first);
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal)) fail(email, "Please enter a valid email address.", first);
        if (!getVal("bf-country") || getVal("bf-country").length < 2) fail(country, "Please tell me which country you're in.", first);
      } else if (step === 1) {
        const type = $("#bf-project-type");
        const cat = $("#bf-category");
        const desc = $("#bf-description");
        const ref = $("#bf-reference");
        if (!getVal("bf-project-type")) fail(type, "Please choose a project type.", first);
        if (!getVal("bf-category")) fail(cat, "Please choose a category.", first);
        if (!getVal("bf-description") || getVal("bf-description").length < 40) fail(desc, "Please describe the project in at least 40 characters.", first);
        const refVal = getVal("bf-reference");
        if (refVal && !/^https?:\/\/[^\s]+\.[^\s]{2,}/i.test(refVal)) fail(ref, "Please enter a full URL starting with https://", first);
      } else if (step === 3) {
        const b = $("#bf-budget");
        const t = $("#bf-timeline");
        if (!getVal("bf-budget")) fail(b, "Please choose an estimated budget.", first);
        if (!getVal("bf-timeline")) fail(t, "Please choose a timeline.", first);
      } else if (step === 4) {
        if (!consent || !consent.checked) {
          if (consentError) consentError.textContent = "Please confirm that this brief can be stored and reviewed.";
          first.el = consent;
        }
      }
      if (first.el) {
        first.el.focus({ preventScroll: false });
        return false;
      }
      return true;
    }

    function validateAll() {
      for (let s = 0; s < totalSteps - 1; s++) {
        if (!validateStep(s)) return s;
      }
      return -1;
    }

    function escapeLabel(value) {
      return value == null ? "" : String(value);
    }

    function renderSummary() {
      if (!summary) return;
      summary.textContent = "";
      const rows = [
        ["Name", getVal("bf-name")],
        ["Email", getVal("bf-email")],
        ["Company", getVal("bf-company")],
        ["Country", getVal("bf-country")],
        ["Project type", getVal("bf-project-type")],
        ["Category", getVal("bf-category")],
        ["Description", getVal("bf-description")],
        ["Required features", selectedFeatures().join(", ")],
        ["Frontend", getVal("bf-frontend")],
        ["Backend", getVal("bf-backend")],
        ["Authentication", getVal("bf-auth")],
        ["Database", getVal("bf-database")],
        ["Admin dashboard", getVal("bf-admin")],
        ["Payments", getVal("bf-payment")],
        ["Design preferences", getVal("bf-design")],
        ["Reference", getVal("bf-reference")],
        ["Budget", getVal("bf-budget")],
        ["Timeline", getVal("bf-timeline")],
        ["Additional information", getVal("bf-extra")],
      ].filter(([, v]) => v && v !== "Not sure yet");

      rows.forEach(([label, value]) => {
        const safe = escapeLabel(value);
        summary.append(
          h("div", { class: "summary-row" + (label === "Description" || label === "Required features" || label === "Design preferences" ? " is-wide" : "") },
            h("dt", { text: label }),
            h("dd", { text: safe })
          )
        );
      });
      if (!rows.length) summary.append(h("p", { class: "skills-empty", text: "Please go back and complete your details." }));
    }

    function showStep(step, scroll) {
      current = clamp(step, 0, totalSteps - 1);
      steps.forEach((fs, i) => {
        const on = i === current;
        fs.hidden = !on;
        fs.classList.toggle("is-active", on);
      });
      stepTags.forEach((li, i) => {
        li.classList.toggle("is-active", i === current);
        li.classList.toggle("is-done", i < current);
      });
      if (progressBar) progressBar.style.width = (((current + 1) / totalSteps) * 100).toFixed(1) + "%";
      if (countLabel) countLabel.textContent = "Step " + (current + 1) + " of " + totalSteps;
      if (backBtn) backBtn.hidden = current === 0;
      if (nextBtn) nextBtn.hidden = current === totalSteps - 1;
      if (submitBtn) submitBtn.hidden = current !== totalSteps - 1;
      if (current === totalSteps - 1) renderSummary();
      if (scroll) {
        const target = $(".brief-main");
        if (target) {
          const top = target.getBoundingClientRect().top + window.scrollY - 96;
          window.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" });
        }
      }
    }

    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        if (!validateStep(current)) {
          if (status) { status.textContent = "Please review the highlighted fields."; status.className = "form-status is-err"; }
          return;
        }
        if (status) { status.textContent = ""; status.className = "form-status"; }
        showStep(current + 1, true);
      });
    }
    if (backBtn) {
      backBtn.addEventListener("click", () => {
        if (status) { status.textContent = ""; status.className = "form-status"; }
        showStep(current - 1, true);
      });
    }
    stepTags.forEach((li) => {
      li.addEventListener("click", () => {
        const target = Number(li.dataset.stepLabel);
        if (Number.isNaN(target) || target <= current) return;
        if (!validateStep(current)) return;
        if (target > current + 1) return;
        showStep(target, true);
      });
    });
    $$("input, select, textarea", form).forEach((el) => {
      el.addEventListener("input", () => {
        if (el.closest(".field")) setError(el, "");
        if (el === consent && consentError) consentError.textContent = "";
      });
      el.addEventListener("change", () => {
        if (el.closest(".field")) setError(el, "");
        if (el === consent && consentError) consentError.textContent = "";
      });
    });

    const endpoint = (SITE.formEndpoint || "").trim();

    function collect() {
      return {
        type: "brief",
        fullName: getVal("bf-name"),
        email: getVal("bf-email"),
        company: getVal("bf-company"),
        country: getVal("bf-country"),
        projectType: getVal("bf-project-type"),
        category: getVal("bf-category"),
        description: getVal("bf-description"),
        referenceUrl: getVal("bf-reference"),
        features: selectedFeatures(),
        frontend: getVal("bf-frontend"),
        backend: getVal("bf-backend"),
        auth: getVal("bf-auth"),
        database: getVal("bf-database"),
        admin: getVal("bf-admin"),
        payment: getVal("bf-payment"),
        design: getVal("bf-design"),
        budget: getVal("bf-budget"),
        timeline: getVal("bf-timeline"),
        extra: getVal("bf-extra"),
        consent: Boolean(consent && consent.checked),
        startedAt: Number(getVal("bf-started")) || 0,
        website: getVal("bf-website"),
        page: window.location.href,
      };
    }

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (submitting) return;
      if (status) { status.textContent = ""; status.className = "form-status"; }

      const badStep = validateAll();
      if (badStep >= 0) {
        showStep(badStep, true);
        if (status) { status.textContent = "Please complete the highlighted fields before submitting."; status.className = "form-status is-err"; }
        return;
      }
      if (consent && !consent.checked) {
        showStep(totalSteps - 1, true);
        if (consentError) consentError.textContent = "Please confirm that this brief can be stored and reviewed.";
        consent.focus({ preventScroll: false });
        if (status) { status.textContent = "Please accept the privacy confirmation before submitting."; status.className = "form-status is-err"; }
        return;
      }
      if (getVal("bf-website") !== "") return; // silent honeypot drop

      let last = 0;
      try { last = Number(localStorage.getItem("ms-brief-last") || 0); } catch (err) { /* ignore */ }
      if (Date.now() - last < 30000) {
        if (status) { status.textContent = "Please wait a few seconds before sending another brief."; status.className = "form-status is-err"; }
        return;
      }

      if (!endpoint) {
        if (status) {
          status.textContent = "The project intake backend is not configured yet. Please use the contact links";
          status.className = "form-status is-info";
          if (I.email) {
            status.append(" or email ", h("a", { href: "mailto:" + I.email, text: I.email }));
          }
        }
        toast("Intake backend not configured — brief not sent.", "err");
        return;
      }

      submitting = true;
      if (submitBtn) {
        if (!submitBtn.dataset.html) submitBtn.dataset.html = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = "Submitting…";
      }

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 20000);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(collect()),
          signal: controller.signal,
        });
        window.clearTimeout(timer);
        if (!res.ok) throw new Error("status " + res.status);
        let data = {};
        try { data = await res.json(); } catch (err) { data = {}; }
        const ref = data.reference || data.id || data.inquiryId || "";
        if (successRef) successRef.textContent = ref ? String(ref) : "Received";
        if (success) success.hidden = false;
        form.hidden = true;
        const asideSteps = $("#brief-steps");
        if (asideSteps) asideSteps.hidden = true;
        if (status) { status.textContent = ""; status.className = "form-status"; }
        try { localStorage.setItem("ms-brief-last", String(Date.now())); } catch (err) { /* ignore */ }
        toast("Project brief received — thank you.", "ok");
        if (success) success.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
      } catch (err) {
        window.clearTimeout(timer);
        const aborted = err && err.name === "AbortError";
        if (status) {
          status.className = "form-status is-err";
          status.textContent = aborted
            ? "The request timed out. Your brief was not confirmed — please try again."
            : "Your brief could not be submitted. Nothing was saved — please try again";
          if (I.email) status.append(" or email ", h("a", { href: "mailto:" + I.email, text: I.email }));
          status.append(".");
        }
        toast("Brief not submitted — please try again.", "err");
      } finally {
        submitting = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = submitBtn.dataset.html || "Submit Project Brief";
        }
      }
    });

    const again = $("#brief-again");
    if (again) {
      again.addEventListener("click", () => {
        form.reset();
        if (started) started.value = String(Date.now());
        clearErrors();
        if (success) success.hidden = true;
        form.hidden = false;
        const asideSteps = $("#brief-steps");
        if (asideSteps) asideSteps.hidden = false;
        showStep(0, true);
      });
    }

    prefillBrief = (opts) => {
      if (opts && opts.service) {
        const cat = category;
        const mapped = serviceCategory(opts.service);
        if (cat) {
          const exists = Array.from(cat.options).some((o) => o.value === mapped);
          cat.value = exists ? mapped : "Other";
        }
        const desc = $("#bf-description");
        if (desc) {
          const seed = "I'm interested in " + opts.service.title + ".";
          if (!desc.value.trim()) desc.value = seed + "\n\nHere's what I have in mind:\n";
        }
        const type = $("#bf-project-type");
        if (type && !type.value) {
          const label = /application|dashboard|api|saas|software/i.test(opts.service.title) ? "New web application" : "New website";
          const exists = Array.from(type.options).some((o) => o.value === label);
          if (exists) type.value = label;
        }
        if (success) success.hidden = true;
        form.hidden = false;
        const asideSteps = $("#brief-steps");
        if (asideSteps) asideSteps.hidden = false;
        showStep(1, false);
        toast(opts.service.title + " selected — complete your brief.", "info");
      }
      const section = $("#brief");
      if (section) {
        const top = section.getBoundingClientRect().top + window.scrollY - 70;
        window.scrollTo({ top, behavior: reducedMotion ? "auto" : "smooth" });
      }
    };

    showStep(0, false);
  }

  /* ----------------------------------------------------------
     CONTACT FORM
     ---------------------------------------------------------- */
  function initContact() {
    const form = $("#contact-form");
    if (!form) return;
    const status = $("#form-status");
    const note = $("#form-note-text");
    const submit = $("#contact-submit");
    const endpoint = (SITE.contactEndpoint || "").trim();

    const categories = CONTACT.categories || [];
    const select = $("#cf-category");
    if (select) categories.forEach((c) => select.append(h("option", { value: c, text: c })));

    if (note) {
      note.textContent = endpoint
        ? "This message is stored securely and reviewed personally by Shaheer. Fields marked * are required."
        : "The contact backend is not connected yet — use the direct contact links until it is deployed.";
    }

    const setStatus = (text, kind, withMailto) => {
      if (!status) return;
      status.textContent = text || "";
      status.className = "form-status" + (kind ? " is-" + kind : "");
      if (withMailto && I.email) {
        status.append(" ");
        status.append(h("a", { href: "mailto:" + I.email, style: "color:var(--accent);border-bottom:1px solid var(--accent-line)", text: "Open email app →" }));
      }
    };

    const fieldWrap = (input) => input && input.closest(".field");
    const setError = (input, msg) => {
      const wrap = fieldWrap(input);
      if (!wrap) return;
      wrap.classList.toggle("has-error", Boolean(msg));
      const err = $(".field-error", wrap);
      if (err) err.textContent = msg || "";
      if (msg) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    };
    const clearError = (input) => setError(input, "");

    const validate = () => {
      const name = $("#cf-name");
      const email = $("#cf-email");
      const subject = $("#cf-subject");
      const message = $("#cf-message");
      const budget = $("#cf-budget");
      let firstBad = null;
      const fail = (input, msg) => {
        setError(input, msg);
        if (!firstBad) firstBad = input;
      };

      if (!name.value.trim() || name.value.trim().length < 2) fail(name, "Please enter your full name (2+ characters).");
      else clearError(name);

      const emailVal = email.value.trim();
      if (!emailVal) fail(email, "Please enter your email address.");
      else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailVal)) fail(email, "Please enter a valid email address.");
      else clearError(email);

      if (!subject.value.trim() || subject.value.trim().length < 3) fail(subject, "Please add a short subject (3+ characters).");
      else clearError(subject);

      if (!message.value.trim() || message.value.trim().length < 20) fail(message, "Please describe your project in at least 20 characters.");
      else clearError(message);

      if (budget && budget.value.length > 60) fail(budget, "Budget field is too long.");
      else if (budget) clearError(budget);

      if (firstBad) {
        firstBad.focus({ preventScroll: false });
        return false;
      }
      return true;
    };

    ["cf-name", "cf-email", "cf-subject", "cf-message", "cf-budget"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener("input", () => clearError(el));
    });

    const setLoading = (loading) => {
      if (!submit) return;
      if (!submit.dataset.html) submit.dataset.html = submit.innerHTML;
      submit.disabled = loading;
      submit.innerHTML = loading ? "Sending…" : submit.dataset.html;
    };

    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      setStatus("", "");
      if (!validate()) {
        setStatus("Please review the highlighted fields.", "err");
        return;
      }

      const honeypot = $("#cf-website");
      if (honeypot && honeypot.value.trim() !== "") return;

      let last = 0;
      try { last = Number(localStorage.getItem("ms-form-last") || 0); } catch (err) { /* ignore */ }
      if (Date.now() - last < 30000) {
        setStatus("Please wait a few seconds before sending another message.", "err");
        return;
      }

      if (!endpoint) {
        setStatus("The contact backend is not configured yet. Please use the direct contact links.", "info", true);
        toast("Contact backend not configured — message not sent.", "err");
        return;
      }

      const payload = {
        type: "contact",
        name: $("#cf-name").value.trim(),
        email: $("#cf-email").value.trim(),
        subject: $("#cf-subject").value.trim(),
        category: $("#cf-category").value,
        budget: $("#cf-budget") ? $("#cf-budget").value.trim() : "",
        message: $("#cf-message").value.trim(),
        website: honeypot ? honeypot.value : "",
        page: window.location.href,
      };
      if (SITE.formAccessKey) payload.accessKey = SITE.formAccessKey;

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 15000);
      setLoading(true);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        window.clearTimeout(timer);
        if (!res.ok) throw new Error("Request failed with status " + res.status);
        setStatus("Message sent successfully. I'll get back to you soon.", "ok");
        toast("Message sent — thank you.", "ok");
        form.reset();
        try { localStorage.setItem("ms-form-last", String(Date.now())); } catch (err) { /* ignore */ }
      } catch (err) {
        window.clearTimeout(timer);
        const aborted = err && err.name === "AbortError";
        setStatus(aborted ? "The request timed out. Please try again." : "Message could not be sent. Please try again or email directly.", "err", true);
        toast("Message could not be sent.", "err");
      } finally {
        setLoading(false);
      }
    });
  }

  /* ----------------------------------------------------------
     FOOTER / MISC
     ---------------------------------------------------------- */
  function initMisc() {
    document.addEventListener("click", (e) => {
      const a = e.target.closest && e.target.closest('a[href="#"]');
      if (a) e.preventDefault();
    });
  }

  /* ----------------------------------------------------------
     BOOT
     ---------------------------------------------------------- */
  function applyRemoteSections() {
    if (!remoteSections) return;
    const map = {
      skills: "skills",
      services: "services",
      projects: "projects",
      process: "process",
      strengths: "why",
      certificates: "certificates",
      brief: "brief",
    };
    Object.entries(map).forEach(([key, id]) => {
      if (remoteSections[key] !== false) return;
      const section = document.getElementById(id);
      if (section) section.hidden = true;
      $$('a[href="#' + id + '"]').forEach((a) => { a.hidden = true; });
    });
  }

  function applyOgMeta() {
    const title = CFG.seo && CFG.seo.title ? CFG.seo.title : document.title;
    const description = CFG.seo && CFG.seo.description ? CFG.seo.description : "";
    const image = CFG.seo && CFG.seo.ogImage ? CFG.seo.ogImage : "";
    const url = location.origin + location.pathname;
    const set = (selector, attr, value) => {
      const tag = document.querySelector(selector);
      if (tag && value) tag.setAttribute(attr, value);
    };
    set('meta[property="og:title"]', "content", title);
    set('meta[property="og:description"]', "content", description);
    if (image) {
      const full = /^https?:\/\//i.test(image) ? image : location.origin + "/" + String(image).replace(/^\//, "");
      set('meta[property="og:image"]', "content", full);
      set('meta[name="twitter:image"]', "content", full);
    }
    set('meta[property="og:url"]', "content", url);
    set('meta[property="twitter:title"]', "content", title);
    set('meta[name="twitter:title"]', "content", title);
    set('meta[name="twitter:description"]', "content", description);
  }

  function openPendingProject() {
    if (!pendingProject) return;
    const match = (CFG.projects || []).find((p) => String(p.id) === pendingProject && p.enabled !== false);
    if (match) openProject(match);
    pendingProject = "";
  }

  async function boot() {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    const navEntry = performance.getEntriesByType ? performance.getEntriesByType("navigation")[0] : null;
    const isReload = Boolean(navEntry && navEntry.type === "reload");
    const toTop = () => window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    if (isReload) {
      if (location.hash) history.replaceState(null, "", location.pathname + location.search);
      toTop();
      window.addEventListener("load", toTop, { once: true });
      // Browsers (especially mobile) restore the old scroll position after
      // reload, sometimes long after load. Hold the page at the top until the
      // visitor actually interacts.
      let holdTop = true;
      const release = () => { holdTop = false; };
      window.addEventListener("touchstart", release, { once: true, passive: true });
      window.addEventListener("wheel", release, { once: true, passive: true });
      window.addEventListener("keydown", release, { once: true });
      const holdScroll = () => { if (holdTop) toTop(); };
      window.addEventListener("scroll", holdScroll, { passive: true });
      [100, 300, 700, 1200, 2000].forEach((delay) => window.setTimeout(() => { if (holdTop) toTop(); }, delay));
      window.setTimeout(() => {
        holdTop = false;
        window.removeEventListener("scroll", holdScroll);
      }, 2400);
    } else if (!location.hash) {
      toTop();
    }
    if (!isReload && location.hash.indexOf("#project-") === 0) {
      try { pendingProject = decodeURIComponent(location.hash.slice(9)); } catch (e) { pendingProject = ""; }
    }
    const finishLoader = initLoader();
    const remote = await loadContent();
    if (remote) applyRemoteContent(remote);

    applyIdentity();
    renderSocials();
    renderContactList();
    initTheme();
    initSkillsExplorer();
    initServices();
    initProjects();
    initProjectModal();
    initCertificates();
    initCertModal();
    initProcess();
    initStrengths();
    initCredentials();
    initBrief();
    initContact();
    initNav();
    initMisc();
    initReveal();
    initCursor();
    initHeroParallax();
    initTilt();
    initChapterRail();
    applyRemoteSections();
    applyOgMeta();
    openPendingProject();

    window.ShaheerSite = {
      toast,
      config: CFG,
      prefillBrief: (opts) => prefillBrief(opts),
      get contentSource() { return remote ? "backend" : "config"; },
    };

    if (finishLoader) window.setTimeout(finishLoader, 120);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
