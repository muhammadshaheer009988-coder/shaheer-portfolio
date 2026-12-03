/* ============================================================
   MUHAMMAD SHAHEER — Admin console client
   Talks to the authenticated /api/admin endpoints only.
   No credentials are stored in this file; CSRF token lives in memory.
   ============================================================ */
(function () {
  "use strict";

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  const state = {
    csrf: null,
    user: null,
    meta: null,
    route: "overview",
    renderSeq: 0,
    overview: null,
    skills: [],
    services: [],
    projects: [],
    certificates: [],
    experience: [],
    education: [],
    inquiryFilter: { status: "new", q: "", page: 1 },
    messageFilter: { status: "new", q: "" },
    mfaSetup: null,
    drawerCleanup: null,
  };

  const ROUTES = {
    overview: { kicker: "Workspace", title: "Overview" },
    launch: { kicker: "Workspace", title: "Launch Readiness" },
    inquiries: { kicker: "Workspace", title: "Inquiries" },
    messages: { kicker: "Workspace", title: "Messages" },
    profile: { kicker: "Content", title: "Profile" },
    skills: { kicker: "Content", title: "Skills" },
    services: { kicker: "Content", title: "Services" },
    projects: { kicker: "Content", title: "Projects" },
    certificates: { kicker: "Content", title: "Certificates" },
    credentials: { kicker: "Content", title: "Experience & Education" },
    blocks: { kicker: "Content", title: "Process & Strengths" },
    media: { kicker: "System", title: "Media Library" },
    appearance: { kicker: "System", title: "Website Appearance" },
    theme: { kicker: "System", title: "Theme Settings" },
    seo: { kicker: "System", title: "SEO Settings" },
    settings: { kicker: "System", title: "Appearance" },
    security: { kicker: "System", title: "Security" },
    sessions: { kicker: "System", title: "Sessions" },
    audit: { kicker: "System", title: "Audit log" },
    backup: { kicker: "System", title: "Backup Information" },
    status: { kicker: "System", title: "System Status" },
  };

  const ICON_SUGGESTIONS = [
    "code", "brush", "layers", "grid", "browser", "server", "database", "shield",
    "cloud", "terminal", "bolt", "flow", "api", "settings", "sparkles", "eye",
    "lock", "key", "globe", "chart", "cart", "user", "mail", "phone", "search",
    "rocket", "bug", "wrench", "cpu", "plug",
  ];

  class ApiError extends Error {
    constructor(message, status, data) {
      super(message);
      this.status = status;
      this.data = data || {};
    }
  }

  /* ------------------------------ DOM helpers ------------------------------ */

  function h(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value == null || value === false) continue;
        if (key === "class") node.className = value;
        else if (key === "text") node.textContent = value;
        else if (key === "html") node.innerHTML = value;
        else if (key === "dataset") Object.assign(node.dataset, value);
        else if (key === "checked") node.checked = !!value;
        else if (key === "value") node.value = value;
        else if (key === "disabled") node.disabled = !!value;
        else if (key === "hidden") node.hidden = !!value;
        else if (key.startsWith("on") && typeof value === "function") {
          node.addEventListener(key.slice(2).toLowerCase(), value);
        } else node.setAttribute(key, value);
      }
    }
    for (const child of children.flat()) {
      if (child == null || child === false) continue;
      node.append(child);
    }
    return node;
  }

  function icon(name) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "i");
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", `#i-${name}`);
    svg.append(use);
    return svg;
  }

  function button(label, opts = {}) {
    const classes = ["btn"];
    if (opts.variant === "gold") classes.push("btn-gold");
    else if (opts.variant === "danger") classes.push("btn-danger");
    else if (opts.variant === "ghost") classes.push("btn-ghost");
    if (opts.small) classes.push("btn-sm");
    if (opts.block) classes.push("btn-block");
    const el = h("button", { type: opts.type || "button", class: classes.join(" ") }, opts.icon ? icon(opts.icon) : null, label ? h("span", { text: label }) : null);
    if (opts.onClick) el.addEventListener("click", opts.onClick);
    if (opts.disabled) el.disabled = true;
    return el;
  }

  function iconButton(name, label, onClick, { danger = false } = {}) {
    const el = h("button", { type: "button", class: `icon-btn${danger ? " danger" : ""}`, "aria-label": label, title: label }, icon(name));
    if (onClick) el.addEventListener("click", onClick);
    return el;
  }

  function field(labelText, control, { span = false, hint = "", required = false } = {}) {
    const label = h("label", { class: "field-label" }, labelText, required ? h("span", { class: "req", text: " *" }) : null);
    const wrap = h("div", { class: `field${span ? " span-2" : ""}` }, label, control);
    if (hint) wrap.append(h("span", { class: "hint", text: hint }));
    return wrap;
  }

  function input(value = "", opts = {}) {
    return h("input", {
      type: opts.type || "text",
      value: value == null ? "" : value,
      placeholder: opts.placeholder || "",
      autocomplete: opts.autocomplete || "off",
      maxlength: opts.maxlength || null,
      min: opts.min ?? null,
      max: opts.max ?? null,
      step: opts.step || null,
      list: opts.list || null,
      inputmode: opts.inputmode || null,
      required: opts.required || false,
    });
  }

  function textarea(value = "", opts = {}) {
    return h("textarea", {
      rows: opts.rows || 4,
      placeholder: opts.placeholder || "",
      maxlength: opts.maxlength || null,
    }, value == null ? "" : String(value));
  }

  function select(options, value) {
    const el = h("select");
    for (const opt of options) {
      const option = h("option", { value: opt.value, text: opt.label });
      el.append(option);
    }
    el.value = value == null ? "" : value;
    return el;
  }

  function switchRow(title, description, checked) {
    const inputEl = h("input", { type: "checkbox", checked: !!checked, "aria-label": title });
    const wrap = h(
      "label",
      { class: "switch-row" },
      h("span", {}, h("strong", { text: title }), description ? h("small", { text: description }) : null),
      h("span", { class: "switch" }, inputEl, h("span"))
    );
    return { wrap, input: inputEl };
  }

  function toast(message, tone = "info") {
    const stack = $("#toast-stack");
    if (!stack) return;
    const toneIcon = tone === "success" ? "check" : tone === "error" ? "alert" : "shield";
    const el = h("div", { class: `toast is-${tone}`, role: "status" }, icon(toneIcon), h("span", { text: message }));
    stack.append(el);
    const remove = () => {
      el.classList.add("is-out");
      setTimeout(() => el.remove(), 280);
    };
    el.addEventListener("click", remove);
    setTimeout(remove, tone === "error" ? 6000 : 4200);
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(iso);
    return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function fmtBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return n + " B";
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + " KB";
    return (n / (1024 * 1024)).toFixed(1) + " MB";
  }

  function fmtDateTime(iso) {
    if (!iso) return "—";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(iso);
    return `${date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })} · ${date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}`;
  }

  function initials(name) {
    return String(name || "?")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0].toUpperCase())
      .join("");
  }

  function badge(text, tone = "muted") {
    return h("span", { class: `badge badge-${tone}`, text });
  }

  function statusTone(status) {
    return {
      new: "new",
      reviewing: "warn",
      contacted: "cyan",
      accepted: "ok",
      closed: "muted",
      read: "cyan",
      replied: "ok",
      archived: "muted",
    }[status] || "muted";
  }

  function statusBadge(status) {
    return badge(String(status || "new"), statusTone(status));
  }

  function pageHead(title, subtitle, actions = []) {
    return h(
      "div",
      { class: "page-head" },
      h("div", {}, h("h2", { text: title }), subtitle ? h("p", { text: subtitle }) : null),
      actions.length ? h("div", { class: "page-actions" }, actions) : null
    );
  }

  function emptyState(iconName, title, text, action) {
    return h(
      "div",
      { class: "empty-state" },
      h("div", { class: "empty-ico" }, icon(iconName)),
      h("h3", { text: title }),
      h("p", { text }),
      action || null
    );
  }

  function loading() {
    return h("div", { class: "loading-state" }, h("div", { class: "spinner" }), h("span", { text: "Loading secure data…" }));
  }

  function table(columns, rows, { clickable = false, onRow } = {}) {
    const thead = h("thead", {}, h("tr", {}, columns.map((col) => h("th", { text: col.label }))));
    const tbody = h("tbody");
    for (const row of rows) {
      const tr = h("tr", { class: clickable ? "is-clickable" : "" });
      for (const col of columns) {
        const content = col.cell(row);
        tr.append(h("td", {}, content instanceof Node ? content : h("span", { text: content == null ? "—" : String(content) })));
      }
      if (clickable && onRow) tr.addEventListener("click", (event) => {
        if (event.target.closest("button, a")) return;
        onRow(row);
      });
      tbody.append(tr);
    }
    return h("div", { class: "table-wrap" }, h("table", { class: "data-table" }, thead, tbody));
  }

  function panel(title, subtitle, body, actions = []) {
    return h(
      "section",
      { class: "panel" },
      h(
        "div",
        { class: "panel-head" },
        h("div", {}, h("h3", { text: title }), subtitle ? h("p", { text: subtitle }) : null),
        actions.length ? h("div", { class: "inline-actions" }, actions) : null
      ),
      body
    );
  }

  function detailItem(key, value, { wide = false, muted = false } = {}) {
    return h(
      "div",
      { class: `detail-item${wide ? " wide" : ""}` },
      h("span", { class: "k", text: key }),
      h("span", { class: `v${muted ? " muted" : ""}`, text: value == null || value === "" ? "—" : String(value) })
    );
  }

  function actionsRow({ submitLabel = "Save", danger, onDanger, cancel = true } = {}) {
    const row = h("div", { class: "drawer-actions" });
    const left = h("div", { class: "danger-zone" });
    if (danger) left.append(button(danger, { variant: "danger", small: true, icon: "trash", onClick: onDanger }));
    row.append(left);
    if (cancel) row.append(button("Cancel", { variant: "ghost", onClick: closeDrawer }));
    row.append(button(submitLabel, { variant: "gold", type: "submit", icon: "check" }));
    return row;
  }

  /* ------------------------------ API layer ------------------------------ */

  function signedOut(message) {
    state.user = null;
    state.csrf = null;
    state.meta = null;
    closeDrawer(true);
    $("#app-view").hidden = true;
    $("#login-view").hidden = false;
    document.body.classList.remove("drawer-open");
    if (message) showLoginError(message);
  }

  async function sessionFetch() {
    try {
      const res = await fetch("/api/admin/session", {
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      if (!res.ok) return null;
      return await res.json();
    } catch {
      return null;
    }
  }

  async function api(path, { method = "GET", body, retry = true } = {}) {
    const headers = { Accept: "application/json" };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    if (state.csrf && method !== "GET") headers["x-csrf-token"] = state.csrf;
    let res;
    try {
      res = await fetch(path, {
        method,
        headers,
        credentials: "same-origin",
        body: body !== undefined ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new ApiError("Network error. Check that the server is running.", 0, {});
    }
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (res.status === 401 && !path.endsWith("/login")) {
      signedOut("Your session expired. Please sign in again.");
      throw new ApiError("Session expired.", 401, data || {});
    }
    if (res.status === 403 && retry && state.user) {
      const session = await sessionFetch();
      if (session && session.csrfToken) {
        state.csrf = session.csrfToken;
        return api(path, { method, body, retry: false });
      }
    }
    if (!res.ok) {
      throw new ApiError((data && data.error) || `Request failed (${res.status}).`, res.status, data || {});
    }
    return data || {};
  }

  /* ------------------------------ drawer ------------------------------ */

  function openDrawer({ kicker, title, build, onSubmit }) {
    const body = $("#drawer-body");
    body.textContent = "";
    const form = h("form", { novalidate: true });
    build(form);
    if (onSubmit) {
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const submit = form.querySelector('button[type="submit"]');
        const label = submit ? submit.textContent : "Save";
        if (submit) {
          submit.disabled = true;
          submit.textContent = "Saving…";
        }
        try {
          await onSubmit();
        } catch (error) {
          toast(error.message || "Could not save.", "error");
          if (error.status === 422) {
            const first = form.querySelector("input, select, textarea");
            if (first) first.focus();
          }
        } finally {
          if (submit && submit.isConnected) {
            submit.disabled = false;
            submit.textContent = label;
          }
        }
      });
    }
    body.append(form);
    $("#drawer-kicker").textContent = kicker || "Editor";
    $("#drawer-title").textContent = title || "Edit";
    $("#drawer").hidden = false;
    $("#drawer-backdrop").hidden = false;
    document.body.classList.add("drawer-open");
    const focusable = body.querySelector("input, select, textarea, button");
    if (focusable) setTimeout(() => focusable.focus(), 60);
  }

  function closeDrawer(instant = false) {
    const drawer = $("#drawer");
    if (!drawer || drawer.hidden) return;
    drawer.hidden = true;
    $("#drawer-backdrop").hidden = true;
    $("#drawer-body").textContent = "";
    document.body.classList.remove("drawer-open");
    if (!instant) $("#drawer-close").focus();
  }

  let confirmResolver = null;
  function confirmDialog(message, { title = "Are you sure?", okLabel = "Delete" } = {}) {
    $("#confirm-title").textContent = title;
    $("#confirm-message").textContent = message;
    $("#confirm-ok").textContent = okLabel;
    $("#confirm-backdrop").hidden = false;
    $("#confirm-cancel").focus();
    return new Promise((resolve) => {
      confirmResolver = resolve;
    });
  }

  function resolveConfirm(value) {
    $("#confirm-backdrop").hidden = true;
    if (confirmResolver) {
      const resolve = confirmResolver;
      confirmResolver = null;
      resolve(value);
    }
  }

  /* ------------------------------ uploads ------------------------------ */

  function uploadToServer(file) {
    return new Promise((resolve, reject) => {
      const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
      if (!allowed.includes(file.type)) {
        reject(new Error("Choose a JPEG, PNG, WebP image or a PDF."));
        return;
      }
      if (file.size > 6 * 1024 * 1024) {
        reject(new Error("File is larger than 6 MB."));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read that file."));
      reader.onload = async () => {
        try {
          const base64 = String(reader.result).split(",")[1] || "";
          const data = await api("/api/admin/media", {
            method: "POST",
            body: { name: file.name, mime: file.type, data: base64 },
          });
          resolve(data.file);
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsDataURL(file);
    });
  }

  function uploadButton(accept, onFile, label = "Upload") {
    const fileInput = h("input", { type: "file", accept });
    const wrap = h("label", { class: "upload-btn" }, icon("upload"), h("span", { text: label }), fileInput);
    fileInput.addEventListener("change", async () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = "";
      if (!file) return;
      wrap.classList.add("is-busy");
      try {
        const saved = await uploadToServer(file);
        await onFile(saved);
        toast("File uploaded.", "success");
      } catch (error) {
        toast(error.message || "Upload failed.", "error");
      } finally {
        wrap.classList.remove("is-busy");
      }
    });
    return wrap;
  }

  function previewFor(url, accept) {
    const box = h("div", { class: "upload-preview" });
    if (!url) {
      box.append(h("span", { class: "muted", text: "Nothing uploaded yet." }));
      return box;
    }
    const isImage = /\.(jpe?g|png|webp|avif)(\?|$)/i.test(url) || (accept || "").startsWith("image/");
    const resolved = /^(https?:)?\/\//i.test(url) || url.startsWith("/") ? url : "/" + url.replace(/^\.?\//, "");
    if (isImage) {
      const img = h("img", { src: resolved, alt: "Uploaded preview" });
      img.addEventListener("error", () => {
        box.textContent = "";
        box.append(h("span", { class: "muted", text: "Preview unavailable — path saved." }));
      });
      box.append(img, h("span", { class: "file-chip", text: url }));
    } else {
      box.append(h("span", { class: "file-chip" }, icon("folder"), h("span", { text: url })));
    }
    return box;
  }

  function uploadField({ label, value = "", accept = "image/jpeg,image/png,image/webp", hint = "", required = false }) {
    const urlInput = input(value, { placeholder: "Paste a URL or upload a file" });
    const controls = h("div", { class: "upload-controls" }, urlInput);
    let preview = previewFor(value, accept);
    const refresh = (url) => {
      const next = previewFor(url, accept);
      preview.replaceWith(next);
      preview = next;
    };
    const upload = uploadButton(accept, async (saved) => {
      urlInput.value = saved.url;
      refresh(saved.url);
    }, accept.includes("pdf") ? "Upload file" : "Upload image");
    controls.append(upload);
    urlInput.addEventListener("input", () => refresh(urlInput.value.trim()));
    const wrap = h("div", { class: "upload-field" }, controls, preview);
    return { wrap, input: urlInput, field: field(label, wrap, { hint, required }) };
  }

  function galleryUpload(textareaEl) {
    return uploadButton("image/jpeg,image/png,image/webp", async (saved) => {
      const current = textareaEl.value.trim();
      textareaEl.value = current ? `${current}\n${saved.url}` : saved.url;
    }, "Upload image");
  }

  /* ------------------------------ login ------------------------------ */

  function showLoginError(message) {
    const el = $("#login-error");
    el.textContent = message;
    el.hidden = !message;
  }

  async function boot() {
    const session = await sessionFetch();
    if (session && session.user) {
      enterApp(session);
      return;
    }
    $("#login-view").hidden = false;
    $("#app-view").hidden = true;
  }

  function enterApp(session) {
    state.user = session.user;
    state.csrf = session.csrfToken;
    $("#login-view").hidden = true;
    $("#app-view").hidden = false;
    $("#admin-email").textContent = session.user.email;
    $("#login-form").reset();
    $("#login-totp-wrap").hidden = true;
    showLoginError("");
    loadMeta().catch(() => toast("Could not load taxonomy metadata.", "error"));
    const id = (location.hash || "#overview").slice(1);
    navigate(ROUTES[id] ? id : "overview", true);
    loadNavCount();
  }

  async function loadMeta() {
    if (state.meta) return state.meta;
    state.meta = await api("/api/admin/meta");
    return state.meta;
  }

  async function loadNavCount() {
    try {
      const data = await api("/api/admin/overview");
      state.overview = data;
      const count = (data.counts.inquiries && data.counts.inquiries.new) || 0;
      const badgeEl = $("#nav-new-count");
      badgeEl.hidden = count < 1;
      badgeEl.textContent = count > 99 ? "99+" : String(count);
    } catch {
      /* silent — overview will surface errors */
    }
  }

  $("#login-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const submit = $("#login-submit");
    const email = $("#login-email").value.trim();
    const password = $("#login-password").value;
    const totp = $("#login-totp").value.trim();
    showLoginError("");
    submit.disabled = true;
    submit.textContent = "Signing in…";
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email, password, totp }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.mfaRequired) {
          $("#login-totp-wrap").hidden = false;
          $("#login-totp").focus();
        }
        showLoginError(data.error || "Sign in failed.");
        return;
      }
      enterApp(data);
    } catch {
      showLoginError("Network error. Make sure the server is running.");
    } finally {
      submit.disabled = false;
      submit.textContent = "Sign in";
    }
  });

  $("#logout-btn").addEventListener("click", async () => {
    try {
      await api("/api/admin/logout", { method: "POST" });
      signedOut("");
      toast("Signed out.", "success");
    } catch (error) {
      toast(error.message, "error");
    }
  });

  /* ------------------------------ routing ------------------------------ */

  function navigate(id, force = false) {
    if (!ROUTES[id]) id = "overview";
    const nextHash = `#${id}`;
    if (location.hash !== nextHash) location.hash = nextHash;
    loadRoute(id);
  }

  function setActiveNav(id) {
    $$("#side-nav a[data-route]").forEach((a) => {
      const active = a.dataset.route === id;
      a.classList.toggle("is-active", active);
      if (active) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
  }

  function setTopbar(id) {
    const meta = ROUTES[id] || ROUTES.overview;
    $("#topbar-kicker").textContent = meta.kicker;
    $("#topbar-title").textContent = meta.title;
    document.title = `${meta.title} — Admin · Muhammad Shaheer`;
  }

  async function loadRoute(id) {
    if (!ROUTES[id]) id = "overview";
    if (!state.user) return;
    state.route = id;
    setActiveNav(id);
    setTopbar(id);
    closeDrawer(true);
    closeSidebar();
    const seq = ++state.renderSeq;
    const view = $("#view");
    view.textContent = "";
    const loader = loading();
    view.append(loader);
    try {
      const renderers = {
        overview: renderOverview,
        launch: renderLaunch,
        inquiries: renderInquiries,
        messages: renderMessages,
        profile: renderProfile,
        skills: renderSkills,
        services: renderServices,
        projects: renderProjects,
        certificates: renderCertificates,
        credentials: renderCredentials,
        blocks: renderBlocks,
        media: renderMedia,
        appearance: renderAppearance,
        theme: renderTheme,
        seo: renderSeo,
        settings: renderAppearance,
        security: renderSecurity,
        sessions: renderSessions,
        audit: renderAudit,
        backup: renderBackup,
        status: renderStatus,
      };
      const renderer = renderers[id] || renderOverview;
      await renderer(view, seq);
      if (loader.isConnected) loader.remove();
    } catch (error) {
      if (seq !== state.renderSeq) return;
      if (error.status === 401) return;
      view.textContent = "";
      view.append(
        emptyState("alert", "Could not load this section", error.message || "Unexpected error.", button("Try again", { variant: "ghost", icon: "refresh", onClick: () => loadRoute(id) }))
      );
      toast(error.message || "Request failed.", "error");
    }
  }

  function refreshCurrent() {
    loadRoute(state.route);
    loadNavCount();
  }

  window.addEventListener("hashchange", () => {
    const id = (location.hash || "#overview").slice(1);
    if (ROUTES[id] && id !== state.route && state.user) loadRoute(id);
  });

  $("#refresh-btn").addEventListener("click", () => {
    if (!state.user) return;
    refreshCurrent();
    toast("Refreshed.", "info");
  });

  function openSidebar() {
    $("#sidebar").classList.add("is-open");
    $("#sidebar-overlay").hidden = false;
  }
  function closeSidebar() {
    $("#sidebar").classList.remove("is-open");
    $("#sidebar-overlay").hidden = true;
  }
  $("#menu-btn").addEventListener("click", openSidebar);
  $("#sidebar-overlay").addEventListener("click", closeSidebar);

  $("#drawer-close").addEventListener("click", () => closeDrawer());
  $("#drawer-backdrop").addEventListener("click", () => closeDrawer());
  $("#confirm-cancel").addEventListener("click", () => resolveConfirm(false));
  $("#confirm-ok").addEventListener("click", () => resolveConfirm(true));
  $("#confirm-backdrop").addEventListener("click", (event) => {
    if (event.target === $("#confirm-backdrop")) resolveConfirm(false);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!$("#confirm-backdrop").hidden) return resolveConfirm(false);
    if (!$("#drawer").hidden) return closeDrawer();
    closeSidebar();
  });

  /* ---------------------------- overview ---------------------------- */

  async function renderOverview(view, seq) {
    const data = await api("/api/admin/overview");
    if (seq !== state.renderSeq) return;
    state.overview = data;
    const c = data.counts;
    const newInquiries = c.inquiries.new || 0;
    const badgeEl = $("#nav-new-count");
    badgeEl.hidden = newInquiries < 1;
    badgeEl.textContent = newInquiries > 99 ? "99+" : String(newInquiries);

    const statCards = [
      {
        icon: "inbox",
        label: "New inquiries",
        value: newInquiries,
        sub: `${c.inquiries.total} total · ${c.inquiries.reviewing} in review`,
        action: "#inquiries",
      },
      {
        icon: "folder",
        label: "Published projects",
        value: c.projects.published,
        sub: `${c.projects.total} total · ${c.projects.featured} featured`,
        action: "#projects",
      },
      {
        icon: "code",
        label: "Published skills",
        value: c.skills.published,
        sub: `${c.skills.total} in taxonomy · no percentages`,
        action: "#skills",
      },
      {
        icon: "layers",
        label: "Live services",
        value: c.services.published,
        sub: `${c.services.total} total services`,
        action: "#services",
      },
      {
        icon: "mail",
        label: "New messages",
        value: c.messages.new || 0,
        sub: `${c.messages.total} total · ${c.messages.replied || 0} replied`,
        action: "#messages",
      },
      {
        icon: "award",
        label: "Certificates",
        value: c.certificates.published,
        sub: `${c.certificates.total} total · verified links`,
        action: "#certificates",
      },
    ];

    const grid = h("div", { class: "stat-grid" });
    for (const card of statCards) {
      const el = h(
        "a",
        { class: "stat-card", href: card.action, "aria-label": `${card.label}: ${card.value}` },
        h("div", { class: "stat-top" }, h("span", { class: "stat-ico" }, icon(card.icon)), h("span", { class: "stat-label", text: card.label })),
        h("div", { class: "stat-value", text: String(card.value) }),
        h("div", { class: "stat-sub", text: card.sub })
      );
      el.style.textDecoration = "none";
      grid.append(el);
    }

    const recentInquiries = h("div", { class: "recent-list" });
    if (!data.recentInquiries.length) {
      recentInquiries.append(emptyState("inbox", "No inquiries yet", "Project briefs submitted through the public form will appear here.", button("Open inquiries", { variant: "ghost", small: true, onClick: () => navigate("inquiries") })));
    } else {
      for (const item of data.recentInquiries) {
        const btn = h(
          "button",
          { type: "button", class: "recent-item" },
          h("span", { class: "recent-avatar", text: initials(item.fullName) }),
          h(
            "span",
            { class: "recent-info" },
            h("strong", { text: item.fullName || item.email }),
            h("span", { text: `${item.category || item.projectType || "General"} · ${item.email}` })
          ),
          h("span", { class: "recent-meta" }, statusBadge(item.status), h("time", { text: fmtDate(item.createdAt) }))
        );
        btn.addEventListener("click", () => openInquiry(item.id));
        recentInquiries.append(btn);
      }
    }

    const auditList = h("ul", { class: "audit-mini" });
    if (!data.recentAudit.length) {
      auditList.append(h("li", {}, h("span", { class: "audit-dot" }), h("span", { text: "No audit events yet." })));
    } else {
      for (const event of data.recentAudit) {
        auditList.append(
          h(
            "li",
            {},
            h("span", { class: "audit-dot" }),
            h("span", {}, h("b", { text: event.action }), h("br"), h("span", { text: `${event.actor || "system"} · ${fmtDateTime(event.createdAt)}` }))
          )
        );
      }
    }

    view.append(
      pageHead("Overview", "Real counts from the SQLite database — no invented statistics.", [
        button("View public site", { variant: "ghost", icon: "external", onClick: () => window.open("/", "_blank", "noopener") }),
      ]),
      grid,
      h(
        "div",
        { class: "overview-grid" },
        panel("Recent inquiries", "Newest project briefs", h("div", { class: "panel-body flush" }, recentInquiries), [
          button("All inquiries", { small: true, variant: "ghost", onClick: () => navigate("inquiries") }),
        ]),
        h(
          "div",
          {},
          panel("Latest activity", "Every admin action is written to the audit log", h("div", { class: "panel-body flush" }, auditList), [
            button("Audit log", { small: true, variant: "ghost", onClick: () => navigate("audit") }),
          ]),
          panel(
            "Storage & database",
            null,
            h(
              "div",
              { class: "panel-body" },
              h("ul", { class: "list-plain" },
                h("li", {}, icon("db"), h("span", { text: `${c.auditEvents} audit events recorded` })),
                h("li", {}, icon("check"), h("span", { text: `${c.experience} published experience · ${c.education} published education entries` })),
                h("li", {}, icon("shield"), h("span", { text: "Media uploads validated by type and size" }))
              )
            )
          )
        )
      )
    );
  }

  /* ---------------------------- profile ---------------------------- */

  async function renderProfile(view, seq) {
    const data = await api("/api/admin/profile");
    if (seq !== state.renderSeq) return;
    const p = data.profile;
    const photo = uploadField({ label: "Portrait photo", value: p.photo, accept: "image/jpeg,image/png,image/webp", hint: "Shown in the About section. Leave empty to keep the monogram card." });
    const cv = uploadField({ label: "CV file", value: p.cv, accept: "application/pdf,image/jpeg,image/png,image/webp", hint: "PDF recommended. CV buttons stay hidden while empty." });
    const name = input(p.name, { required: true, maxlength: 120 });
    const monogram = input(p.monogram, { maxlength: 6 });
    const title = input(p.title, { maxlength: 120 });
    const tagline = input(p.tagline, { maxlength: 200 });
    const description = textarea(p.description, { rows: 5, maxlength: 2500, placeholder: "Short introduction shown in the About section." });
    const location = input(p.location, { maxlength: 120 });
    const availability = textarea(p.availability, { rows: 3, maxlength: 600 });
    const email = input(p.email, { type: "email", maxlength: 254 });
    const phone = input(p.phone, { maxlength: 40, placeholder: "Optional display number" });

    const form = h(
      "form",
      { class: "panel" },
      h("div", { class: "panel-head" }, h("div", {}, h("h3", { text: "Public profile" }), h("p", { text: "These values feed the public site through /api/content." }))),
      h(
        "div",
        { class: "panel-body" },
        h("div", { class: "form-grid" },
          field("Full name", name, { required: true }),
          field("Monogram", monogram, { hint: "Two letters is ideal." }),
          field("Professional title", title),
          field("Tagline", tagline, { span: true }),
          field("About / description", description, { span: true }),
          field("Location", location),
          field("Public email", email),
          field("Phone", phone),
          field("Availability note", availability, { span: true }),
          photo.field,
          cv.field
        ),
        h("div", { class: "drawer-actions", style: "border-top:0;padding-top:4px;margin-top:4px;" }, button("Save profile", { variant: "gold", type: "submit", icon: "check" }))
      )
    );

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const save = form.querySelector('button[type="submit"]');
      save.disabled = true;
      try {
        await api("/api/admin/profile", {
          method: "PUT",
          body: {
            name: name.value,
            monogram: monogram.value,
            title: title.value,
            tagline: tagline.value,
            description: description.value,
            photo: photo.input.value,
            cv: cv.input.value,
            location: location.value,
            availability: availability.value,
            email: email.value,
            phone: phone.value,
          },
        });
        toast("Profile saved. Public site will use the new values.", "success");
      } catch (error) {
        toast(error.message, "error");
      } finally {
        save.disabled = false;
      }
    });

    view.append(
      pageHead("Profile", "Identity, about copy, portrait and CV. Only real information should be published."),
      form
    );
  }

  /* ---------------------------- skills ---------------------------- */

  async function renderSkills(view, seq) {
    const [data, meta] = await Promise.all([api("/api/admin/skills"), loadMeta()]);
    if (seq !== state.renderSeq) return;
    state.skills = data.items;
    const categories = meta.skillCategories || [];

    let filterCat = "all";
    let query = "";
    const tableHost = h("div");

    const buildRows = () => {
      const items = state.skills.filter((s) => {
        if (filterCat !== "all" && s.category !== filterCat) return false;
        if (query && !`${s.name} ${s.description} ${s.category}`.toLowerCase().includes(query.toLowerCase())) return false;
        return true;
      });
      tableHost.textContent = "";
      if (!items.length) {
        tableHost.append(emptyState("code", "No skills match", "Adjust the filters or add a new skill. Skills stay hidden until published.", button("Add skill", { variant: "gold", icon: "plus", onClick: () => openSkillEditor(null, categories, categories[0] && categories[0].key) })));
        return;
      }
      tableHost.append(
        table(
          [
            { label: "Skill", cell: (s) => h("div", {}, h("span", { class: "cell-strong", text: s.name }), h("span", { class: "cell-sub", text: s.description || "No description" })) },
            { label: "Category", cell: (s) => h("span", { class: "badge badge-muted", text: categoryLabel(categories, s.category) }) },
            { label: "Status", cell: (s) => h("span", { class: "badge-row" }, badge(s.enabled ? "Published" : "Hidden", s.enabled ? "ok" : "muted"), s.learning ? badge("Learning", "violet") : null) },
            { label: "Order", cell: (s) => h("span", { class: "num-cell", text: String(s.sortOrder) }) },
            {
              label: "",
              cell: (s) => h("div", { class: "cell-actions" },
                iconButton("edit", `Edit ${s.name}`, () => openSkillEditor(s, categories)),
                iconButton("trash", `Delete ${s.name}`, () => deleteSkill(s), { danger: true })
              ),
            },
          ],
          items
        )
      );
    };

    const catSelect = select([{ value: "all", label: "All categories" }, ...categories.map((c) => ({ value: c.key, label: c.label }))], "all");
    catSelect.addEventListener("change", () => {
      filterCat = catSelect.value;
      buildRows();
    });
    const search = input("", { placeholder: "Search skills…" });
    search.addEventListener("input", () => {
      query = search.value.trim();
      buildRows();
    });

    view.append(
      pageHead("Skills", "Publish only technologies you genuinely know. No percentage scores are ever stored or displayed.", [
        button("Add skill", { variant: "gold", icon: "plus", onClick: () => openSkillEditor(null, categories, categories[0] && categories[0].key) }),
      ]),
      h("div", { class: "toolbar" },
        h("div", { class: "search-box" }, icon("search"), search),
        catSelect,
        h("span", { class: "spacer" }),
        h("span", { class: "muted small", id: "skill-count" })
      ),
      tableHost
    );
    buildRows();
    const countEl = $("#skill-count");
    if (countEl) countEl.textContent = `${state.skills.filter((s) => s.enabled).length} published / ${state.skills.length} total`;
  }

  function categoryLabel(categories, key) {
    const match = (categories || []).find((c) => c.key === key);
    return match ? match.label : key;
  }

  function openSkillEditor(skill, categories, defaultCategory) {
    const isNew = !skill;
    openDrawer({
      kicker: isNew ? "New skill" : "Edit skill",
      title: isNew ? "Add a skill" : skill.name,
      build(form) {
        const category = select(categories.map((c) => ({ value: c.key, label: c.label })), skill ? skill.category : defaultCategory || (categories[0] && categories[0].key));
        const name = input(skill ? skill.name : "", { required: true, maxlength: 120, placeholder: "e.g. TypeScript" });
        const iconInput = input(skill ? skill.icon : "code", { maxlength: 30, list: "icon-list" });
        const datalist = h("datalist", { id: "icon-list" }, ICON_SUGGESTIONS.map((name) => h("option", { value: name })));
        const description = textarea(skill ? skill.description : "", { rows: 3, maxlength: 400, placeholder: "What this skill covers." });
        const experience = textarea(skill ? skill.experience : "", { rows: 3, maxlength: 400, placeholder: "Optional honest note shown in the detail panel." });
        const order = input(skill ? skill.sortOrder : 0, { type: "number", min: 0 });
        const enabled = switchRow("Published", "Visible on the public site and skill explorer.", skill ? skill.enabled : true);
        const learning = switchRow("Currently learning", "Marks this skill as actively being studied.", skill ? skill.learning : false);
        form.append(
          h("div", { class: "form-grid" },
            field("Category", category, { required: true }),
            field("Name", name, { required: true }),
            field("Icon key", iconInput, { hint: "Any icon name from the public sprite, e.g. code, layers, shield." }),
            datalist,
            field("Description", description, { span: true }),
            field("Experience note", experience, { span: true }),
            field("Sort order", order),
            h("div", { class: "span-2" }, enabled.wrap, learning.wrap)
          ),
          actionsRow({
            danger: isNew ? null : "Delete skill",
            onDanger: () => deleteSkillFromEditor(skill),
          })
        );
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const payload = {
            category: category.value,
            name: name.value,
            icon: iconInput.value,
            description: description.value,
            experience: experience.value,
            sortOrder: order.value,
            enabled: enabled.input.checked,
            learning: learning.input.checked,
          };
          await api(isNew ? "/api/admin/skills" : `/api/admin/skills/${skill.id}`, { method: isNew ? "POST" : "PUT", body: payload });
          toast(isNew ? "Skill created." : "Skill updated.", "success");
          closeDrawer();
          refreshCurrent();
        });
      },
    });
  }

  async function deleteSkill(skill) {
    const ok = await confirmDialog(`Delete “${skill.name}” permanently? This cannot be undone.`, { title: "Delete skill" });
    if (!ok) return;
    try {
      await api(`/api/admin/skills/${skill.id}`, { method: "DELETE" });
      toast("Skill deleted.", "success");
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function deleteSkillFromEditor(skill) {
    const ok = await confirmDialog(`Delete “${skill.name}” permanently?`, { title: "Delete skill" });
    if (!ok) return;
    try {
      await api(`/api/admin/skills/${skill.id}`, { method: "DELETE" });
      toast("Skill deleted.", "success");
      closeDrawer();
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* ---------------------------- services ---------------------------- */

  async function renderServices(view, seq) {
    const data = await api("/api/admin/services");
    if (seq !== state.renderSeq) return;
    state.services = data.items;
    let query = "";
    const host = h("div");
    const build = () => {
      const items = state.services.filter((s) => !query || `${s.title} ${s.text} ${s.stack.join(" ")}`.toLowerCase().includes(query.toLowerCase()));
      host.textContent = "";
      if (!items.length) {
        host.append(emptyState("layers", "No services yet", "Services appear on the public site with features, technologies and a “Request This Service” action.", button("Add service", { variant: "gold", icon: "plus", onClick: () => openServiceEditor(null) })));
        return;
      }
      host.append(table(
        [
          { label: "Service", cell: (s) => h("div", {}, h("span", { class: "cell-strong", text: s.title }), h("span", { class: "cell-sub", text: s.slug })) },
          { label: "Features", cell: (s) => h("span", { class: "num-cell", text: `${s.features.length} items` }) },
          { label: "Stack", cell: (s) => h("span", { class: "muted small", text: s.stack.slice(0, 3).join(", ") || "—" }) },
          { label: "Status", cell: (s) => badge(s.enabled ? "Published" : "Hidden", s.enabled ? "ok" : "muted") },
          { label: "Order", cell: (s) => h("span", { class: "num-cell", text: String(s.sortOrder) }) },
          {
            label: "",
            cell: (s) => h("div", { class: "cell-actions" },
              iconButton("edit", `Edit ${s.title}`, () => openServiceEditor(s)),
              iconButton("trash", `Delete ${s.title}`, () => deleteService(s), { danger: true })
            ),
          },
        ],
        items
      ));
    };
    const search = input("", { placeholder: "Search services…" });
    search.addEventListener("input", () => {
      query = search.value.trim();
      build();
    });
    view.append(
      pageHead("Services", "Twenty service offers with honest features and technologies. Request buttons prefill the project brief.", [
        button("Add service", { variant: "gold", icon: "plus", onClick: () => openServiceEditor(null) }),
      ]),
      h("div", { class: "toolbar" }, h("div", { class: "search-box" }, icon("search"), search), h("span", { class: "spacer" }), h("span", { class: "muted small", text: `${state.services.filter((s) => s.enabled).length} published / ${state.services.length} total` })),
      host
    );
    build();
  }

  function openServiceEditor(service) {
    const isNew = !service;
    openDrawer({
      kicker: isNew ? "New service" : "Edit service",
      title: isNew ? "Add a service" : service.title,
      build(form) {
        const title = input(service ? service.title : "", { required: true, maxlength: 160, placeholder: "e.g. E-Commerce Platforms" });
        const slug = input(service ? service.slug : "", { maxlength: 80, placeholder: "Auto-generated from title if empty" });
        const iconInput = input(service ? service.icon : "layers", { maxlength: 30, list: "service-icon-list" });
        const datalist = h("datalist", { id: "service-icon-list" }, ICON_SUGGESTIONS.map((name) => h("option", { value: name })));
        const text = textarea(service ? service.text : "", { rows: 4, maxlength: 1200 });
        const features = textarea((service ? service.features : []).join("\n"), { rows: 4, placeholder: "One feature per line" });
        const stack = textarea((service ? service.stack : []).join("\n"), { rows: 3, placeholder: "One technology per line" });
        const order = input(service ? service.sortOrder : 0, { type: "number", min: 0 });
        const enabled = switchRow("Published", "Show this service on the public site.", service ? service.enabled : true);
        form.append(
          h("div", { class: "form-grid" },
            field("Title", title, { required: true }),
            field("Slug", slug, { hint: "Lowercase URL key; uniqueness is enforced." }),
            field("Icon key", iconInput),
            datalist,
            field("Sort order", order),
            field("Description", text, { span: true }),
            field("Features", features, { span: true, hint: "Shown as the service bullet list." }),
            field("Technologies", stack, { span: true, hint: "Comma or newline separated." }),
            h("div", { class: "span-2" }, enabled.wrap)
          ),
          actionsRow({ danger: isNew ? null : "Delete service", onDanger: () => deleteServiceFromEditor(service) })
        );
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const payload = {
            title: title.value,
            slug: slug.value,
            icon: iconInput.value,
            text: text.value,
            features: features.value,
            stack: stack.value,
            sortOrder: order.value,
            enabled: enabled.input.checked,
          };
          await api(isNew ? "/api/admin/services" : `/api/admin/services/${service.id}`, { method: isNew ? "POST" : "PUT", body: payload });
          toast(isNew ? "Service created." : "Service updated.", "success");
          closeDrawer();
          refreshCurrent();
        });
      },
    });
  }

  async function deleteService(service) {
    const ok = await confirmDialog(`Delete “${service.title}” permanently?`, { title: "Delete service" });
    if (!ok) return;
    try {
      await api(`/api/admin/services/${service.id}`, { method: "DELETE" });
      toast("Service deleted.", "success");
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function deleteServiceFromEditor(service) {
    const ok = await confirmDialog(`Delete “${service.title}” permanently?`, { title: "Delete service" });
    if (!ok) return;
    try {
      await api(`/api/admin/services/${service.id}`, { method: "DELETE" });
      toast("Service deleted.", "success");
      closeDrawer();
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* ---------------------------- projects ---------------------------- */

  const PROJECT_REQUIRED_FIELDS = [
    ["title", "title"],
    ["description", "one-line summary"],
    ["detail", "overview"],
    ["role", "your role"],
    ["challenge", "problem"],
    ["approach", "approach"],
    ["outcome", "result"],
    ["stack", "tech stack"],
    ["image", "cover image"],
  ];

  function projectCompleteness(project) {
    const missing = [];
    for (const [key, label] of PROJECT_REQUIRED_FIELDS) {
      const value = project ? project[key] : "";
      const filled = Array.isArray(value) ? value.length > 0 : String(value || "").trim() !== "";
      if (!filled) missing.push(label);
    }
    const total = PROJECT_REQUIRED_FIELDS.length;
    return { total, done: total - missing.length, missing, percent: Math.round(((total - missing.length) / total) * 100) };
  }

  async function renderLaunch(view, seq) {
    const data = await api("/api/admin/launch-readiness");
    if (seq !== state.renderSeq) return;
    const r = data.readiness;
    const fill = h("span", { class: `readiness-bar-fill${r.percent === 100 ? " is-complete" : ""}` });
    fill.style.width = `${r.percent}%`;
    const list = h("div", { class: "readiness-list" });
    for (const item of r.items) {
      list.append(
        h("div", { class: `readiness-item${item.done ? " is-done" : ""}` },
          h("span", { class: "readiness-check" }, icon(item.done ? "check" : "alert")),
          h("div", { class: "readiness-copy" },
            h("strong", { text: item.label }),
            h("small", { text: item.detail })
          ),
          item.route ? h("a", { class: "btn btn-ghost", href: `#${item.route}`, text: "Open" }) : null
        )
      );
    }
    const stamp = r.generatedAt ? new Date(r.generatedAt).toLocaleString() : "";
    view.append(
      pageHead("Launch Readiness", "Checked live against this database and server configuration — no placeholder numbers.", [
        button("Refresh", { variant: "ghost", icon: "refresh", onClick: () => loadRoute("launch") }),
      ]),
      panel("Launch score", "Complete each item before going live.", h("div", { class: "launch-score" },
        h("div", { class: "launch-score-value" }, h("strong", { text: `${r.percent}%` }), h("span", { text: `${r.done} of ${r.total} checks` })),
        h("div", { class: "readiness-bar" }, fill),
        stamp ? h("small", { class: "hint", text: `Last checked ${stamp}` }) : null
      )),
      panel("Checklist", "Items marked pending are genuinely missing from the database or configuration.", list)
    );
  }

  async function renderProjects(view, seq) {
    const [data, meta] = await Promise.all([api("/api/admin/projects"), loadMeta()]);
    if (seq !== state.renderSeq) return;
    state.projects = data.items;
    const categories = meta.projectCategories || [];
    let query = "";
    const host = h("div");
    const build = () => {
      const items = state.projects.filter((p) => !query || `${p.title} ${p.category} ${p.stack.join(" ")}`.toLowerCase().includes(query.toLowerCase()));
      host.textContent = "";
      if (!items.length) {
        host.append(emptyState("folder", "No projects yet", "The public showcase stays honest while empty: a clear empty state is shown instead of fake projects.", button("Add project", { variant: "gold", icon: "plus", onClick: () => openProjectEditor(null, categories) })));
        return;
      }
      host.append(table(
        [
          {
            label: "Project",
            cell: (p) => h("div", { style: "display:flex;gap:10px;align-items:center;" },
              p.image ? h("img", { class: "thumb", src: p.image, alt: "", loading: "lazy" }) : h("span", { class: "thumb-fallback" }, icon("folder")),
              h("div", {}, h("span", { class: "cell-strong", text: p.title }), h("span", { class: "cell-sub", text: p.description || p.slug }))
            ),
          },
          { label: "Category", cell: (p) => h("span", { class: "badge badge-muted", text: projectCategoryLabel(categories, p.category) }) },
          { label: "Links", cell: (p) => h("span", { class: "badge-row" }, p.featured ? badge("Featured", "violet") : null, p.liveUrl ? badge("Live", "cyan") : null, p.githubUrl ? badge("Code", "muted") : null) },
          { label: "Case study", cell: (p) => { const c = projectCompleteness(p); return badge(`${c.done}/${c.total}`, c.missing.length === 0 ? "ok" : p.enabled ? "warn" : "muted"); } },
          { label: "Status", cell: (p) => badge(p.enabled ? "Published" : "Hidden", p.enabled ? "ok" : "muted") },
          {
            label: "",
            cell: (p) => h("div", { class: "cell-actions" },
              iconButton("edit", `Edit ${p.title}`, () => openProjectEditor(p, categories)),
              iconButton("trash", `Delete ${p.title}`, () => deleteProject(p), { danger: true })
            ),
          },
        ],
        items,
        { clickable: true, onRow: (p) => openProjectEditor(p, categories) }
      ));
    };
    const search = input("", { placeholder: "Search projects…" });
    search.addEventListener("input", () => {
      query = search.value.trim();
      build();
    });
    view.append(
      pageHead("Projects", "Only real work. Published projects appear in the public showcase with filters and case studies.", [
        button("Add project", { variant: "gold", icon: "plus", onClick: () => openProjectEditor(null, categories) }),
      ]),
      h("div", { class: "toolbar" }, h("div", { class: "search-box" }, icon("search"), search), h("span", { class: "spacer" }), h("span", { class: "muted small", text: `${state.projects.filter((p) => p.enabled).length} published / ${state.projects.length} total` })),
      host
    );
    build();
  }

  function projectCategoryLabel(categories, key) {
    const match = (categories || []).find((c) => c.key === key);
    return match ? match.label : key || "Other";
  }

  function openProjectEditor(project, categories) {
    const isNew = !project;
    openDrawer({
      kicker: isNew ? "New project" : "Edit project",
      title: isNew ? "Add a project" : project.title,
      build(form) {
        const title = input(project ? project.title : "", { required: true, maxlength: 160 });
        const slug = input(project ? project.slug : "", { maxlength: 80, placeholder: "Auto from title" });
        const category = select(categories.map((c) => ({ value: c.key, label: c.label })), project ? project.category : categories[0] && categories[0].key);
        const description = textarea(project ? project.description : "", { rows: 3, maxlength: 1200, placeholder: "Short card description." });
        const detail = textarea(project ? project.detail : "", { rows: 5, maxlength: 4000, placeholder: "Context and case study overview." });
        const role = textarea(project ? project.role : "", { rows: 2, maxlength: 400, placeholder: "What you personally owned." });
        const challenge = textarea(project ? project.challenge : "", { rows: 3, maxlength: 2000, placeholder: "The problem you solved." });
        const approach = textarea(project ? project.approach : "", { rows: 4, maxlength: 4000, placeholder: "How you solved it and key decisions." });
        const outcome = textarea(project ? project.outcome : "", { rows: 3, maxlength: 2000, placeholder: "Only verifiable results." });
        const lessons = textarea(project ? project.lessons : "", { rows: 3, maxlength: 2000, placeholder: "Optional lessons learned." });
        const stack = textarea((project ? project.stack : []).join("\n"), { rows: 3, placeholder: "One technology per line" });
        const features = textarea((project ? project.features : []).join("\n"), { rows: 3, placeholder: "One feature per line" });
        const liveUrl = input(project ? project.liveUrl : "", { type: "url", placeholder: "https://…" });
        const githubUrl = input(project ? project.githubUrl : "", { type: "url", placeholder: "https://github.com/…" });
        const image = uploadField({ label: "Cover image", value: project ? project.image : "", accept: "image/jpeg,image/png,image/webp" });
        const gallery = textarea((project ? project.gallery : []).join("\n"), { rows: 3, placeholder: "One image URL per line" });
        const order = input(project ? project.sortOrder : 0, { type: "number", min: 0 });
        const featured = switchRow("Featured", "Highlighted first in the public showcase.", project ? project.featured : false);
        const enabled = switchRow("Published", "Publishing requires every required case-study field.", project ? project.enabled : false);

        const meterFill = h("span", { class: "readiness-bar-fill" });
        const meterValue = h("strong");
        const meterMissing = h("small", { class: "hint" });
        const meter = h("div", { class: "readiness-meter" },
          h("div", { class: "readiness-meter-top" }, h("span", { text: "Case study completeness" }), meterValue),
          h("div", { class: "readiness-bar" }, meterFill),
          meterMissing
        );
        const currentValues = () => ({
          title: title.value,
          description: description.value,
          detail: detail.value,
          role: role.value,
          challenge: challenge.value,
          approach: approach.value,
          outcome: outcome.value,
          stack: stack.value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean),
          image: image.input.value,
        });
        const refreshMeter = () => {
          const c = projectCompleteness(currentValues());
          meterFill.style.width = `${c.percent}%`;
          meterFill.classList.toggle("is-complete", c.missing.length === 0);
          meterValue.textContent = `${c.done}/${c.total}`;
          meterMissing.textContent = c.missing.length ? `Still needed: ${c.missing.join(", ")}` : "All required fields complete.";
        };
        [title, description, detail, role, challenge, approach, outcome, stack, image.input].forEach((el) => {
          el.addEventListener("input", refreshMeter);
          el.addEventListener("change", refreshMeter);
        });
        refreshMeter();
        enabled.input.addEventListener("change", () => {
          const c = projectCompleteness(currentValues());
          if (enabled.input.checked && c.missing.length) {
            enabled.input.checked = false;
            toast(`Publish blocked — add: ${c.missing.join(", ")}.`, "error");
          }
        });

        form.append(
          h("div", { class: "form-grid" },
            h("div", { class: "span-2" }, meter),
            field("Title", title, { required: true }),
            field("Slug", slug, { hint: "Uniqueness enforced." }),
            field("Category", category),
            field("Sort order", order),
            field("Card description", description, { span: true, required: true }),
            field("Case study overview", detail, { span: true, required: true }),
            field("My role", role, { span: true, required: true }),
            field("Problem / challenge", challenge, { span: true, required: true }),
            field("Approach", approach, { span: true, required: true }),
            field("Outcome / result", outcome, { span: true, required: true }),
            field("Lessons learned", lessons, { span: true }),
            field("Technologies", stack, { span: true, required: true }),
            field("Key features", features, { span: true }),
            field("Live website", liveUrl),
            field("Source code", githubUrl),
            image.field,
            h("div", { class: "span-2" }, field("Gallery images", h("div", { class: "upload-field" }, gallery, h("div", { class: "upload-controls" }, galleryUpload(gallery))), { hint: "Uploads append a line; you can also paste URLs." })),
            h("div", { class: "span-2" }, featured.wrap, enabled.wrap)
          ),
          actionsRow({ danger: isNew ? null : "Delete project", onDanger: () => deleteProjectFromEditor(project) })
        );
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const values = currentValues();
          const completeness = projectCompleteness(values);
          if (enabled.input.checked && completeness.missing.length) {
            toast(`Publish blocked — add: ${completeness.missing.join(", ")}.`, "error");
            return;
          }
          const payload = {
            title: title.value,
            slug: slug.value,
            category: category.value,
            description: description.value,
            detail: detail.value,
            role: role.value,
            challenge: challenge.value,
            approach: approach.value,
            outcome: outcome.value,
            lessons: lessons.value,
            stack: stack.value,
            features: features.value,
            liveUrl: liveUrl.value,
            githubUrl: githubUrl.value,
            image: image.input.value,
            gallery: gallery.value,
            sortOrder: order.value,
            featured: featured.input.checked,
            enabled: enabled.input.checked,
          };
          await api(isNew ? "/api/admin/projects" : `/api/admin/projects/${project.id}`, { method: isNew ? "POST" : "PUT", body: payload });
          toast(isNew ? "Project created." : "Project updated.", "success");
          closeDrawer();
          refreshCurrent();
        });
      },
    });
  }

  async function deleteProject(project) {
    const ok = await confirmDialog(`Delete “${project.title}” permanently?`, { title: "Delete project" });
    if (!ok) return;
    try {
      await api(`/api/admin/projects/${project.id}`, { method: "DELETE" });
      toast("Project deleted.", "success");
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function deleteProjectFromEditor(project) {
    const ok = await confirmDialog(`Delete “${project.title}” permanently?`, { title: "Delete project" });
    if (!ok) return;
    try {
      await api(`/api/admin/projects/${project.id}`, { method: "DELETE" });
      toast("Project deleted.", "success");
      closeDrawer();
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* ---------------------------- certificates ---------------------------- */

  async function renderCertificates(view, seq) {
    const data = await api("/api/admin/certificates");
    if (seq !== state.renderSeq) return;
    state.certificates = data.items;
    const host = h("div");
    if (!state.certificates.length) {
      host.append(emptyState("award", "No certificates yet", "Only upload certificates you actually earned. Verified links open the issuer's verification page.", button("Add certificate", { variant: "gold", icon: "plus", onClick: () => openCertificateEditor(null) })));
    } else {
      host.append(table(
        [
          { label: "Certificate", cell: (c) => h("div", { class: "cell-strong", text: c.title }) },
          { label: "Issuer", cell: (c) => c.issuer || "—" },
          { label: "Issued", cell: (c) => c.issueDate || "—" },
          { label: "Credential", cell: (c) => h("span", { class: "muted small", text: c.credentialId || "—" }) },
          { label: "Status", cell: (c) => badge(c.enabled ? "Published" : "Hidden", c.enabled ? "ok" : "muted") },
          {
            label: "",
            cell: (c) => h("div", { class: "cell-actions" },
              iconButton("edit", `Edit ${c.title}`, () => openCertificateEditor(c)),
              iconButton("trash", `Delete ${c.title}`, () => deleteCertificate(c), { danger: true })
            ),
          },
        ],
        state.certificates,
        { clickable: true, onRow: (c) => openCertificateEditor(c) }
      ));
    }
    view.append(
      pageHead("Certificates", "Certificate gallery with modal preview and verification links. Keep every claim verifiable.", [
        button("Add certificate", { variant: "gold", icon: "plus", onClick: () => openCertificateEditor(null) }),
      ]),
      host
    );
  }

  function openCertificateEditor(cert) {
    const isNew = !cert;
    openDrawer({
      kicker: isNew ? "New certificate" : "Edit certificate",
      title: isNew ? "Add a certificate" : cert.title,
      build(form) {
        const title = input(cert ? cert.title : "", { required: true, maxlength: 180 });
        const issuer = input(cert ? cert.issuer : "", { maxlength: 160 });
        const issueDate = input(cert ? cert.issueDate : "", { maxlength: 40, placeholder: "e.g. 2026-05 or May 2026" });
        const credentialId = input(cert ? cert.credentialId : "", { maxlength: 120 });
        const verifyUrl = input(cert ? cert.verifyUrl : "", { type: "url", placeholder: "https://issuer.example/verify/…" });
        const image = uploadField({ label: "Certificate image", value: cert ? cert.image : "", accept: "image/jpeg,image/png,image/webp" });
        const file = uploadField({ label: "Certificate file", value: cert ? cert.file : "", accept: "application/pdf,image/jpeg,image/png,image/webp", hint: "Optional PDF or scanned copy." });
        const order = input(cert ? cert.sortOrder : 0, { type: "number", min: 0 });
        const enabled = switchRow("Published", "Show in the public certificate gallery.", cert ? cert.enabled : true);
        form.append(
          h("div", { class: "form-grid" },
            field("Title", title, { span: true, required: true }),
            field("Issuer", issuer),
            field("Issue date", issueDate),
            field("Credential ID", credentialId),
            field("Verification URL", verifyUrl),
            field("Sort order", order),
            image.field,
            h("div", { class: "span-2" }, enabled.wrap)
          ),
          actionsRow({ danger: isNew ? null : "Delete certificate", onDanger: () => deleteCertificateFromEditor(cert) })
        );
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const payload = {
            title: title.value,
            issuer: issuer.value,
            issueDate: issueDate.value,
            credentialId: credentialId.value,
            verifyUrl: verifyUrl.value,
            image: image.input.value,
            file: file.input.value,
            sortOrder: order.value,
            enabled: enabled.input.checked,
          };
          await api(isNew ? "/api/admin/certificates" : `/api/admin/certificates/${cert.id}`, { method: isNew ? "POST" : "PUT", body: payload });
          toast(isNew ? "Certificate created." : "Certificate updated.", "success");
          closeDrawer();
          refreshCurrent();
        });
      },
    });
  }

  async function deleteCertificate(cert) {
    const ok = await confirmDialog(`Delete “${cert.title}” permanently?`, { title: "Delete certificate" });
    if (!ok) return;
    try {
      await api(`/api/admin/certificates/${cert.id}`, { method: "DELETE" });
      toast("Certificate deleted.", "success");
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function deleteCertificateFromEditor(cert) {
    const ok = await confirmDialog(`Delete “${cert.title}” permanently?`, { title: "Delete certificate" });
    if (!ok) return;
    try {
      await api(`/api/admin/certificates/${cert.id}`, { method: "DELETE" });
      toast("Certificate deleted.", "success");
      closeDrawer();
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* ---------------------------- credentials ---------------------------- */

  async function renderCredentials(view, seq) {
    const [exp, edu] = await Promise.all([api("/api/admin/experience"), api("/api/admin/education")]);
    if (seq !== state.renderSeq) return;
    state.experience = exp.items;
    state.education = edu.items;

    const expHost = h("div");
    if (!state.experience.length) expHost.append(emptyState("graduation", "No experience entries", "Empty sections stay hidden on the public site — no placeholder employers are invented.", button("Add experience", { variant: "gold", icon: "plus", onClick: () => openExperienceEditor(null) })));
    else expHost.append(table(
      [
        { label: "Role", cell: (e) => h("div", {}, h("span", { class: "cell-strong", text: e.role }), h("span", { class: "cell-sub", text: e.company || "—" })) },
        { label: "Period", cell: (e) => e.period || "—" },
        { label: "Status", cell: (e) => badge(e.enabled ? "Published" : "Hidden", e.enabled ? "ok" : "muted") },
        { label: "", cell: (e) => h("div", { class: "cell-actions" }, iconButton("edit", `Edit ${e.role}`, () => openExperienceEditor(e)), iconButton("trash", `Delete ${e.role}`, () => deleteCredential("experience", e), { danger: true })) },
      ],
      state.experience,
      { clickable: true, onRow: (e) => openExperienceEditor(e) }
    ));

    const eduHost = h("div");
    if (!state.education.length) eduHost.append(emptyState("graduation", "No education entries", "Add real degrees or programmes only. Hidden entries are never published.", button("Add education", { variant: "gold", icon: "plus", onClick: () => openEducationEditor(null) })));
    else eduHost.append(table(
      [
        { label: "Programme", cell: (e) => h("div", {}, h("span", { class: "cell-strong", text: e.degree }), h("span", { class: "cell-sub", text: e.institution || "—" })) },
        { label: "Period", cell: (e) => e.period || "—" },
        { label: "Status", cell: (e) => badge(e.enabled ? "Published" : "Hidden", e.enabled ? "ok" : "muted") },
        { label: "", cell: (e) => h("div", { class: "cell-actions" }, iconButton("edit", `Edit ${e.degree}`, () => openEducationEditor(e)), iconButton("trash", `Delete ${e.degree}`, () => deleteCredential("education", e), { danger: true })) },
      ],
      state.education,
      { clickable: true, onRow: (e) => openEducationEditor(e) }
    ));

    view.append(
      pageHead("Experience & Education", "Publish only real roles and qualifications. Empty sections automatically hide on the public site."),
      panel("Experience", "Roles, freelance work and collaborations", h("div", { class: "panel-body" }, expHost), [button("Add experience", { small: true, variant: "ghost", icon: "plus", onClick: () => openExperienceEditor(null) })]),
      h("div", { style: "height:18px" }),
      panel("Education", "Degrees, programmes and certifications", h("div", { class: "panel-body" }, eduHost), [button("Add education", { small: true, variant: "ghost", icon: "plus", onClick: () => openEducationEditor(null) })])
    );
  }

  function openExperienceEditor(item) {
    const isNew = !item;
    openDrawer({
      kicker: isNew ? "New experience" : "Edit experience",
      title: isNew ? "Add experience" : item.role,
      build(form) {
        const role = input(item ? item.role : "", { required: true, maxlength: 160 });
        const company = input(item ? item.company : "", { maxlength: 160 });
        const location = input(item ? item.location : "", { maxlength: 120 });
        const period = input(item ? item.period : "", { maxlength: 80, placeholder: "e.g. 2024 — Present" });
        const summary = textarea(item ? item.summary : "", { rows: 5, maxlength: 2000 });
        const order = input(item ? item.sortOrder : 0, { type: "number", min: 0 });
        const enabled = switchRow("Published", "Show this entry on the public site.", item ? item.enabled : true);
        form.append(
          h("div", { class: "form-grid" },
            field("Role", role, { required: true }),
            field("Company / client", company),
            field("Location", location),
            field("Period", period),
            field("Summary", summary, { span: true }),
            field("Sort order", order),
            h("div", { class: "span-2" }, enabled.wrap)
          ),
          actionsRow({ danger: isNew ? null : "Delete entry", onDanger: () => deleteCredentialFromEditor("experience", item) })
        );
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const payload = { role: role.value, company: company.value, location: location.value, period: period.value, summary: summary.value, sortOrder: order.value, enabled: enabled.input.checked };
          await api(isNew ? "/api/admin/experience" : `/api/admin/experience/${item.id}`, { method: isNew ? "POST" : "PUT", body: payload });
          toast(isNew ? "Experience added." : "Experience updated.", "success");
          closeDrawer();
          refreshCurrent();
        });
      },
    });
  }

  function openEducationEditor(item) {
    const isNew = !item;
    openDrawer({
      kicker: isNew ? "New education" : "Edit education",
      title: isNew ? "Add education" : item.degree,
      build(form) {
        const degree = input(item ? item.degree : "", { required: true, maxlength: 180 });
        const institution = input(item ? item.institution : "", { maxlength: 180 });
        const period = input(item ? item.period : "", { maxlength: 80 });
        const summary = textarea(item ? item.summary : "", { rows: 4, maxlength: 2000 });
        const order = input(item ? item.sortOrder : 0, { type: "number", min: 0 });
        const enabled = switchRow("Published", "Show this entry on the public site.", item ? item.enabled : true);
        form.append(
          h("div", { class: "form-grid" },
            field("Degree / programme", degree, { required: true }),
            field("Institution", institution),
            field("Period", period),
            field("Sort order", order),
            field("Summary", summary, { span: true }),
            h("div", { class: "span-2" }, enabled.wrap)
          ),
          actionsRow({ danger: isNew ? null : "Delete entry", onDanger: () => deleteCredentialFromEditor("education", item) })
        );
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const payload = { degree: degree.value, institution: institution.value, period: period.value, summary: summary.value, sortOrder: order.value, enabled: enabled.input.checked };
          await api(isNew ? "/api/admin/education" : `/api/admin/education/${item.id}`, { method: isNew ? "POST" : "PUT", body: payload });
          toast(isNew ? "Education added." : "Education updated.", "success");
          closeDrawer();
          refreshCurrent();
        });
      },
    });
  }

  async function deleteCredential(kind, item) {
    const label = kind === "experience" ? item.role : item.degree;
    const ok = await confirmDialog(`Delete “${label}” permanently?`, { title: "Delete entry" });
    if (!ok) return;
    try {
      await api(`/api/admin/${kind}/${item.id}`, { method: "DELETE" });
      toast("Entry deleted.", "success");
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function deleteCredentialFromEditor(kind, item) {
    const label = kind === "experience" ? item.role : item.degree;
    const ok = await confirmDialog(`Delete “${label}” permanently?`, { title: "Delete entry" });
    if (!ok) return;
    try {
      await api(`/api/admin/${kind}/${item.id}`, { method: "DELETE" });
      toast("Entry deleted.", "success");
      closeDrawer();
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* ---------------------------- inquiries ---------------------------- */

  async function renderInquiries(view, seq) {
    const [overview, data] = await Promise.all([
      api("/api/admin/overview"),
      api(`/api/admin/inquiries?status=${encodeURIComponent(state.inquiryFilter.status)}&q=${encodeURIComponent(state.inquiryFilter.q)}&page=${state.inquiryFilter.page}`),
    ]);
    if (seq !== state.renderSeq) return;
    state.overview = overview;
    const counts = overview.counts.inquiries;
    const badgeEl = $("#nav-new-count");
    badgeEl.hidden = (counts.new || 0) < 1;
    badgeEl.textContent = String(counts.new || 0);

    const tabs = h("div", { class: "tabs" });
    const statuses = [["new", "New"], ["reviewing", "Reviewing"], ["contacted", "Contacted"], ["accepted", "Accepted"], ["closed", "Closed"], ["", "All"]];
    for (const [value, label] of statuses) {
      const tab = h("button", { type: "button", class: `tab${state.inquiryFilter.status === value ? " is-active" : ""}` }, h("span", { text: label }), value ? h("span", { class: "tab-count", text: String(counts[value] || 0) }) : null);
      tab.addEventListener("click", () => {
        state.inquiryFilter.status = value;
        state.inquiryFilter.page = 1;
        loadRoute("inquiries");
      });
      tabs.append(tab);
    }

    const search = input(state.inquiryFilter.q, { placeholder: "Search name, email, reference…" });
    let timer = null;
    search.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.inquiryFilter.q = search.value.trim();
        state.inquiryFilter.page = 1;
        loadRoute("inquiries");
      }, 350);
    });

    const host = h("div");
    if (!data.items.length) {
      host.append(emptyState("inbox", "No inquiries here", state.inquiryFilter.q ? "No brief matches this search." : "New project briefs from the public form will appear in this queue.", null));
    } else {
      host.append(table(
        [
          { label: "Client", cell: (i) => h("div", {}, h("span", { class: "cell-strong", text: i.fullName }), h("span", { class: "cell-sub", text: i.email })) },
          { label: "Reference", cell: (i) => h("span", { class: "mono muted small", text: i.reference }) },
          { label: "Project", cell: (i) => h("div", {}, h("span", { text: i.category || i.projectType || "General" }), h("span", { class: "cell-sub", text: i.budget || "Budget not set" })) },
          { label: "Received", cell: (i) => h("span", { class: "small muted", text: fmtDate(i.createdAt) }) },
          { label: "Status", cell: (i) => statusBadge(i.status) },
          { label: "", cell: () => h("span", { class: "num-cell", text: "Open →" }) },
        ],
        data.items,
        { clickable: true, onRow: (i) => openInquiry(i.id) }
      ));
    }

    const totalPages = Math.max(1, Math.ceil(data.total / (data.limit || 20)));
    const pager = h("div", { class: "toolbar", style: "justify-content:flex-end;margin-top:14px;" });
    if (totalPages > 1) {
      const prev = button("Previous", { variant: "ghost", small: true, disabled: state.inquiryFilter.page <= 1, onClick: () => {
        state.inquiryFilter.page = Math.max(1, state.inquiryFilter.page - 1);
        loadRoute("inquiries");
      } });
      const next = button("Next", { variant: "ghost", small: true, disabled: state.inquiryFilter.page >= totalPages, onClick: () => {
        state.inquiryFilter.page = Math.min(totalPages, state.inquiryFilter.page + 1);
        loadRoute("inquiries");
      } });
      pager.append(prev, h("span", { class: "muted small", text: `Page ${state.inquiryFilter.page} of ${totalPages}` }), next);
    }

    view.append(
      pageHead("Inquiries", "Every brief is stored in SQLite. Statuses track the real conversation — nothing is auto-accepted.", [
        button("Refresh", { variant: "ghost", icon: "refresh", onClick: () => loadRoute("inquiries") }),
      ]),
      tabs,
      h("div", { class: "toolbar" }, h("div", { class: "search-box" }, icon("search"), search), h("span", { class: "spacer" }), h("span", { class: "muted small", text: `${data.total} result${data.total === 1 ? "" : "s"}` })),
      host,
      pager
    );
  }

  async function openInquiry(id) {
    try {
      const data = await api(`/api/admin/inquiries/${id}`);
      const item = data.item;
      openDrawer({
        kicker: `Inquiry · ${item.reference}`,
        title: item.fullName || "Project inquiry",
        build(form) {
          const status = select([
            { value: "new", label: "New" },
            { value: "reviewing", label: "Reviewing" },
            { value: "contacted", label: "Contacted" },
            { value: "accepted", label: "Accepted" },
            { value: "closed", label: "Closed" },
          ], item.status);
          const notes = textarea(item.notes, { rows: 5, maxlength: 4000, placeholder: "Private notes for follow-up. Never shown publicly." });
          const meta = h("div", { class: "drawer-section" },
            h("h4", { text: "Client" }),
            h("div", { class: "detail-grid" },
              detailItem("Name", item.fullName),
              detailItem("Email", item.email),
              detailItem("Company", item.company),
              detailItem("Country", item.country),
              detailItem("Received", fmtDateTime(item.createdAt)),
              detailItem("Consent", item.consent ? "Confirmed" : "Not confirmed")
            )
          );
          const project = h("div", { class: "drawer-section" },
            h("h4", { text: "Project" }),
            h("div", { class: "detail-grid" },
              detailItem("Type", item.projectType),
              detailItem("Category", item.category),
              detailItem("Budget", item.budget),
              detailItem("Timeline", item.timeline),
              detailItem("Reference URL", item.referenceUrl),
              detailItem("Source", item.source)
            ),
            h("div", { style: "height:12px" }),
            h("span", { class: "k", style: "display:block;font-size:9.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--muted-2);margin-bottom:6px;", text: "Description" }),
            h("div", { class: "detail-text", text: item.description || "—" }),
            item.features.length ? h("div", { style: "margin-top:12px;" }, item.features.map((f) => h("span", { class: "pill-feature", text: f }))) : null
          );
          const technical = h("div", { class: "drawer-section" },
            h("h4", { text: "Technical requirements" }),
            h("div", { class: "detail-grid" },
              detailItem("Frontend", item.frontend),
              detailItem("Backend", item.backend),
              detailItem("Authentication", item.auth),
              detailItem("Database", item.database),
              detailItem("Admin panel", item.adminPanel),
              detailItem("Payments", item.payment),
              detailItem("Design preferences", item.design, { wide: true }),
              detailItem("Extra details", item.extra, { wide: true })
            )
          );
          const workflow = h("div", { class: "drawer-section" },
            h("h4", { text: "Workflow" }),
            h("div", { class: "form-grid" },
              field("Status", status),
              field("Private notes", notes, { span: true, hint: "Visible only inside the admin console." })
            )
          );
          const emailBtn = button("Email client", { variant: "ghost", icon: "mail", onClick: () => { window.location.href = `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(`Your project brief ${item.reference}`)}`; } });
          form.append(meta, project, technical, workflow, actionsRow({ submitLabel: "Save changes", danger: "Delete inquiry", onDanger: () => deleteInquiry(item) }));
          form.querySelector(".danger-zone")?.prepend(emailBtn);
          form.addEventListener("submit", async (event) => {
            event.preventDefault();
            await api(`/api/admin/inquiries/${item.id}`, { method: "PATCH", body: { status: status.value, notes: notes.value } });
            toast("Inquiry updated.", "success");
            closeDrawer();
            refreshCurrent();
          });
        },
      });
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function deleteInquiry(item) {
    const ok = await confirmDialog(`Delete inquiry ${item.reference} permanently? The client will not be notified.`, { title: "Delete inquiry" });
    if (!ok) return;
    try {
      await api(`/api/admin/inquiries/${item.id}`, { method: "DELETE" });
      toast("Inquiry deleted.", "success");
      closeDrawer();
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* ---------------------------- messages ---------------------------- */

  async function renderMessages(view, seq) {
    const [overview, data] = await Promise.all([
      api("/api/admin/overview"),
      api(`/api/admin/messages?status=${encodeURIComponent(state.messageFilter.status)}&q=${encodeURIComponent(state.messageFilter.q)}`),
    ]);
    if (seq !== state.renderSeq) return;
    state.overview = overview;
    const counts = overview.counts.messages;
    const tabs = h("div", { class: "tabs" });
    const statuses = [["new", "New"], ["read", "Read"], ["replied", "Replied"], ["archived", "Archived"], ["", "All"]];
    for (const [value, label] of statuses) {
      const tab = h("button", { type: "button", class: `tab${state.messageFilter.status === value ? " is-active" : ""}` }, h("span", { text: label }), value ? h("span", { class: "tab-count", text: String(counts[value] || 0) }) : null);
      tab.addEventListener("click", () => {
        state.messageFilter.status = value;
        loadRoute("messages");
      });
      tabs.append(tab);
    }
    const search = input(state.messageFilter.q, { placeholder: "Search sender, subject, reference…" });
    let timer = null;
    search.addEventListener("input", () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.messageFilter.q = search.value.trim();
        loadRoute("messages");
      }, 350);
    });
    const host = h("div");
    if (!data.items.length) {
      host.append(emptyState("mail", "No messages here", "Messages from the public contact form are stored in SQLite and listed here.", null));
    } else {
      host.append(table(
        [
          { label: "From", cell: (m) => h("div", {}, h("span", { class: "cell-strong", text: m.name }), h("span", { class: "cell-sub", text: m.email })) },
          { label: "Subject", cell: (m) => h("div", {}, h("span", { text: m.subject }), h("span", { class: "cell-sub", text: m.message.slice(0, 80) + (m.message.length > 80 ? "…" : "") })) },
          { label: "Received", cell: (m) => h("span", { class: "small muted", text: fmtDate(m.createdAt) }) },
          { label: "Status", cell: (m) => statusBadge(m.status) },
          { label: "", cell: () => h("span", { class: "num-cell", text: "Open →" }) },
        ],
        data.items,
        { clickable: true, onRow: (m) => openMessage(m.id) }
      ));
    }
    view.append(
      pageHead("Messages", "Contact-form messages with private notes and reply status.", [
        button("Refresh", { variant: "ghost", icon: "refresh", onClick: () => loadRoute("messages") }),
      ]),
      tabs,
      h("div", { class: "toolbar" }, h("div", { class: "search-box" }, icon("search"), search), h("span", { class: "spacer" }), h("span", { class: "muted small", text: `${data.items.length} shown` })),
      host
    );
  }

  async function openMessage(id) {
    try {
      const data = await api(`/api/admin/messages/${id}`);
      const item = data.item;
      if (!item) throw new ApiError("Message not found.", 404);
      openDrawer({
        kicker: `Message · ${item.reference}`,
        title: item.subject || "Contact message",
        build(form) {
          const status = select([
            { value: "new", label: "New" },
            { value: "read", label: "Read" },
            { value: "replied", label: "Replied" },
            { value: "archived", label: "Archived" },
          ], item.status);
          const notes = textarea(item.notes, { rows: 4, maxlength: 4000, placeholder: "Private notes" });
          form.append(
            h("div", { class: "drawer-section" },
              h("h4", { text: "Sender" }),
              h("div", { class: "detail-grid" },
                detailItem("Name", item.name),
                detailItem("Email", item.email),
                detailItem("Category", item.category),
                detailItem("Budget", item.budget),
                detailItem("Received", fmtDateTime(item.createdAt))
              )
            ),
            h("div", { class: "drawer-section" },
              h("h4", { text: "Message" }),
              h("div", { class: "detail-text", text: item.message })
            ),
            h("div", { class: "drawer-section" },
              h("h4", { text: "Workflow" }),
              h("div", { class: "form-grid" },
                field("Status", status),
                field("Notes", notes, { span: true })
              )
            ),
            actionsRow({ submitLabel: "Save changes", danger: "Delete message", onDanger: () => deleteMessage(item) })
          );
          const mail = button("Reply by email", { variant: "ghost", icon: "mail", onClick: () => { window.location.href = `mailto:${encodeURIComponent(item.email)}?subject=${encodeURIComponent(`Re: ${item.subject}`)}`; } });
          form.querySelector(".danger-zone")?.prepend(mail);
          form.addEventListener("submit", async (event) => {
            event.preventDefault();
            await api(`/api/admin/messages/${item.id}`, { method: "PATCH", body: { status: status.value, notes: notes.value } });
            toast("Message updated.", "success");
            closeDrawer();
            refreshCurrent();
          });
        },
      });
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function deleteMessage(item) {
    const ok = await confirmDialog(`Delete message ${item.reference} permanently?`, { title: "Delete message" });
    if (!ok) return;
    try {
      await api(`/api/admin/messages/${item.id}`, { method: "DELETE" });
      toast("Message deleted.", "success");
      closeDrawer();
      refreshCurrent();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  /* ---------------------------- settings ---------------------------- */

  async function renderAppearance(view, seq) {
    const data = await api("/api/admin/settings");
    if (seq !== state.renderSeq) return;
    const s = data.settings;

    const siteTitle = input(s.siteTitle, { maxlength: 120 });
    const heroHeadline = input(s.heroHeadline, { maxlength: 200 });
    const heroText = textarea(s.heroText, { rows: 3, maxlength: 800 });
    const aboutText = textarea(s.aboutText, { rows: 4, maxlength: 2000, placeholder: "Replaces the About description when filled." });
    const footerText = input(s.footerText, { maxlength: 300 });
    const footerTagline = textarea(s.footerTagline, { rows: 2, maxlength: 400 });
    const footerNote = input(s.footerNote, { maxlength: 200 });
    const contactIntro = textarea(s.contactIntro, { rows: 2, maxlength: 600 });
    const contactEmail = input(s.contactEmail, { type: "email", maxlength: 254 });
    const contactPhone = input(s.contactPhone, { maxlength: 40 });
    const responseTime = input(s.responseTime, { maxlength: 120, placeholder: "Usually replies within 24 hours" });
    const availability = textarea(s.availability, { rows: 3, maxlength: 600 });
    const github = input(s.github, { type: "url", placeholder: "https://github.com/…" });
    const linkedin = input(s.linkedin, { type: "url", placeholder: "https://linkedin.com/in/…" });
    const facebook = input(s.facebook, { type: "url", placeholder: "https://facebook.com/…" });
    const twitter = input(s.twitter, { type: "url", placeholder: "https://x.com/…" });
    const whatsapp = input(s.whatsapp, { maxlength: 20, placeholder: "923001234567" });
    const visibility = select([{ value: "public", label: "Public profile" }, { value: "hidden", label: "Hide personal details" }], s.profileVisibility);
    const maintenance = switchRow("Maintenance mode", "Show a maintenance notice and return HTTP 503 to public pages. The admin panel stays available.", s.maintenance);
    const maintenanceMessage = textarea(s.maintenanceMessage, { rows: 3, maxlength: 600 });
    const sectionSwitches = [
      ["showSkills", "Skills section"],
      ["showServices", "Services section"],
      ["showProjects", "Projects section"],
      ["showProcess", "Process section"],
      ["showStrengths", "Strengths section"],
      ["showCertificates", "Certificates section"],
      ["showBrief", "Start a Project (brief) section"],
    ].map(([key, label]) => {
      const sw = switchRow(label, "Hidden sections and their menu links disappear from the public site.", s[key] !== false);
      return { key, wrap: sw.wrap, input: sw.input };
    });

    const form = h("form", {});
    form.append(
      panel("Identity & hero", "Name, headline and footer copy served through the content API.", h("div", { class: "panel-body" },
        h("div", { class: "form-grid" },
          field("Site title", siteTitle, { span: true }),
          field("Hero headline", heroHeadline, { span: true }),
          field("Hero paragraph", heroText, { span: true }),
          field("About paragraph", aboutText, { span: true, hint: "Shown in the About section. Leave empty to keep the profile description." }),
          field("Footer text", footerText, { span: true })
        )
      )),
      panel("Footer & contact copy", "Tagline under the footer brand, note in the footer bar and the contact intro paragraph.", h("div", { class: "panel-body" },
        h("div", { class: "form-grid" },
          field("Footer tagline", footerTagline, { span: true }),
          field("Footer note", footerNote, { span: true }),
          field("Contact intro", contactIntro, { span: true })
        )
      )),
      panel("Contact & availability", "Shown on the public contact section and hero.", h("div", { class: "panel-body" },
        h("div", { class: "form-grid" },
          field("Contact email", contactEmail),
          field("Phone", contactPhone),
          field("Response time", responseTime, { hint: "Shown as a row in the contact list when filled." }),
          field("Availability", availability, { span: true })
        )
      )),
      panel("Social links", "Empty fields are hidden on the public site.", h("div", { class: "panel-body" },
        h("div", { class: "form-grid" },
          field("GitHub", github),
          field("LinkedIn", linkedin),
          field("Facebook", facebook),
          field("X / Twitter", twitter),
          field("WhatsApp number", whatsapp, { hint: "Digits only, with country code." })
        )
      )),
      panel("Visibility & maintenance", "Control what visitors see.", h("div", { class: "panel-body" },
        field("Profile visibility", visibility, { hint: "Hidden removes about details and contact information from /api/content." }),
        h("p", { class: "help-text", text: "Public sections" }),
        sectionSwitches.map((item) => item.wrap),
        maintenance.wrap,
        field("Maintenance message", maintenanceMessage)
      )),
      h("div", { class: "drawer-actions", style: "border-top:0;" }, button("Save settings", { variant: "gold", type: "submit", icon: "check" }))
    );

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const save = form.querySelector('button[type="submit"]');
      save.disabled = true;
      try {
        await api("/api/admin/settings", {
          method: "PUT",
          body: {
            siteTitle: siteTitle.value,
            heroHeadline: heroHeadline.value,
            heroText: heroText.value,
            footerText: footerText.value,
            aboutText: aboutText.value,
            footerTagline: footerTagline.value,
            footerNote: footerNote.value,
            contactIntro: contactIntro.value,
            showSkills: sectionSwitches.find((x) => x.key === "showSkills").input.checked,
            showServices: sectionSwitches.find((x) => x.key === "showServices").input.checked,
            showProjects: sectionSwitches.find((x) => x.key === "showProjects").input.checked,
            showProcess: sectionSwitches.find((x) => x.key === "showProcess").input.checked,
            showStrengths: sectionSwitches.find((x) => x.key === "showStrengths").input.checked,
            showCertificates: sectionSwitches.find((x) => x.key === "showCertificates").input.checked,
            showBrief: sectionSwitches.find((x) => x.key === "showBrief").input.checked,
            contactEmail: contactEmail.value,
            contactPhone: contactPhone.value,
            responseTime: responseTime.value,
            availability: availability.value,
            github: github.value,
            linkedin: linkedin.value,
            facebook: facebook.value,
            twitter: twitter.value,
            whatsapp: whatsapp.value,
            profileVisibility: visibility.value,
            maintenance: maintenance.input.checked,
            maintenanceMessage: maintenanceMessage.value,
          },
        });
        toast("Settings saved.", "success");
        refreshCurrent();
      } catch (error) {
        toast(error.message, "error");
      } finally {
        save.disabled = false;
      }
    });

    view.append(
      pageHead("Website Appearance", "Public identity, contact details, social links and maintenance mode."),
      form,
      panel("Design system", "The visual identity lives in CSS design tokens, not in the database.",
        h("div", { class: "panel-body" },
          h("p", { class: "help-text", text: "Palette: obsidian, bone, copper and verdigris. Edit the default visitor theme in Theme Settings, or update the tokens in assets/css/styles.css for a deeper identity change." }),
          button("Open theme settings", { variant: "ghost", icon: "settings", onClick: () => navigate("theme") })
        )
      )
    );
  }

  /* ---------------------------- theme settings ---------------------------- */

  async function renderTheme(view, seq) {
    const data = await api("/api/admin/settings");
    if (seq !== state.renderSeq) return;
    const s = data.settings;
    const theme = select(
      [
        { value: "dark", label: "Obsidian dark — designed default" },
        { value: "light", label: "Bone light — daylight variant" },
      ],
      s.themeDefault || "dark"
    );

    const swatch = (name, hex) =>
      h("div", { class: "swatch" },
        h("span", { class: "swatch-chip", style: `background:${hex};` }),
        h("div", {}, h("strong", { text: name }), h("code", { text: hex }))
      );

    const form = h("form", {},
      panel("Default visitor theme", "Applied when a visitor has no saved preference. A visitor's own toggle always wins.", h("div", { class: "panel-body" },
        field("Default theme", theme, { hint: "Stored in the site settings table and served through /api/content." }),
        h("div", { class: "theme-preview" },
          h("div", { class: "theme-card theme-card-dark" },
            h("span", { class: "theme-card-kicker", text: "Dark" }),
            h("strong", { text: "Obsidian" }),
            h("span", { class: "theme-card-sub", text: "Copper light on deep obsidian. The primary identity." })
          ),
          h("div", { class: "theme-card theme-card-light" },
            h("span", { class: "theme-card-kicker", text: "Light" }),
            h("strong", { text: "Bone" }),
            h("span", { class: "theme-card-sub", text: "Ink on warm bone paper. Same system, daylight legibility." })
          )
        )
      )),
      h("div", { class: "drawer-actions", style: "border-top:0;" }, button("Save default theme", { variant: "gold", type: "submit", icon: "check" }))
    );

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await api("/api/admin/settings", { method: "PUT", body: { themeDefault: theme.value } });
        toast("Default theme saved.", "success");
      } catch (error) {
        toast(error.message, "error");
      }
    });

    view.append(
      pageHead("Theme Settings", "Choose the default identity for new visitors. The palette itself is defined in CSS tokens."),
      form,
      panel("Design tokens", "Factual reference for the Atlas identity used by the public site.", h("div", { class: "panel-body" },
        h("div", { class: "swatch-grid" },
          swatch("Obsidian", "#0C0D0B"),
          swatch("Deep", "#080907"),
          swatch("Bone", "#F2EDE1"),
          swatch("Copper", "#D6935C"),
          swatch("Verdigris", "#7EC4B0")
        ),
        h("p", { class: "help-text", text: "Change a token in assets/css/styles.css to update the whole public interface consistently." })
      ))
    );
  }

  /* ---------------------------- SEO settings ---------------------------- */

  async function renderSeo(view, seq) {
    const data = await api("/api/admin/settings");
    if (seq !== state.renderSeq) return;
    const s = data.settings;
    const seoTitle = input(s.seoTitle, { maxlength: 160 });
    const seoDescription = textarea(s.seoDescription, { rows: 3, maxlength: 320 });
    const seoKeywords = input(s.seoKeywords, { maxlength: 300, placeholder: "comma, separated, keywords" });
    const ogImage = uploadField({ label: "Social share image", value: s.ogImage, accept: "image/jpeg,image/png,image/webp", hint: "Used for Open Graph / Twitter cards. Recommended 1200×630." });

    const form = h("form", {},
      panel("Search engines", "Served at runtime through /api/content and applied to the document head.", h("div", { class: "panel-body" },
        h("div", { class: "form-grid" },
          field("SEO title", seoTitle, { span: true }),
          field("Meta description", seoDescription, { span: true }),
          field("Keywords", seoKeywords, { span: true }),
          ogImage.field
        )
      )),
      panel("Verification checklist", "Honest SEO practice — no fabricated rankings or traffic claims.", h("div", { class: "panel-body" },
        h("ul", { class: "clean-list" },
          h("li", { text: "Keep the title under 60 characters where possible and the description under 160." }),
          h("li", { text: "Only describe work that genuinely exists; no invented metrics or clients." }),
          h("li", { text: "Submit the sitemap and domain to search consoles after a real deployment." })
        )
      )),
      h("div", { class: "drawer-actions", style: "border-top:0;" }, button("Save SEO settings", { variant: "gold", type: "submit", icon: "check" }))
    );

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      try {
        await api("/api/admin/settings", {
          method: "PUT",
          body: {
            seoTitle: seoTitle.value,
            seoDescription: seoDescription.value,
            seoKeywords: seoKeywords.value,
            ogImage: ogImage.input.value,
          },
        });
        toast("SEO settings saved.", "success");
      } catch (error) {
        toast(error.message, "error");
      }
    });

    view.append(pageHead("SEO Settings", "Title, description, keywords and the social share image."), form);
  }

  /* ---------------------------- media library ---------------------------- */

  async function renderMedia(view, seq) {
    const data = await api("/api/admin/media");
    if (seq !== state.renderSeq) return;
    const upload = uploadButton(
      "image/jpeg,image/png,image/webp,application/pdf",
      async () => { loadRoute("media"); },
      "Upload file"
    );

    const host = h("div");
    if (!data.files.length) {
      host.append(emptyState("folder", "No files yet", "Uploads made from editors and fields appear here. JPEG, PNG, WebP and PDF up to 6 MB.", null));
    } else {
      host.append(table(
        [
          { label: "Preview", cell: (f) => f.kind === "image"
            ? h("img", { class: "media-thumb", src: f.url, alt: "" })
            : h("span", { class: "file-chip" }, icon("folder"), h("span", { text: "PDF" })) },
          { label: "File", cell: (f) => h("div", { class: "media-name" },
            h("span", { class: "cell-strong", text: f.name }),
            h("span", { class: "mono small muted", text: f.url })) },
          { label: "Type", cell: (f) => h("span", { class: "small muted", text: f.mime }) },
          { label: "Size", cell: (f) => h("span", { class: "small muted", text: fmtBytes(f.size) }) },
          { label: "Uploaded", cell: (f) => h("span", { class: "small muted", text: fmtDateTime(f.modifiedAt) }) },
          { label: "", cell: (f) => h("div", { class: "row-actions" },
            button("Copy URL", { variant: "ghost", small: true, icon: "copy", onClick: async () => {
              try {
                await navigator.clipboard.writeText(location.origin + f.url);
                toast("URL copied.", "success");
              } catch {
                toast("Copy blocked. Open the file and copy its address.", "error");
              }
            } }),
            button("Open", { variant: "ghost", small: true, icon: "external", onClick: () => window.open(f.url, "_blank", "noopener") })
          ) },
        ],
        data.files
      ));
    }

    view.append(
      pageHead("Media Library", `${data.totals.count} file${data.totals.count === 1 ? "" : "s"} · ${fmtBytes(data.totals.size)} stored on the server.`, [upload]),
      panel(null, null, host)
    );
  }

  /* ---------------------------- sessions ---------------------------- */

  async function renderSessions(view, seq) {
    const data = await api("/api/admin/sessions");
    if (seq !== state.renderSeq) return;
    const host = h("div");
    if (!data.sessions.length) {
      host.append(emptyState("shield", "No active sessions", "Sessions appear here after a successful sign-in.", null));
    } else {
      host.append(table(
        [
          { label: "Device", cell: (s) => h("div", { class: "session-cell" },
            h("span", { class: "cell-strong", text: shortAgent(s.userAgent) }),
            s.current ? badge("This session", "ok") : "") },
          { label: "IP", cell: (s) => h("span", { class: "mono small", text: s.ip || "—" }) },
          { label: "Signed in", cell: (s) => h("span", { class: "small muted", text: fmtDateTime(s.createdAt) }) },
          { label: "Last seen", cell: (s) => h("span", { class: "small muted", text: fmtDateTime(s.lastSeen) }) },
          { label: "Expires", cell: (s) => h("span", { class: "small muted", text: fmtDateTime(s.expiresAt) }) },
        ],
        data.sessions
      ));
    }

    view.append(
      pageHead("Sessions", "Server-side sessions for this administrator account."),
      panel("Active sessions", "Revoking signs out every device, including this one.", host),
      panel("Revocation", "This action is immediate and audited.", h("div", { class: "panel-body" },
        button("Sign out all sessions", { variant: "danger", icon: "logout", onClick: async () => {
          const ok = await confirmDialog("Sign out every admin session, including this one?", { title: "Revoke sessions", okLabel: "Sign out all" });
          if (!ok) return;
          try {
            await api("/api/admin/sessions/revoke-all", { method: "POST" });
            signedOut("");
            toast("All sessions signed out.", "success");
          } catch (error) {
            toast(error.message, "error");
          }
        } })
      ))
    );
  }

  function shortAgent(ua) {
    const text = String(ua || "");
    if (!text) return "Unknown device";
    const browser = /Edg\//.test(text) ? "Edge" : /Chrome\//.test(text) ? "Chrome" : /Firefox\//.test(text) ? "Firefox" : /Safari\//.test(text) ? "Safari" : "Browser";
    const os = /Windows/.test(text) ? "Windows" : /Mac OS/.test(text) ? "macOS" : /Android/.test(text) ? "Android" : /iPhone|iPad/.test(text) ? "iOS" : /Linux/.test(text) ? "Linux" : "Unknown OS";
    return browser + " · " + os;
  }

  /* ---------------------------- content blocks ---------------------------- */

  async function renderBlocks(view, seq) {
    const data = await api("/api/admin/settings");
    if (seq !== state.renderSeq) return;
    const s = data.settings;

    function blockEditor(items, titlePlaceholder, textPlaceholder) {
      const list = h("div", { class: "block-list" });
      const rows = [];
      const addBtn = button("Add item", { variant: "ghost", small: true, icon: "plus" });
      const wrap = h("div", { class: "panel-body" }, list,
        h("div", { class: "inline-actions", style: "margin-top:14px;" }, addBtn));

      const makeRow = (item) => ({
        title: input(item.title || "", { maxlength: 120, placeholder: titlePlaceholder }),
        text: textarea(item.text || "", { rows: 2, maxlength: 400, placeholder: textPlaceholder }),
      });

      function value() {
        return rows
          .map((row) => ({ title: row.title.value.trim(), text: row.text.value.trim() }))
          .filter((row) => row.title || row.text);
      }

      function paint() {
        list.textContent = "";
        if (!rows.length) {
          list.append(h("p", { class: "help-text", text: "No items. The public section stays hidden while this list is empty." }));
        }
        rows.forEach((row, index) => {
          const up = button("↑", { small: true, variant: "ghost" });
          up.setAttribute("aria-label", "Move item up");
          up.disabled = index === 0;
          up.addEventListener("click", () => {
            [rows[index - 1], rows[index]] = [rows[index], rows[index - 1]];
            paint();
          });
          const down = button("↓", { small: true, variant: "ghost" });
          down.setAttribute("aria-label", "Move item down");
          down.disabled = index === rows.length - 1;
          down.addEventListener("click", () => {
            [rows[index + 1], rows[index]] = [rows[index], rows[index + 1]];
            paint();
          });
          const remove = iconButton("trash", "Remove item", () => {
            rows.splice(index, 1);
            paint();
          }, { danger: true });
          list.append(
            h("div", { class: "block-row" },
              h("span", { class: "block-index", text: String(index + 1).padStart(2, "0") }),
              h("div", { class: "block-fields" },
                field("Title", row.title),
                field("Text", row.text)
              ),
              h("div", { class: "block-actions" }, up, down, remove)
            )
          );
        });
      }

      addBtn.addEventListener("click", () => {
        if (rows.length >= 20) return toast("Keep this list to 20 items or fewer.", "error");
        rows.push(makeRow({}));
        paint();
      });

      (Array.isArray(items) ? items : []).forEach((item) => rows.push(makeRow(item || {})));
      paint();
      return { wrap, value };
    }

    const processEditor = blockEditor(s.process, "e.g. Discovery & Requirements", "What happens in this step…");
    const strengthsEditor = blockEditor(s.strengths, "e.g. Responsive Design", "One line explaining this strength…");

    const form = h("form", {},
      panel("Process steps", "The numbered timeline on the public site. Order matters — use the arrows to reorder.", processEditor.wrap),
      panel("Strengths", "The grid shown in the About section. Keep each entry short and honest.", strengthsEditor.wrap),
      h("div", { class: "drawer-actions", style: "border-top:0;" },
        button("Save content blocks", { variant: "gold", type: "submit", icon: "check" }))
    );

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const save = form.querySelector('button[type="submit"]');
      save.disabled = true;
      try {
        await api("/api/admin/settings", {
          method: "PUT",
          body: { process: processEditor.value(), strengths: strengthsEditor.value() },
        });
        toast("Process and strengths saved.", "success");
      } catch (error) {
        toast(error.message, "error");
      } finally {
        save.disabled = false;
      }
    });

    view.append(
      pageHead("Process & Strengths", "Manage two public content blocks that previously lived only in config.js."),
      form
    );
  }

  /* ---------------------------- backup info ---------------------------- */

  async function renderBackup(view, seq) {
    const data = await api("/api/admin/backup");
    if (seq !== state.renderSeq) return;
    const b = data.backup;

    view.append(
      pageHead("Backup Information", "Read-only facts about what needs to be backed up. Nothing here deletes or modifies data."),
      panel("Current footprint", "Measured on the server just now.", h("div", { class: "panel-body" },
        h("div", { class: "detail-grid" },
          detailItem("Database file", `${b.database.file} · ${fmtBytes(b.database.size)}`),
          detailItem("Journal", b.database.journal),
          detailItem("Uploads", `${b.uploads.count} file${b.uploads.count === 1 ? "" : "s"} · ${fmtBytes(b.uploads.size)}`),
          detailItem("Last audit entry", b.audit.lastEntry ? fmtDateTime(b.audit.lastEntry) : "None"),
          detailItem("Last recorded backup action", b.audit.lastBackup ? fmtDateTime(b.audit.lastBackup) : "No backup action recorded")
        )
      )),
      panel("What to copy", "Three locations hold everything that matters.", h("div", { class: "panel-body" },
        h("ul", { class: "clean-list" },
          h("li", {}, h("code", { text: b.paths.data }), " — SQLite database (plus WAL/SHM while running)."),
          h("li", {}, h("code", { text: b.paths.uploads }), " — every uploaded image and PDF."),
          h("li", {}, h("code", { text: b.paths.env }), " — secrets and configuration. Never commit this file.")
        ),
        h("p", { class: "help-text", text: b.note })
      )),
      panel("Download now", "Creates a consistent copy on the server, sends it to you, then removes the temporary file.", h("div", { class: "panel-body" },
        h("div", { class: "inline-actions" },
          h("a", { class: "btn btn-gold", href: "/api/admin/backup/database", download: "" }, icon("db"), h("span", { text: "Download database" })),
          h("a", { class: "btn btn-ghost", href: "/api/admin/backup/content", download: "" }, icon("copy"), h("span", { text: "Export content JSON" }))
        ),
        h("p", { class: "help-text", text: "The database snapshot uses SQLite VACUUM INTO, so it is safe to take while the server is running. The JSON export contains your public content only — no sessions, passwords or messages." })
      )),
      panel("Suggested command", "Run from the project root after stopping the server.", h("div", { class: "panel-body" },
        h("pre", { class: "code-block", text: `Compress-Archive -Path server/data, server/uploads, .env -DestinationPath backup-${new Date().toISOString().slice(0, 10)}.zip` }),
        h("p", { class: "help-text", text: "Restore by stopping the server and copying these paths back. Test a restore in a separate directory before relying on it." })
      ))
    );
  }

  function fmtUptime(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    if (days) return `${days}d ${hours}h`;
    if (hours) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
  }

  async function renderStatus(view, seq) {
    const data = await api("/api/admin/status");
    if (seq !== state.renderSeq) return;
    const s = data.status;
    view.append(
      pageHead("System Status", "Live facts read from this server and database. Nothing here is simulated.", [
        button("Refresh", { variant: "ghost", icon: "refresh", onClick: () => loadRoute("status") }),
      ]),
      panel("Runtime", "Node.js process serving this admin panel.", h("div", { class: "panel-body" },
        h("div", { class: "detail-grid" },
          detailItem("Node.js", s.runtime.node),
          detailItem("Platform", `${s.runtime.platform} · ${s.runtime.arch}`),
          detailItem("Uptime", fmtUptime(s.runtime.uptimeSeconds)),
          detailItem("Resident memory", fmtBytes(s.runtime.memoryRss))
        )
      )),
      panel("Storage", "Database and uploads currently on disk.", h("div", { class: "panel-body" },
        h("div", { class: "detail-grid" },
          detailItem("Database file", `${s.database.file} · ${fmtBytes(s.database.size)}`),
          detailItem("WAL file", s.database.walSize ? fmtBytes(s.database.walSize) : "checkpointed"),
          detailItem("Uploads", `${s.uploads.count} file${s.uploads.count === 1 ? "" : "s"} · ${fmtBytes(s.uploads.size)}`),
          detailItem("Maintenance mode", s.maintenance ? "On — public site returns 503" : "Off")
        )
      )),
      panel("Content & inbox", "Row counts straight from SQLite.", h("div", { class: "panel-body" },
        h("div", { class: "detail-grid" },
          detailItem("Projects", `${s.content.publishedProjects} published · ${s.content.projects} total`),
          detailItem("Skills", s.content.skills),
          detailItem("Services", s.content.services),
          detailItem("Certificates", s.content.certificates),
          detailItem("New inquiries", s.inbox.newInquiries),
          detailItem("New messages", s.inbox.newMessages)
        )
      )),
      panel("Configuration", "Environment flags currently in effect.", h("div", { class: "panel-body" },
        h("div", { class: "detail-grid" },
          detailItem("App origin", s.config.origin),
          detailItem("Secure cookies", s.config.secureCookie ? "Yes" : "No (development)"),
          detailItem("Email notifications", s.config.emailNotifications ? "Configured" : "Not configured"),
          detailItem("Trust proxy", s.config.trustProxy ? "On" : "Off"),
          detailItem("Last audit entry", s.lastAudit ? `${s.lastAudit.action} · ${fmtDateTime(s.lastAudit.at)}` : "None"),
          detailItem("Server time", fmtDateTime(s.serverTime))
        )
      ))
    );
  }

  /* ---------------------------- security ---------------------------- */

  async function renderSecurity(view, seq) {
    const session = await api("/api/admin/session");
    if (seq !== state.renderSeq) return;
    let security = null;
    try { security = await api("/api/admin/security"); } catch (e) { security = null; }
    if (seq !== state.renderSeq) return;
    state.user = session.user;
    const mfaEnabled = !!session.user.mfaEnabled;

    const protectionHost = h("div", { class: "panel-body" });
    if (security && security.policy) {
      protectionHost.append(
        h("div", { class: "detail-grid" },
          detailItem("Session length", security.policy.sessionHours + " h maximum"),
          detailItem("Idle timeout", security.policy.idleMinutes + " min of inactivity signs you out"),
          detailItem("Login lockout", security.policy.maxLoginAttempts + " failed attempts lock the account"),
          detailItem("Locked accounts right now", String(security.lockedAccounts || 0))
        )
      );
      const events = (security.events || []).slice(0, 8);
      if (events.length) {
        protectionHost.append(h("p", { class: "help-text", text: "Recent security events" }));
        protectionHost.append(table(
          [
            { label: "Time", cell: (ev) => h("span", { class: "small muted", text: fmtDateTime(ev.createdAt) }) },
            { label: "Action", cell: (ev) => h("span", { class: "mono", text: ev.action }) },
            { label: "Actor", cell: (ev) => h("span", { class: "small muted", text: ev.actor || "unknown" }) },
            { label: "IP", cell: (ev) => h("span", { class: "mono muted small", text: ev.ip || "—" }) },
          ],
          events
        ));
      }
    }

    const current = input("", { type: "password", autocomplete: "current-password" });
    const next = input("", { type: "password", autocomplete: "new-password" });
    const confirm = input("", { type: "password", autocomplete: "new-password" });
    const pwForm = h("form", { class: "panel-body" },
      h("p", { class: "help-text", text: "At least 12 characters with letters and numbers. Changing the password signs out every other session." }),
      h("div", { class: "form-grid" },
        field("Current password", current, { required: true }),
        field("New password", next, { required: true }),
        field("Confirm new password", confirm, { required: true })
      ),
      h("div", { class: "inline-actions" }, button("Update password", { variant: "gold", type: "submit", icon: "check" }))
    );
    pwForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (next.value !== confirm.value) return toast("New passwords do not match.", "error");
      try {
        const res = await api("/api/admin/account/password", { method: "POST", body: { currentPassword: current.value, newPassword: next.value } });
        pwForm.reset();
        toast(res.message || "Password updated.", "success");
      } catch (error) {
        toast(error.message, "error");
      }
    });

    let mfaPanelBody;
    if (mfaEnabled) {
      const pw = input("", { type: "password", autocomplete: "current-password" });
      const code = input("", { maxlength: 6, inputmode: "numeric", placeholder: "6-digit code", autocomplete: "one-time-code" });
      const disableForm = h("form", {},
        h("div", { class: "form-grid" }, field("Password", pw, { required: true }), field("Authenticator code", code, { required: true })),
        h("div", { class: "inline-actions" }, button("Disable MFA", { variant: "danger", type: "submit", icon: "shield" }))
      );
      disableForm.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
          const res = await api("/api/admin/account/mfa/disable", { method: "POST", body: { password: pw.value, code: code.value } });
          toast(res.message || "MFA disabled.", "success");
          state.user.mfaEnabled = false;
          loadRoute("security");
        } catch (error) {
          toast(error.message, "error");
        }
      });
      mfaPanelBody = h("div", { class: "panel-body" },
        h("div", { class: "security-status" }, badge("Enabled", "ok"), h("span", { class: "muted small", text: "Login requires an authenticator code after the password." })),
        disableForm
      );
    } else if (state.mfaSetup) {
      const code = input("", { maxlength: 6, inputmode: "numeric", placeholder: "6-digit code", autocomplete: "one-time-code" });
      const pw = input("", { type: "password", autocomplete: "current-password" });
      const secretLine = h("div", { class: "secret-line" },
        h("code", { class: "code-block", text: state.mfaSetup.secret }),
        button("Copy", { variant: "ghost", small: true, icon: "copy", onClick: async () => {
          try {
            await navigator.clipboard.writeText(state.mfaSetup.secret);
            toast("Secret copied.", "success");
          } catch {
            toast("Copy blocked by the browser. Select the secret manually.", "error");
          }
        } })
      );
      const form = h("form", {},
        h("p", { class: "help-text", text: "Add the secret to your authenticator app (manual entry), then confirm with a 6-digit code. The secret is shown only during setup and is never sent to a third party." }),
        secretLine,
        h("p", { class: "muted small", style: "word-break:break-all;", text: state.mfaSetup.otpauth }),
        h("div", { class: "form-grid" }, field("Authenticator code", code, { required: true }), field("Current password", pw, { required: true })),
        h("div", { class: "inline-actions" },
          button("Enable MFA", { variant: "gold", type: "submit", icon: "shield" }),
          button("Cancel", { variant: "ghost", onClick: () => { state.mfaSetup = null; loadRoute("security"); } })
        )
      );
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        try {
          const res = await api("/api/admin/account/mfa/enable", { method: "POST", body: { code: code.value, password: pw.value } });
          toast(res.message || "MFA enabled.", "success");
          state.mfaSetup = null;
          state.user.mfaEnabled = true;
          loadRoute("security");
        } catch (error) {
          toast(error.message, "error");
        }
      });
      mfaPanelBody = h("div", { class: "panel-body" }, form);
    } else {
      mfaPanelBody = h("div", { class: "panel-body" },
        h("div", { class: "security-status" }, badge("Disabled", "warn"), h("span", { class: "muted small", text: "Enable TOTP for a second factor on login." })),
        h("div", { class: "inline-actions" },
          button("Set up MFA", { variant: "gold", icon: "shield", onClick: async () => {
            try {
              const res = await api("/api/admin/account/mfa/setup", { method: "POST" });
              state.mfaSetup = res;
              loadRoute("security");
            } catch (error) {
              toast(error.message, "error");
            }
          } })
        )
      );
    }

    view.append(
      pageHead("Security", "Server-side sessions, scrypt hashing, CSRF protection and optional TOTP.", [badge("Private area", "cyan")]),
      panel("Signed-in account", null, h("div", { class: "panel-body" },
        h("div", { class: "detail-grid" }, detailItem("Email", session.user.email), detailItem("Two-factor", mfaEnabled ? "Enabled" : "Disabled"))
      )),
      panel("Protection status", "Active login protection and the latest authentication events.", protectionHost),
      panel("Change password", null, h("div", { class: "panel-body" }, pwForm)),
      panel("Two-factor authentication (TOTP)", "Optional authenticator-app second factor.", mfaPanelBody),
      panel("Sessions", "Revoke every active session, including this one.", h("div", { class: "panel-body" },
        button("Sign out all sessions", { variant: "danger", icon: "logout", onClick: async () => {
          const ok = await confirmDialog("Sign out every admin session, including this one?", { title: "Revoke sessions", okLabel: "Sign out all" });
          if (!ok) return;
          try {
            await api("/api/admin/sessions/revoke-all", { method: "POST" });
            signedOut("");
            toast("All sessions signed out.", "success");
          } catch (error) {
            toast(error.message, "error");
          }
        } })
      ))
    );
  }

  /* ---------------------------- audit log ---------------------------- */

  async function renderAudit(view, seq) {
    const data = await api("/api/admin/audit?limit=100");
    if (seq !== state.renderSeq) return;
    const host = h("div");
    if (!data.items.length) {
      host.append(emptyState("history", "No audit events yet", "Logins, content changes and submissions are recorded here.", null));
    } else {
      host.append(table(
        [
          { label: "Time", cell: (a) => h("span", { class: "small muted", text: fmtDateTime(a.createdAt) }) },
          { label: "Actor", cell: (a) => h("span", { class: "cell-strong", text: a.actor || "system" }) },
          { label: "Action", cell: (a) => h("span", { class: "mono", text: a.action }) },
          { label: "Entity", cell: (a) => h("span", { class: "small muted", text: `${a.entity || "—"}${a.entityId ? ` #${a.entityId}` : ""}` }) },
          { label: "Details", cell: (a) => h("span", { class: "small muted", title: typeof a.details === "string" ? a.details : JSON.stringify(a.details), text: (typeof a.details === "string" ? a.details : JSON.stringify(a.details || {})).slice(0, 90) }) },
          { label: "IP", cell: (a) => h("span", { class: "mono muted small", text: a.ip || "—" }) },
        ],
        data.items
      ));
    }
    view.append(
      pageHead("Audit log", "The last 100 recorded actions. Times are UTC in storage, local in display.", [
        button("Refresh", { variant: "ghost", icon: "refresh", onClick: () => loadRoute("audit") }),
      ]),
      host
    );
  }

  /* ------------------------------ start ------------------------------ */

  boot();
})();
