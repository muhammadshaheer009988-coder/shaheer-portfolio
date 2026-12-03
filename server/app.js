/* ============================================================
   MUHAMMAD SHAHEER — portfolio application server
   Zero dependencies: node:http + node:sqlite + node:crypto.
   Serves the static public site, JSON APIs and the admin UI.
   ============================================================ */
"use strict";

const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const zlib = require("node:zlib");
const crypto = require("node:crypto");

const dbLayer = require("./db");
const sec = require("./security");
const { saveUpload } = require("./media");
const { createNotifier } = require("./mail");

const ROOT = path.resolve(__dirname, "..");
const ADMIN_DIR = path.join(__dirname, "admin");
const UPLOAD_DIR = path.join(__dirname, "uploads");
const MAX_JSON = 256 * 1024;
const MAX_UPLOAD_JSON = 10 * 1024 * 1024;

/* ------------------------------- helpers ------------------------------- */

class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra || {};
  }
}

function loadEnvFiles() {
  for (const file of [path.join(ROOT, ".env"), path.join(__dirname, ".env")]) {
    if (!fs.existsSync(file)) continue;
    for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq < 1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (process.env[key] == null) process.env[key] = value;
    }
  }
}

function readEnv() {
  loadEnvFiles();
  const env = process.env;
  const port = Number(env.PORT || 3000);
  const appOrigin = String(env.APP_ORIGIN || `http://localhost:${port}`).replace(/\/$/, "");
  const secure =
    env.SECURE_COOKIE != null
      ? ["1", "true", "yes"].includes(String(env.SECURE_COOKIE).toLowerCase())
      : appOrigin.startsWith("https://");
  return {
    env,
    port,
    host: env.HOST || "0.0.0.0",
    appOrigin,
    secureCookie: secure,
    trustProxy: ["1", "true", "yes"].includes(String(env.TRUST_PROXY || "").toLowerCase()),
    sessionHours: Math.max(1, Math.min(72, Number(env.SESSION_HOURS || 12))),
    adminIdleMinutes: Math.max(15, Math.min(1440, Number(env.ADMIN_IDLE_MINUTES || 120))),
    dbPath: env.DB_PATH || path.join(__dirname, "data", "portfolio.db"),
    formKey: env.FORM_ACCESS_KEY || "",
    isProduction: env.NODE_ENV === "production",
    notify: createNotifier(env),
  };
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        tooLarge = true;
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (tooLarge) reject(new HttpError(413, "Request body is too large."));
      else resolve(Buffer.concat(chunks).toString("utf8"));
    });
    req.on("error", reject);
  });
}

async function readJson(req, limit = MAX_JSON) {
  const type = String(req.headers["content-type"] || "");
  if (!type.includes("application/json")) {
    throw new HttpError(415, "Send this request as application/json.");
  }
  const raw = await readBody(req, limit);
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("not an object");
    }
    return parsed;
  } catch {
    throw new HttpError(400, "Invalid JSON body.");
  }
}

function baseHeaders() {
  return sec.securityHeaders();
}

function sendJson(res, status, data, extraHeaders = {}) {
  if (res.headersSent) return;
  const body = JSON.stringify(data);
  res.writeHead(status, {
    ...baseHeaders(),
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Robots-Tag": "noindex, nofollow",
    ...extraHeaders,
  });
  res.end(body);
}

function sendHtml(res, status, html, { cache = "no-cache", robots = null } = {}) {
  if (res.headersSent) return;
  const body = Buffer.from(html, "utf8");
  const headers = {
    ...sec.securityHeaders({ contentType: "text/html", secure: false }),
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": body.length,
    "Cache-Control": cache,
  };
  if (robots) headers["X-Robots-Tag"] = robots;
  res.writeHead(status, headers);
  res.end(body);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
};

const COMPRESSIBLE = /^(text\/|image\/svg|application\/json|application\/javascript)/;

function serveFile(req, res, filePath, options = {}) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return false;
  }
  if (!stat.isFile()) return false;

  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || "application/octet-stream";
  const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  const cache =
    options.cache || (ext === ".html" ? "no-cache" : "public, max-age=3600, must-revalidate");
  const headers = {
    ...sec.securityHeaders({ contentType: type, secure: false }),
    "Content-Type": type,
    "Cache-Control": cache,
    ETag: etag,
    "Last-Modified": new Date(stat.mtimeMs).toUTCString(),
  };
  if (options.attachment) {
    headers["Content-Disposition"] = `attachment; filename="${options.attachment.replace(/"/g, "")}"`;
  }

  if (req.headers["if-none-match"] === etag) {
    res.writeHead(304, headers);
    res.end();
    return true;
  }

  let buffer = fs.readFileSync(filePath);
  const acceptsGzip = /\bgzip\b/.test(String(req.headers["accept-encoding"] || ""));
  if (acceptsGzip && COMPRESSIBLE.test(type) && buffer.length > 1200) {
    const gz = zlib.gzipSync(buffer, { level: 6 });
    if (gz.length < buffer.length) {
      buffer = gz;
      headers["Content-Encoding"] = "gzip";
      headers.Vary = "Accept-Encoding";
    }
  }

  headers["Content-Length"] = buffer.length;
  res.writeHead(200, headers);
  if (req.method === "HEAD") res.end();
  else res.end(buffer);
  return true;
}

function notFound(res, req) {
  if (String(req.headers.accept || "").includes("text/html")) {
    const page = path.join(ROOT, "404.html");
    if (fs.existsSync(page) && serveFile(req, res, page, { cache: "no-cache" })) return;
  }
  sendJson(res, 404, { ok: false, error: "Not found." });
}

/* ------------------------------ resources ------------------------------ */

const ICON_PATTERN = /^[a-z0-9-]{1,30}$/;

function parseArrayField(value, maxItems = 40, maxLen = 120) {
  return sec.listOfStrings(value, maxItems, maxLen);
}

function uniqueSlug(db, table, base, currentId) {
  const clean = sec.slugify(base, "item");
  let slug = clean;
  let i = 2;
  for (;;) {
    const row = db.prepare(`SELECT id FROM ${table} WHERE slug = ?`).get(slug);
    if (!row || row.id === currentId) return slug;
    slug = `${clean}-${i}`;
    i += 1;
  }
}

function optionalUrl(value, field) {
  if (value == null || String(value).trim() === "") return "";
  const url = sec.safeUrl(value);
  if (url == null) throw new HttpError(422, `${field} must be an http(s) link or a local path.`);
  return url;
}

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

function missingProjectFields(project) {
  const missing = [];
  for (const [field, label] of PROJECT_REQUIRED_FIELDS) {
    const value = project[field];
    const filled = Array.isArray(value) ? value.length > 0 : String(value || "").trim() !== "";
    if (!filled) missing.push(label);
  }
  return missing;
}

const RESOURCES = {
  skills: {
    table: "skills",
    label: "Skill",
    columns: ["category", "name", "icon", "description", "enabled", "learning", "experience", "sort_order"],
    order: "category, sort_order, id",
    out: (r) => ({
      id: r.id,
      category: r.category,
      name: r.name,
      icon: r.icon,
      description: r.description,
      enabled: !!r.enabled,
      learning: !!r.learning,
      experience: r.experience,
      sortOrder: r.sort_order,
    }),
    parse(db, body, existing) {
      const category = sec.text(body.category, 40);
      const name = sec.text(body.name, 120);
      if (!category || !name) throw new HttpError(422, "Skill category and name are required.");
      const categories = dbLayer.parseJson(dbLayer.getSetting(db, "skill_categories", "[]"), []);
      if (categories.length && !categories.some((c) => c.key === category)) {
        throw new HttpError(422, "Unknown skill category.");
      }
      const icon = ICON_PATTERN.test(String(body.icon || "")) ? String(body.icon) : "code";
      return {
        category,
        name,
        icon,
        description: sec.text(body.description, 400),
        enabled: sec.bool(body.enabled) ? 1 : 0,
        learning: sec.bool(body.learning) ? 1 : 0,
        experience: sec.text(body.experience, 400),
        sort_order: sec.int(body.sortOrder, existing ? existing.sort_order : 0),
      };
    },
  },
  services: {
    table: "services",
    label: "Service",
    columns: ["slug", "icon", "title", "text", "features", "stack", "enabled", "sort_order"],
    order: "sort_order, id",
    out: (r) => ({
      id: r.id,
      slug: r.slug,
      icon: r.icon,
      title: r.title,
      text: r.text,
      features: dbLayer.parseJson(r.features, []),
      stack: dbLayer.parseJson(r.stack, []),
      enabled: !!r.enabled,
      sortOrder: r.sort_order,
    }),
    parse(db, body, existing) {
      const title = sec.text(body.title, 160);
      if (!title) throw new HttpError(422, "Service title is required.");
      const icon = ICON_PATTERN.test(String(body.icon || "")) ? String(body.icon) : "settings";
      const slug = uniqueSlug(db, "services", body.slug || title, existing && existing.id);
      return {
        slug,
        icon,
        title,
        text: sec.multiline(body.text, 1200),
        features: JSON.stringify(parseArrayField(body.features, 8, 160)),
        stack: JSON.stringify(parseArrayField(body.stack, 12, 60)),
        enabled: sec.bool(body.enabled) ? 1 : 0,
        sort_order: sec.int(body.sortOrder, existing ? existing.sort_order : 0),
      };
    },
  },
  projects: {
    table: "projects",
    label: "Project",
    columns: [
      "slug", "title", "category", "description", "detail", "challenge", "approach", "outcome",
      "lessons", "role", "image", "gallery", "stack", "features", "live_url", "github_url",
      "featured", "enabled", "sort_order",
    ],
    order: "sort_order, id",
    out: (r) => ({
      id: r.id,
      slug: r.slug,
      title: r.title,
      category: r.category,
      description: r.description,
      detail: r.detail,
      challenge: r.challenge,
      approach: r.approach,
      outcome: r.outcome,
      lessons: r.lessons,
      role: r.role,
      image: r.image,
      gallery: dbLayer.parseJson(r.gallery, []),
      stack: dbLayer.parseJson(r.stack, []),
      features: dbLayer.parseJson(r.features, []),
      liveUrl: r.live_url,
      githubUrl: r.github_url,
      featured: !!r.featured,
      enabled: !!r.enabled,
      sortOrder: r.sort_order,
    }),
    parse(db, body, existing) {
      const title = sec.text(body.title, 160);
      if (!title) throw new HttpError(422, "Project title is required.");
      const slug = uniqueSlug(db, "projects", body.slug || title, existing && existing.id);
      const gallery = parseArrayField(body.gallery, 12, 500).map((url) => optionalUrl(url, "Gallery image"));
      const stack = parseArrayField(body.stack, 20, 60);
      const project = {
        title,
        slug,
        category: sec.text(body.category, 60) || "other",
        description: sec.multiline(body.description, 1200),
        detail: sec.multiline(body.detail, 4000),
        challenge: sec.multiline(body.challenge, 2000),
        approach: sec.multiline(body.approach, 4000),
        outcome: sec.multiline(body.outcome, 2000),
        lessons: sec.multiline(body.lessons, 2000),
        role: sec.multiline(body.role, 400),
        image: optionalUrl(body.image, "Project image"),
        stack,
      };
      const enabled = sec.bool(body.enabled);
      const missing = missingProjectFields(project);
      if (enabled && missing.length) {
        throw new HttpError(422, `Publish blocked — complete these fields first: ${missing.join(", ")}.`);
      }
      return {
        ...project,
        gallery: JSON.stringify(gallery),
        stack: JSON.stringify(stack),
        features: JSON.stringify(parseArrayField(body.features, 12, 160)),
        live_url: optionalUrl(body.liveUrl, "Live URL"),
        github_url: optionalUrl(body.githubUrl, "GitHub URL"),
        featured: sec.bool(body.featured) ? 1 : 0,
        enabled: enabled ? 1 : 0,
        sort_order: sec.int(body.sortOrder, existing ? existing.sort_order : 0),
      };
    },
  },
  certificates: {
    table: "certificates",
    label: "Certificate",
    columns: [
      "title", "issuer", "issue_date", "credential_id", "verify_url", "image", "file", "enabled", "sort_order",
    ],
    order: "sort_order, id",
    out: (r) => ({
      id: r.id,
      title: r.title,
      issuer: r.issuer,
      issueDate: r.issue_date,
      credentialId: r.credential_id,
      verifyUrl: r.verify_url,
      image: r.image,
      file: r.file,
      enabled: !!r.enabled,
      sortOrder: r.sort_order,
    }),
    parse(db, body, existing) {
      const title = sec.text(body.title, 180);
      if (!title) throw new HttpError(422, "Certificate title is required.");
      return {
        title,
        issuer: sec.text(body.issuer, 160),
        issue_date: sec.text(body.issueDate, 40),
        credential_id: sec.text(body.credentialId, 120),
        verify_url: optionalUrl(body.verifyUrl, "Verification URL"),
        image: optionalUrl(body.image, "Certificate image"),
        file: optionalUrl(body.file, "Certificate file"),
        enabled: sec.bool(body.enabled) ? 1 : 0,
        sort_order: sec.int(body.sortOrder, existing ? existing.sort_order : 0),
      };
    },
  },
  experience: {
    table: "experience",
    label: "Experience entry",
    columns: ["role", "company", "location", "period", "summary", "enabled", "sort_order"],
    order: "sort_order, id",
    out: (r) => ({
      id: r.id,
      role: r.role,
      company: r.company,
      location: r.location,
      period: r.period,
      summary: r.summary,
      enabled: !!r.enabled,
      sortOrder: r.sort_order,
    }),
    parse(db, body, existing) {
      const role = sec.text(body.role, 160);
      if (!role) throw new HttpError(422, "Role is required.");
      return {
        role,
        company: sec.text(body.company, 160),
        location: sec.text(body.location, 120),
        period: sec.text(body.period, 80),
        summary: sec.multiline(body.summary, 2000),
        enabled: sec.bool(body.enabled) ? 1 : 0,
        sort_order: sec.int(body.sortOrder, existing ? existing.sort_order : 0),
      };
    },
  },
  education: {
    table: "education",
    label: "Education entry",
    columns: ["degree", "institution", "period", "summary", "enabled", "sort_order"],
    order: "sort_order, id",
    out: (r) => ({
      id: r.id,
      degree: r.degree,
      institution: r.institution,
      period: r.period,
      summary: r.summary,
      enabled: !!r.enabled,
      sortOrder: r.sort_order,
    }),
    parse(db, body, existing) {
      const degree = sec.text(body.degree, 180);
      if (!degree) throw new HttpError(422, "Degree or programme is required.");
      return {
        degree,
        institution: sec.text(body.institution, 180),
        period: sec.text(body.period, 80),
        summary: sec.multiline(body.summary, 2000),
        enabled: sec.bool(body.enabled) ? 1 : 0,
        sort_order: sec.int(body.sortOrder, existing ? existing.sort_order : 0),
      };
    },
  },
};

const INQUIRY_STATUSES = ["new", "reviewing", "contacted", "accepted", "closed"];
const MESSAGE_STATUSES = ["new", "read", "replied", "archived"];

/* -------------------------------- app -------------------------------- */

function buildServer() {
  const envInfo = readEnv();
  const { env } = envInfo;
  const db = dbLayer.openDatabase(envInfo.dbPath);
  const config = require(path.join(ROOT, "assets", "js", "config.js"));
  const seeded = dbLayer.seedDatabase(db, config);
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(envInfo.dbPath), { recursive: true });

  const startBanner = [];

  /* Admin bootstrap: never a hard-coded password. */
  const adminCount = db.prepare("SELECT COUNT(*) AS c FROM admin_users").get().c;
  if (!adminCount) {
    let email = sec.email(env.ADMIN_EMAIL) || "admin@portfolio.local";
    if (!sec.email(env.ADMIN_EMAIL) && env.ADMIN_EMAIL) {
      throw new Error("ADMIN_EMAIL is not a valid email address.");
    }
    let password = String(env.ADMIN_PASSWORD || "");
    let generated = false;
    if (!password) {
      password = `Sh${crypto.randomBytes(9).toString("hex")}9`;
      generated = true;
    }
    const problem = sec.passwordProblem(password);
    if (problem) throw new Error(`ADMIN_PASSWORD rejected: ${problem}`);
    const ts = dbLayer.nowIso();
    db.prepare(
      `INSERT INTO admin_users (email, password_hash, mfa_enabled, mfa_secret, created_at, updated_at)
       VALUES (?, ?, 0, '', ?, ?)`
    ).run(email, sec.hashPassword(password), ts, ts);
    dbLayer.audit(db, "system", "admin.bootstrap", "admin_users", "", { email }, "local");
    startBanner.push(`Admin account created: ${email}`);
    if (generated) {
      startBanner.push(`One-time generated password: ${password}`);
      startBanner.push("Sign in at /admin and change this password immediately.");
    }
  }

  const dummyHash = sec.hashPassword(crypto.randomBytes(12).toString("hex"));

  const formLimiter = sec.createRateLimiter({ windowMs: 10 * 60 * 1000, max: 5 });
  const loginIpLimiter = sec.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });
  const loginEmailLimiter = sec.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 8 });
  const mediaLimiter = sec.createRateLimiter({ windowMs: 60 * 60 * 1000, max: 60 });
  const accountLimiter = sec.createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10 });

  const LOCK_STEPS = [
    { failures: 10, ms: 60 * 60 * 1000 },
    { failures: 8, ms: 15 * 60 * 1000 },
    { failures: 5, ms: 5 * 60 * 1000 },
  ];

  function throttleStatus(email) {
    const row = db.prepare("SELECT failures, locked_until FROM auth_throttle WHERE email = ?").get(email);
    if (!row) return { locked: false, failures: 0, retryAfter: 0 };
    const remaining = Number(row.locked_until || 0) - Date.now();
    return {
      locked: remaining > 0,
      failures: row.failures,
      retryAfter: remaining > 0 ? Math.ceil(remaining / 1000) : 0,
    };
  }

  function registerAuthFailure(email) {
    const ts = dbLayer.nowIso();
    const row = db.prepare("SELECT failures FROM auth_throttle WHERE email = ?").get(email);
    const failures = (row ? row.failures : 0) + 1;
    const step = LOCK_STEPS.find((entry) => failures >= entry.failures);
    const lockedUntil = step ? Date.now() + step.ms : 0;
    db.prepare(
      `INSERT INTO auth_throttle (email, failures, locked_until, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(email) DO UPDATE SET failures = excluded.failures,
         locked_until = excluded.locked_until, updated_at = excluded.updated_at`
    ).run(email, failures, lockedUntil, ts);
    db.prepare("DELETE FROM auth_throttle WHERE locked_until = 0 AND updated_at < ?").run(
      new Date(Date.now() - 30 * 86400000).toISOString()
    );
    return { failures, retryAfter: lockedUntil ? Math.ceil((lockedUntil - Date.now()) / 1000) : 0 };
  }

  function clearAuthFailures(email) {
    db.prepare("DELETE FROM auth_throttle WHERE email = ?").run(email);
  }

  const adminCacheHeaders = { "X-Robots-Tag": "noindex, nofollow" };

  function expectedOrigin(req) {
    if (env.APP_ORIGIN) return envInfo.appOrigin;
    const proto = envInfo.trustProxy
      ? String(req.headers["x-forwarded-proto"] || "http").split(",")[0].trim()
      : "http";
    return `${proto}://${req.headers.host || `localhost:${envInfo.port}`}`;
  }

  function rateLimited(res, result) {
    sendJson(res, 429, { ok: false, error: "Too many requests. Please try again later." }, {
      "Retry-After": String(result.retryAfter || 60),
    });
  }

  function cookieOptions(maxAge) {
    return {
      httpOnly: true,
      secure: envInfo.secureCookie,
      sameSite: "Strict",
      path: "/",
      maxAge,
    };
  }

  function clearSessionCookie(res) {
    res.setHeader("Set-Cookie", [
      sec.serializeCookie("ms_admin_session", "", cookieOptions(0)),
    ]);
  }

  function createSession(user, req) {
    const token = sec.randomToken(32);
    const csrf = sec.randomToken(24);
    const ts = dbLayer.nowIso();
    const expires = new Date(Date.now() + envInfo.sessionHours * 3600 * 1000).toISOString();
    db.prepare(
      `INSERT INTO sessions (token_hash, csrf_token, user_id, ip, user_agent, created_at, expires_at, last_seen)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      sec.sha256(token),
      csrf,
      user.id,
      sec.clientIp(req, envInfo.trustProxy),
      String(req.headers["user-agent"] || "").slice(0, 300),
      ts,
      expires,
      ts
    );
    return { token, csrf, expires };
  }

  function getSession(req) {
    const cookies = sec.parseCookies(req.headers.cookie);
    const token = cookies.ms_admin_session;
    if (!token) return null;
    const row = db
      .prepare(
        `SELECT s.id AS session_id, s.csrf_token, s.expires_at, s.last_seen, s.user_id,
                u.email, u.mfa_enabled
         FROM sessions s JOIN admin_users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?`
      )
      .get(sec.sha256(token), dbLayer.nowIso());
    if (!row) return null;
    const lastSeen = Date.parse(row.last_seen || 0) || 0;
    const idleMs = Date.now() - lastSeen;
    if (idleMs > envInfo.adminIdleMinutes * 60 * 1000) {
      db.prepare("DELETE FROM sessions WHERE id = ?").run(row.session_id);
      return null;
    }
    if (idleMs > 5 * 60 * 1000) {
      db.prepare("UPDATE sessions SET last_seen = ? WHERE id = ?").run(dbLayer.nowIso(), row.session_id);
    }
    return { ...row, token };
  }

  function requireSession(req, res) {
    const session = getSession(req);
    if (!session) {
      sendJson(res, 401, { ok: false, error: "Sign in required." }, adminCacheHeaders);
      return null;
    }
    return session;
  }

  function requireCsrf(req, res, session) {
    const token = req.headers["x-csrf-token"];
    if (!token || !sec.safeEqual(token, session.csrf_token)) {
      sendJson(res, 403, { ok: false, error: "Security token expired. Refresh the page and retry." });
      return false;
    }
    return true;
  }

  function auditAdmin(req, session, action, entity, entityId, details) {
    dbLayer.audit(
      db,
      session ? session.email : "unknown",
      action,
      entity,
      entityId,
      details,
      sec.clientIp(req, envInfo.trustProxy)
    );
  }

  /* --------------------------- public handlers --------------------------- */

  function handleContent(req, res) {
    const content = dbLayer.readContent(db);
    const settings = content.settings;
    const hidden = settings.profileVisibility === "hidden";
    const profile = hidden
      ? { name: content.profile.name, monogram: content.profile.monogram, title: content.profile.title }
      : {
          ...content.profile,
          heroHeadline: settings.heroHeadline,
          heroText: settings.heroText,
        };
    const enabled = (list) => list.filter((item) => item.enabled);
    sendJson(
      res,
      200,
      {
        content: {
          skills: enabled(content.skills),
          services: enabled(content.services),
          projects: enabled(content.projects),
          certificates: enabled(content.certificates),
          experience: enabled(content.experience),
          education: enabled(content.education),
          process: settings.process,
          strengths: settings.strengths,
        },
        profile,
        settings: {
          ...settings,
          contactEmail: settings.email,
          contactPhone: settings.phone,
          seoKeywords: (settings.seoKeywords || []).join(", "),
        },
        source: "database",
        generatedAt: dbLayer.nowIso(),
      },
      { "Cache-Control": "no-store" }
    );
  }

  async function handleInquiry(req, res) {
    if (!sec.originAllowed(req, expectedOrigin(req))) {
      throw new HttpError(403, "Request origin is not allowed.");
    }
    const ip = sec.clientIp(req, envInfo.trustProxy);
    const limited = formLimiter.check(`inquiry:${ip}`);
    if (!limited.allowed) return rateLimited(res, limited);

    const body = await readJson(req);
    if (body.website) throw new HttpError(400, "Submission rejected.");

    const fullName = sec.text(body.fullName, 120);
    const email = sec.email(body.email);
    const description = sec.multiline(body.description, 5000);
    if (fullName.length < 2) throw new HttpError(422, "Please enter your full name.");
    if (!email) throw new HttpError(422, "Please enter a valid email address.");
    if (description.length < 20) {
      throw new HttpError(422, "Please describe your project in at least 20 characters.");
    }
    if (!sec.bool(body.consent)) throw new HttpError(422, "Please confirm the consent checkbox.");

    const reference = dbLayer.newReference("MS");
    const ts = dbLayer.nowIso();
    db.prepare(
      `INSERT INTO inquiries
        (reference, full_name, email, company, country, project_type, category, description,
         reference_url, features, frontend, backend, auth, database_choice, admin_panel, payment,
         design, budget, timeline, extra, consent, status, notes, source, ip, user_agent, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'new', '', 'brief', ?, ?, ?, ?)`
    ).run(
      reference,
      fullName,
      email,
      sec.text(body.company, 160),
      sec.text(body.country, 100),
      sec.text(body.projectType, 100),
      sec.text(body.category, 100),
      description,
      optionalUrl(body.referenceUrl, "Reference URL"),
      JSON.stringify(parseArrayField(body.features, 30, 120)),
      sec.text(body.frontend, 300),
      sec.text(body.backend, 300),
      sec.text(body.auth, 300),
      sec.text(body.database, 300),
      sec.text(body.admin, 300),
      sec.text(body.payment, 300),
      sec.multiline(body.design, 1000),
      sec.text(body.budget, 80),
      sec.text(body.timeline, 80),
      sec.multiline(body.extra, 2000),
      ip,
      String(req.headers["user-agent"] || "").slice(0, 300),
      ts,
      ts
    );
    dbLayer.audit(db, "public", "inquiry.create", "inquiries", reference, { email }, ip);
    envInfo.notify
      .send(`New project brief — ${fullName}`, [
        `Reference: ${reference}`,
        `Name: ${fullName}`,
        `Email: ${email}`,
        `Category: ${sec.text(body.category, 100) || "—"}`,
        `Budget: ${sec.text(body.budget, 80) || "—"}`,
        `Timeline: ${sec.text(body.timeline, 80) || "—"}`,
        "",
        "Open /admin → Inquiries to review the full brief.",
      ])
      .catch(() => {});

    sendJson(res, 201, {
      ok: true,
      reference,
      id: reference,
      inquiryId: reference,
      message: "Your project brief reached the backend and was stored securely.",
    });
  }

  async function handleContact(req, res) {
    if (!sec.originAllowed(req, expectedOrigin(req))) {
      throw new HttpError(403, "Request origin is not allowed.");
    }
    const ip = sec.clientIp(req, envInfo.trustProxy);
    const limited = formLimiter.check(`contact:${ip}`);
    if (!limited.allowed) return rateLimited(res, limited);

    const body = await readJson(req);
    if (body.website) throw new HttpError(400, "Submission rejected.");
    if (envInfo.formKey && !sec.safeEqual(body.accessKey, envInfo.formKey)) {
      throw new HttpError(403, "Contact form key is invalid.");
    }

    const name = sec.text(body.name, 120);
    const email = sec.email(body.email);
    const subject = sec.text(body.subject, 160);
    const message = sec.multiline(body.message, 3000);
    if (name.length < 2) throw new HttpError(422, "Please enter your name.");
    if (!email) throw new HttpError(422, "Please enter a valid email address.");
    if (subject.length < 3) throw new HttpError(422, "Please add a subject.");
    if (message.length < 20) throw new HttpError(422, "Please write at least 20 characters.");

    const reference = dbLayer.newReference("MSG");
    const ts = dbLayer.nowIso();
    db.prepare(
      `INSERT INTO contact_messages
        (reference, name, email, subject, category, budget, message, status, notes, ip, user_agent, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'new', '', ?, ?, ?, ?)`
    ).run(
      reference,
      name,
      email,
      subject,
      sec.text(body.category, 80),
      sec.text(body.budget, 80),
      message,
      ip,
      String(req.headers["user-agent"] || "").slice(0, 300),
      ts,
      ts
    );
    dbLayer.audit(db, "public", "message.create", "contact_messages", reference, { email }, ip);
    envInfo.notify
      .send(`New contact message — ${subject}`, [
        `Reference: ${reference}`,
        `From: ${name} <${email}>`,
        "",
        message.slice(0, 1500),
        "",
        "Open /admin → Inquiries → Messages to reply.",
      ])
      .catch(() => {});

    sendJson(res, 201, {
      ok: true,
      reference,
      id: reference,
      message: "Your message reached the backend and was stored securely.",
    });
  }

  /* ---------------------------- admin handlers ---------------------------- */

  async function adminLogin(req, res) {
    if (!sec.originAllowed(req, expectedOrigin(req))) {
      throw new HttpError(403, "Request origin is not allowed.");
    }
    const ip = sec.clientIp(req, envInfo.trustProxy);
    const ipLimit = loginIpLimiter.check(`ip:${ip}`);
    if (!ipLimit.allowed) return rateLimited(res, ipLimit);

    const body = await readJson(req);
    const email = sec.email(body.email);
    const password = String(body.password || "");
    if (!email || !password) throw new HttpError(422, "Email and password are required.");

    const emailLimit = loginEmailLimiter.check(`email:${email}`);
    if (!emailLimit.allowed) return rateLimited(res, emailLimit);

    const lock = throttleStatus(email);
    if (lock.locked) {
      throw new HttpError(429, "Too many failed attempts. Please try again later.", {
        retryAfter: lock.retryAfter,
        mfaRequired: false,
      });
    }

    const user = db.prepare("SELECT * FROM admin_users WHERE email = ?").get(email);
    const valid = user
      ? sec.verifyPassword(password, user.password_hash)
      : sec.verifyPassword(password, dummyHash) && false;

    if (!user || !valid) {
      const state = registerAuthFailure(email);
      dbLayer.audit(db, "unknown", "auth.login.failed", "admin_users", "", { email, failures: state.failures }, ip);
      if (state.retryAfter > 0) {
        dbLayer.audit(db, "system", "auth.login.locked", "admin_users", "", { email }, ip);
        throw new HttpError(429, "Too many failed attempts. Please try again later.", {
          retryAfter: state.retryAfter,
          mfaRequired: false,
        });
      }
      throw new HttpError(401, "Invalid email or password.", { mfaRequired: false });
    }

    if (user.mfa_enabled) {
      if (!body.totp) {
        throw new HttpError(401, "Enter your authenticator code to continue.", { mfaRequired: true });
      }
      const step = sec.totpStep(user.mfa_secret, body.totp);
      if (!step || step < Number(user.last_totp_step || 0)) {
        const state = registerAuthFailure(email);
        dbLayer.audit(db, email, "auth.login.failed", "admin_users", user.id, { reason: "totp" }, ip);
        if (state.retryAfter > 0) {
          throw new HttpError(429, "Too many failed attempts. Please try again later.", {
            retryAfter: state.retryAfter,
            mfaRequired: true,
          });
        }
        throw new HttpError(401, "Invalid email, password, or authenticator code.", { mfaRequired: true });
      }
      db.prepare("UPDATE admin_users SET last_totp_step = ? WHERE id = ?").run(step, user.id);
    }

    clearAuthFailures(email);
    loginEmailLimiter.reset(`email:${email}`);
    const session = createSession(user, req);
    db.prepare("UPDATE admin_users SET last_login_at = ? WHERE id = ?").run(dbLayer.nowIso(), user.id);
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(dbLayer.nowIso());
    dbLayer.audit(db, email, "auth.login", "admin_users", user.id, {}, ip);

    const maxAge = envInfo.sessionHours * 3600;
    sendJson(
      res,
      200,
      {
        ok: true,
        csrfToken: session.csrf,
        user: { email: user.email, mfaEnabled: !!user.mfa_enabled },
      },
      { "Set-Cookie": sec.serializeCookie("ms_admin_session", session.token, cookieOptions(maxAge)) }
    );
  }

  async function adminLogout(req, res, session) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(session.session_id);
    auditAdmin(req, session, "auth.logout", "sessions", session.session_id, {});
    clearSessionCookie(res);
    sendJson(res, 200, { ok: true });
  }

  function adminOverview(req, res) {
    const count = (sql, ...params) => db.prepare(sql).get(...params).c;
    const inquiryCounts = {};
    for (const status of INQUIRY_STATUSES) {
      inquiryCounts[status] = count("SELECT COUNT(*) AS c FROM inquiries WHERE status = ?", status);
    }
    const messageCounts = {};
    for (const status of MESSAGE_STATUSES) {
      messageCounts[status] = count("SELECT COUNT(*) AS c FROM contact_messages WHERE status = ?", status);
    }
    const recentInquiries = db
      .prepare(
        `SELECT id, reference, full_name, email, category, budget, status, created_at
         FROM inquiries ORDER BY created_at DESC LIMIT 6`
      )
      .all()
      .map((r) => ({
        id: r.id,
        reference: r.reference,
        fullName: r.full_name,
        email: r.email,
        category: r.category,
        budget: r.budget,
        status: r.status,
        createdAt: r.created_at,
      }));
    const recentMessages = db
      .prepare(
        `SELECT id, reference, name, email, subject, status, created_at
         FROM contact_messages ORDER BY created_at DESC LIMIT 4`
      )
      .all()
      .map((r) => ({
        id: r.id,
        reference: r.reference,
        name: r.name,
        email: r.email,
        subject: r.subject,
        status: r.status,
        createdAt: r.created_at,
      }));
    const recentAudit = db
      .prepare(
        `SELECT actor_email, action, entity, entity_id, created_at
         FROM audit_logs ORDER BY id DESC LIMIT 8`
      )
      .all()
      .map((r) => ({
        actor: r.actor_email,
        action: r.action,
        entity: r.entity,
        entityId: r.entity_id,
        createdAt: r.created_at,
      }));

    sendJson(res, 200, {
      ok: true,
      counts: {
        skills: {
          total: count("SELECT COUNT(*) AS c FROM skills"),
          published: count("SELECT COUNT(*) AS c FROM skills WHERE enabled = 1"),
        },
        services: {
          total: count("SELECT COUNT(*) AS c FROM services"),
          published: count("SELECT COUNT(*) AS c FROM services WHERE enabled = 1"),
        },
        projects: {
          total: count("SELECT COUNT(*) AS c FROM projects"),
          published: count("SELECT COUNT(*) AS c FROM projects WHERE enabled = 1"),
          featured: count("SELECT COUNT(*) AS c FROM projects WHERE featured = 1 AND enabled = 1"),
        },
        certificates: {
          total: count("SELECT COUNT(*) AS c FROM certificates"),
          published: count("SELECT COUNT(*) AS c FROM certificates WHERE enabled = 1"),
        },
        inquiries: { total: count("SELECT COUNT(*) AS c FROM inquiries"), ...inquiryCounts },
        messages: { total: count("SELECT COUNT(*) AS c FROM contact_messages"), ...messageCounts },
        experience: count("SELECT COUNT(*) AS c FROM experience WHERE enabled = 1"),
        education: count("SELECT COUNT(*) AS c FROM education WHERE enabled = 1"),
        auditEvents: count("SELECT COUNT(*) AS c FROM audit_logs"),
      },
      recentInquiries,
      recentMessages,
      recentAudit,
    });
  }

  function resourceList(req, res, name, url) {
    const def = RESOURCES[name];
    const rows = db.prepare(`SELECT * FROM ${def.table} ORDER BY ${def.order}`).all();
    sendJson(res, 200, { ok: true, items: rows.map(def.out) });
  }

  async function resourceCreate(req, res, session, name) {
    const def = RESOURCES[name];
    const body = await readJson(req);
    const values = def.parse(db, body, null);
    if (values.sort_order === 0 && !body.sortOrder) {
      const max = db.prepare(`SELECT COALESCE(MAX(sort_order), -1) AS m FROM ${def.table}`).get().m;
      values.sort_order = max + 1;
    }
    const columns = [...def.columns, "created_at", "updated_at"];
    const placeholders = columns.map(() => "?").join(", ");
    const info = db
      .prepare(`INSERT INTO ${def.table} (${columns.join(", ")}) VALUES (${placeholders})`)
      .run(...def.columns.map((c) => values[c]), dbLayer.nowIso(), dbLayer.nowIso());
    const row = db.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).get(info.lastInsertRowid);
    auditAdmin(req, session, `${name}.create`, name, row.id, { title: row.title || row.name || row.role || row.degree });
    sendJson(res, 201, { ok: true, item: def.out(row) });
  }

  async function resourceUpdate(req, res, session, name, id) {
    const def = RESOURCES[name];
    const existing = db.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).get(id);
    if (!existing) throw new HttpError(404, `${def.label} not found.`);
    const body = await readJson(req);
    const values = def.parse(db, body, existing);
    const assignments = def.columns.map((c) => `${c} = ?`).join(", ");
    db.prepare(`UPDATE ${def.table} SET ${assignments}, updated_at = ? WHERE id = ?`).run(
      ...def.columns.map((c) => values[c]),
      dbLayer.nowIso(),
      id
    );
    const row = db.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).get(id);
    auditAdmin(req, session, `${name}.update`, name, id, { title: row.title || row.name || row.role || row.degree });
    sendJson(res, 200, { ok: true, item: def.out(row) });
  }

  function resourceDelete(req, res, session, name, id) {
    const def = RESOURCES[name];
    const row = db.prepare(`SELECT * FROM ${def.table} WHERE id = ?`).get(id);
    if (!row) throw new HttpError(404, `${def.label} not found.`);
    db.prepare(`DELETE FROM ${def.table} WHERE id = ?`).run(id);
    auditAdmin(req, session, `${name}.delete`, name, id, { title: row.title || row.name || row.role || row.degree });
    sendJson(res, 200, { ok: true });
  }

  function listInquiries(req, res, url) {
    const status = url.searchParams.get("status") || "";
    const q = sec.text(url.searchParams.get("q"), 100);
    const page = Math.max(1, sec.int(url.searchParams.get("page"), 1));
    const limit = Math.max(1, Math.min(100, sec.int(url.searchParams.get("limit"), 20)));
    const where = [];
    const params = [];
    if (status && INQUIRY_STATUSES.includes(status)) {
      where.push("status = ?");
      params.push(status);
    }
    if (q) {
      where.push("(full_name LIKE ? OR email LIKE ? OR reference LIKE ? OR description LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const total = db.prepare(`SELECT COUNT(*) AS c FROM inquiries ${clause}`).get(...params).c;
    const rows = db
      .prepare(
        `SELECT id, reference, full_name, email, company, country, project_type, category, budget,
                timeline, status, created_at, updated_at
         FROM inquiries ${clause} ORDER BY created_at DESC LIMIT ? OFFSET ?`
      )
      .all(...params, limit, (page - 1) * limit);
    sendJson(res, 200, {
      ok: true,
      total,
      page,
      limit,
      items: rows.map((r) => ({
        id: r.id,
        reference: r.reference,
        fullName: r.full_name,
        email: r.email,
        company: r.company,
        country: r.country,
        projectType: r.project_type,
        category: r.category,
        budget: r.budget,
        timeline: r.timeline,
        status: r.status,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  }

  function inquiryDetail(req, res, id) {
    const r = db.prepare("SELECT * FROM inquiries WHERE id = ?").get(id);
    if (!r) throw new HttpError(404, "Inquiry not found.");
    sendJson(res, 200, {
      ok: true,
      item: {
        id: r.id,
        reference: r.reference,
        fullName: r.full_name,
        email: r.email,
        company: r.company,
        country: r.country,
        projectType: r.project_type,
        category: r.category,
        description: r.description,
        referenceUrl: r.reference_url,
        features: dbLayer.parseJson(r.features, []),
        frontend: r.frontend,
        backend: r.backend,
        auth: r.auth,
        database: r.database_choice,
        adminPanel: r.admin_panel,
        payment: r.payment,
        design: r.design,
        budget: r.budget,
        timeline: r.timeline,
        extra: r.extra,
        consent: !!r.consent,
        status: r.status,
        notes: r.notes,
        source: r.source,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      },
    });
  }

  async function inquiryUpdate(req, res, session, id) {
    const row = db.prepare("SELECT * FROM inquiries WHERE id = ?").get(id);
    if (!row) throw new HttpError(404, "Inquiry not found.");
    const body = await readJson(req);
    const status = body.status != null ? sec.text(body.status, 30) : row.status;
    if (!INQUIRY_STATUSES.includes(status)) throw new HttpError(422, "Unknown inquiry status.");
    const notes = body.notes != null ? sec.multiline(body.notes, 4000) : row.notes;
    db.prepare("UPDATE inquiries SET status = ?, notes = ?, updated_at = ? WHERE id = ?").run(
      status,
      notes,
      dbLayer.nowIso(),
      id
    );
    auditAdmin(req, session, "inquiry.update", "inquiries", id, { status });
    sendJson(res, 200, { ok: true, item: { id, status, notes } });
  }

  function inquiryDelete(req, res, session, id) {
    const row = db.prepare("SELECT * FROM inquiries WHERE id = ?").get(id);
    if (!row) throw new HttpError(404, "Inquiry not found.");
    db.prepare("DELETE FROM inquiries WHERE id = ?").run(id);
    auditAdmin(req, session, "inquiry.delete", "inquiries", id, { reference: row.reference });
    sendJson(res, 200, { ok: true });
  }

  function listMessages(req, res, url) {
    const status = url.searchParams.get("status") || "";
    const q = sec.text(url.searchParams.get("q"), 100);
    const where = [];
    const params = [];
    if (status && MESSAGE_STATUSES.includes(status)) {
      where.push("status = ?");
      params.push(status);
    }
    if (q) {
      where.push("(name LIKE ? OR email LIKE ? OR subject LIKE ? OR reference LIKE ?)");
      const like = `%${q}%`;
      params.push(like, like, like, like);
    }
    const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const rows = db
      .prepare(
        `SELECT id, reference, name, email, subject, category, budget, message, status, notes,
                created_at, updated_at
         FROM contact_messages ${clause} ORDER BY created_at DESC LIMIT 100`
      )
      .all(...params);
    sendJson(res, 200, {
      ok: true,
      items: rows.map((r) => ({
        id: r.id,
        reference: r.reference,
        name: r.name,
        email: r.email,
        subject: r.subject,
        category: r.category,
        budget: r.budget,
        message: r.message,
        status: r.status,
        notes: r.notes,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      })),
    });
  }

  function messageDetail(req, res, id) {
    const r = db.prepare("SELECT * FROM contact_messages WHERE id = ?").get(id);
    if (!r) throw new HttpError(404, "Message not found.");
    sendJson(res, 200, {
      ok: true,
      item: {
        id: r.id,
        reference: r.reference,
        name: r.name,
        email: r.email,
        subject: r.subject,
        category: r.category,
        budget: r.budget,
        message: r.message,
        status: r.status,
        notes: r.notes,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      },
    });
  }

  async function messageUpdate(req, res, session, id) {
    const row = db.prepare("SELECT * FROM contact_messages WHERE id = ?").get(id);
    if (!row) throw new HttpError(404, "Message not found.");
    const body = await readJson(req);
    const status = body.status != null ? sec.text(body.status, 30) : row.status;
    if (!MESSAGE_STATUSES.includes(status)) throw new HttpError(422, "Unknown message status.");
    const notes = body.notes != null ? sec.multiline(body.notes, 4000) : row.notes;
    db.prepare("UPDATE contact_messages SET status = ?, notes = ?, updated_at = ? WHERE id = ?").run(
      status,
      notes,
      dbLayer.nowIso(),
      id
    );
    auditAdmin(req, session, "message.update", "contact_messages", id, { status });
    sendJson(res, 200, { ok: true, item: { id, status, notes } });
  }

  function messageDelete(req, res, session, id) {
    const row = db.prepare("SELECT * FROM contact_messages WHERE id = ?").get(id);
    if (!row) throw new HttpError(404, "Message not found.");
    db.prepare("DELETE FROM contact_messages WHERE id = ?").run(id);
    auditAdmin(req, session, "message.delete", "contact_messages", id, { reference: row.reference });
    sendJson(res, 200, { ok: true });
  }

  function adminProfileGet(req, res) {
    const row = db.prepare("SELECT * FROM profile WHERE id = 1").get();
    sendJson(res, 200, {
      ok: true,
      profile: {
        name: row.name,
        monogram: row.monogram,
        title: row.title,
        tagline: row.tagline,
        description: row.description,
        photo: row.photo,
        cv: row.cv,
        location: row.location,
        availability: row.availability,
        email: row.email,
        phone: row.phone,
      },
    });
  }

  async function adminProfileUpdate(req, res, session) {
    const body = await readJson(req);
    const name = sec.text(body.name, 120);
    if (name.length < 2) throw new HttpError(422, "Name is required.");
    const email = body.email ? sec.email(body.email) : "";
    if (body.email && !email) throw new HttpError(422, "Email address is invalid.");
    const values = {
      name,
      monogram: sec.text(body.monogram, 6),
      title: sec.text(body.title, 120),
      tagline: sec.text(body.tagline, 200),
      description: sec.multiline(body.description, 2500),
      photo: optionalUrl(body.photo, "Photo"),
      cv: optionalUrl(body.cv, "CV"),
      location: sec.text(body.location, 120),
      availability: sec.multiline(body.availability, 600),
      email,
      phone: sec.text(body.phone, 40),
    };
    db.prepare(
      `UPDATE profile SET name = ?, monogram = ?, title = ?, tagline = ?, description = ?, photo = ?,
       cv = ?, location = ?, availability = ?, email = ?, phone = ?, updated_at = ? WHERE id = 1`
    ).run(
      values.name,
      values.monogram,
      values.title,
      values.tagline,
      values.description,
      values.photo,
      values.cv,
      values.location,
      values.availability,
      values.email,
      values.phone,
      dbLayer.nowIso()
    );
    auditAdmin(req, session, "profile.update", "profile", 1, {});
    sendJson(res, 200, { ok: true, profile: values });
  }

  const SETTINGS_FIELDS = {
    siteTitle: "site.title",
    seoTitle: "site.seo_title",
    seoDescription: "site.seo_description",
    seoKeywords: "site.seo_keywords",
    ogImage: "site.og_image",
    availability: "site.availability",
    maintenance: "site.maintenance",
    maintenanceMessage: "site.maintenance_message",
    profileVisibility: "site.profile_visibility",
    themeDefault: "site.theme_default",
    heroHeadline: "site.hero_headline",
    heroText: "site.hero_text",
    footerText: "site.footer_text",
    aboutText: "site.about_text",
    footerTagline: "site.footer_tagline",
    footerNote: "site.footer_note",
    contactIntro: "site.contact_intro",
    showSkills: "site.show_skills",
    showServices: "site.show_services",
    showProjects: "site.show_projects",
    showProcess: "site.show_process",
    showStrengths: "site.show_strengths",
    showCertificates: "site.show_certificates",
    showBrief: "site.show_brief",
    process: "site.process",
    strengths: "site.strengths",
    contactEmail: "contact.email",
    contactPhone: "contact.phone",
    responseTime: "contact.response_time",
    github: "socials.github",
    linkedin: "socials.linkedin",
    facebook: "socials.facebook",
    whatsapp: "socials.whatsapp",
    twitter: "socials.twitter",
  };

  function adminSettingsGet(req, res) {
    const row = db.prepare("SELECT key, value FROM settings").all();
    const map = Object.fromEntries(row.map((r) => [r.key, r.value]));
    sendJson(res, 200, {
      ok: true,
      settings: {
        siteTitle: map["site.title"] || "",
        seoTitle: map["site.seo_title"] || "",
        seoDescription: map["site.seo_description"] || "",
        seoKeywords: dbLayer.parseJson(map["site.seo_keywords"], []).join(", "),
        ogImage: map["site.og_image"] || "",
        availability: map["site.availability"] || "",
        maintenance: map["site.maintenance"] === "1",
        maintenanceMessage: map["site.maintenance_message"] || "",
        profileVisibility: map["site.profile_visibility"] || "public",
        themeDefault: map["site.theme_default"] === "light" ? "light" : "dark",
        heroHeadline: map["site.hero_headline"] || "",
        heroText: map["site.hero_text"] || "",
        footerText: map["site.footer_text"] || "",
        aboutText: map["site.about_text"] || "",
        footerTagline: map["site.footer_tagline"] || "",
        footerNote: map["site.footer_note"] || "",
        contactIntro: map["site.contact_intro"] || "",
        showSkills: map["site.show_skills"] !== "0",
        showServices: map["site.show_services"] !== "0",
        showProjects: map["site.show_projects"] !== "0",
        showProcess: map["site.show_process"] !== "0",
        showStrengths: map["site.show_strengths"] !== "0",
        showCertificates: map["site.show_certificates"] !== "0",
        showBrief: map["site.show_brief"] !== "0",
        process: dbLayer.parseJson(map["site.process"], []),
        strengths: dbLayer.parseJson(map["site.strengths"], []),
        contactEmail: map["contact.email"] || "",
        contactPhone: map["contact.phone"] || "",
        responseTime: map["contact.response_time"] || "",
        github: map["socials.github"] || "",
        linkedin: map["socials.linkedin"] || "",
        facebook: map["socials.facebook"] || "",
        whatsapp: map["socials.whatsapp"] || "",
        twitter: map["socials.twitter"] || "",
      },
    });
  }

  async function adminSettingsUpdate(req, res, session) {
    const body = await readJson(req);
    const ts = dbLayer.nowIso();
    const updates = {};
    const put = (friendly, value) => {
      updates[SETTINGS_FIELDS[friendly]] = String(value == null ? "" : value);
    };

    if (body.siteTitle != null) put("siteTitle", sec.text(body.siteTitle, 120));
    if (body.seoTitle != null) put("seoTitle", sec.text(body.seoTitle, 160));
    if (body.seoDescription != null) put("seoDescription", sec.multiline(body.seoDescription, 320));
    if (body.seoKeywords != null) {
      const keywords = Array.isArray(body.seoKeywords)
        ? body.seoKeywords
        : String(body.seoKeywords).split(",");
      put("seoKeywords", JSON.stringify(parseArrayField(keywords, 20, 40)));
    }
    if (body.ogImage != null) put("ogImage", optionalUrl(body.ogImage, "Social image"));
    if (body.availability != null) put("availability", sec.multiline(body.availability, 600));
    if (body.maintenance != null) put("maintenance", sec.bool(body.maintenance) ? "1" : "0");
    if (body.maintenanceMessage != null) {
      put("maintenanceMessage", sec.multiline(body.maintenanceMessage, 600));
    }
    if (body.profileVisibility != null) {
      const value = body.profileVisibility === "hidden" ? "hidden" : "public";
      put("profileVisibility", value);
    }
    if (body.themeDefault != null) {
      put("themeDefault", body.themeDefault === "light" ? "light" : "dark");
    }
    if (body.heroHeadline != null) put("heroHeadline", sec.text(body.heroHeadline, 200));
    if (body.heroText != null) put("heroText", sec.multiline(body.heroText, 800));
    if (body.footerText != null) put("footerText", sec.text(body.footerText, 300));
    if (body.aboutText != null) put("aboutText", sec.multiline(body.aboutText, 2000));
    if (body.footerTagline != null) put("footerTagline", sec.multiline(body.footerTagline, 400));
    if (body.footerNote != null) put("footerNote", sec.text(body.footerNote, 200));
    if (body.contactIntro != null) put("contactIntro", sec.multiline(body.contactIntro, 600));
    for (const key of [
      "showSkills",
      "showServices",
      "showProjects",
      "showProcess",
      "showStrengths",
      "showCertificates",
      "showBrief",
    ]) {
      if (body[key] != null) put(key, sec.bool(body[key]) ? "1" : "0");
    }
    if (body.contactEmail != null) {
      const email = body.contactEmail ? sec.email(body.contactEmail) : "";
      if (body.contactEmail && !email) throw new HttpError(422, "Contact email is invalid.");
      put("contactEmail", email);
    }
    if (body.contactPhone != null) put("contactPhone", sec.text(body.contactPhone, 40));
    if (body.responseTime != null) put("responseTime", sec.text(body.responseTime, 120));
    for (const key of ["github", "linkedin", "facebook", "twitter"]) {
      if (body[key] != null) {
        const url = body[key] ? sec.safeUrl(body[key]) : "";
        if (url == null) throw new HttpError(422, `${key} must be a full http(s) URL.`);
        put(key, url);
      }
    }
    if (body.whatsapp != null) put("whatsapp", sec.text(body.whatsapp, 20).replace(/[^\d]/g, ""));

    for (const key of ["process", "strengths"]) {
      if (body[key] == null) continue;
      if (!Array.isArray(body[key])) throw new HttpError(422, `${key} must be a list.`);
      if (body[key].length > 20) throw new HttpError(422, `Keep ${key} to 20 items or fewer.`);
      const items = body[key]
        .map((item) => ({
          title: sec.text(item && item.title, 120),
          text: sec.text(item && item.text, 400),
        }))
        .filter((item) => item.title || item.text);
      put(key, JSON.stringify(items));
    }

    const stmt = db.prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    );
    for (const [key, value] of Object.entries(updates)) stmt.run(key, value, ts);
    auditAdmin(req, session, "settings.update", "settings", "", { keys: Object.keys(updates) });
    sendJson(res, 200, { ok: true });
  }

  function adminMeta(req, res) {
    const get = (key) => dbLayer.parseJson(dbLayer.getSetting(db, key, "[]"), []);
    sendJson(res, 200, {
      ok: true,
      skillCategories: get("skill_categories"),
      projectCategories: get("project_categories"),
      briefOptions: dbLayer.parseJson(dbLayer.getSetting(db, "brief_options", "{}"), {}),
      inquiryStatuses: INQUIRY_STATUSES,
      messageStatuses: MESSAGE_STATUSES,
      uploadLimits: { maxBytes: 6 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/webp", "application/pdf"] },
    });
  }

  function adminLaunchReadiness(req, res) {
    const profile = db.prepare("SELECT * FROM profile WHERE id = 1").get() || {};
    const get = (key) => String(dbLayer.getSetting(db, key, "") || "").trim();
    const projects = db
      .prepare("SELECT * FROM projects ORDER BY sort_order, id")
      .all()
      .map(RESOURCES.projects.out);
    const published = projects.filter((p) => p.enabled);
    const complete = published.filter((p) => missingProjectFields(p).length === 0);
    const email = get("contact.email") || String(profile.email || "").trim();
    const socialLinks = ["socials.github", "socials.linkedin", "socials.facebook", "socials.whatsapp", "socials.twitter"]
      .map(get)
      .filter(Boolean);
    const seoTitle = get("site.seo_title");
    const seoDescription = get("site.seo_description");
    const ogImage = get("site.og_image");
    const origin = envInfo.appOrigin;
    const domainReady = /^https:\/\//i.test(origin) && !/localhost|127\.0\.0\.1|0\.0\.0\.0/i.test(origin);

    const items = [
      {
        key: "projects",
        label: "At least one complete published case study",
        done: complete.length > 0,
        detail: `${projects.length} total · ${published.length} published · ${complete.length} complete`,
        route: "projects",
      },
      {
        key: "profile",
        label: "Name, title and profile photo",
        done: Boolean(String(profile.name || "").trim() && String(profile.title || "").trim() && profile.photo),
        detail: `${String(profile.name || "").trim() ? "Name set" : "Name missing"} · ${profile.photo ? "Photo uploaded" : "Photo missing"}`,
        route: "profile",
      },
      {
        key: "cv",
        label: "CV uploaded",
        done: Boolean(profile.cv),
        detail: profile.cv ? "CV file present" : "Upload a PDF CV in Profile",
        route: "profile",
      },
      {
        key: "contact",
        label: "Contact email and at least one professional link",
        done: Boolean(email && socialLinks.length),
        detail: `${email ? "Email set" : "Email missing"} · ${socialLinks.length} social link(s)`,
        route: "appearance",
      },
      {
        key: "seo",
        label: "SEO title, description and social image",
        done: Boolean(seoTitle && seoDescription && ogImage),
        detail: [
          seoTitle ? "Title set" : "Title missing",
          seoDescription ? "Description set" : "Description missing",
          ogImage ? "OG image set" : "OG image missing",
        ].join(" · "),
        route: "seo",
      },
      {
        key: "domain",
        label: "Production domain configured",
        done: domainReady,
        detail: domainReady ? origin : `APP_ORIGIN is ${origin}`,
        route: null,
      },
      {
        key: "notifications",
        label: "Email notifications configured",
        done: envInfo.notify.enabled,
        detail: envInfo.notify.enabled ? "Resend is configured" : "Set RESEND_API_KEY and NOTIFY_EMAIL in server/.env",
        route: null,
      },
    ];
    const done = items.filter((item) => item.done).length;
    sendJson(res, 200, {
      ok: true,
      readiness: {
        done,
        total: items.length,
        percent: Math.round((done / items.length) * 100),
        items,
        generatedAt: dbLayer.nowIso(),
      },
    });
  }

  function adminAuditList(req, res, url) {
    const limit = Math.max(1, Math.min(200, sec.int(url.searchParams.get("limit"), 80)));
    const rows = db
      .prepare(
        `SELECT id, actor_email, action, entity, entity_id, details, ip, created_at
         FROM audit_logs ORDER BY id DESC LIMIT ?`
      )
      .all(limit);
    sendJson(res, 200, {
      ok: true,
      items: rows.map((r) => ({
        id: r.id,
        actor: r.actor_email,
        action: r.action,
        entity: r.entity,
        entityId: r.entity_id,
        details: dbLayer.parseJson(r.details, r.details),
        ip: r.ip,
        createdAt: r.created_at,
      })),
    });
  }

  async function adminPasswordChange(req, res, session) {
    const limited = accountLimiter.check(`account:${session.user_id}`);
    if (!limited.allowed) return rateLimited(res, limited);
    const body = await readJson(req);
    const user = db.prepare("SELECT * FROM admin_users WHERE id = ?").get(session.user_id);
    if (!sec.verifyPassword(String(body.currentPassword || ""), user.password_hash)) {
      throw new HttpError(401, "Current password is incorrect.");
    }
    const problem = sec.passwordProblem(body.newPassword);
    if (problem) throw new HttpError(422, problem);
    db.prepare("UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      sec.hashPassword(body.newPassword),
      dbLayer.nowIso(),
      user.id
    );
    db.prepare("DELETE FROM sessions WHERE user_id = ? AND id <> ?").run(user.id, session.session_id);
    clearAuthFailures(user.email);
    accountLimiter.reset(`account:${user.id}`);
    auditAdmin(req, session, "account.password_change", "admin_users", user.id, {});
    sendJson(res, 200, { ok: true, message: "Password updated. Other sessions were signed out." });
  }

  async function adminMfaSetup(req, res, session) {
    const user = db.prepare("SELECT * FROM admin_users WHERE id = ?").get(session.user_id);
    if (user.mfa_enabled) throw new HttpError(409, "MFA is already enabled. Disable it first to re-enrol.");
    const secret = sec.generateTotpSecret();
    db.prepare("UPDATE admin_users SET mfa_pending_secret = ?, updated_at = ? WHERE id = ?").run(
      secret,
      dbLayer.nowIso(),
      user.id
    );
    auditAdmin(req, session, "account.mfa_setup", "admin_users", user.id, {});
    sendJson(res, 200, {
      ok: true,
      secret,
      otpauth: sec.otpauthUrl(secret, user.email),
      message: "Scan the secret in your authenticator app, then confirm with a 6-digit code.",
    });
  }

  async function adminMfaEnable(req, res, session) {
    const limited = accountLimiter.check(`account:${session.user_id}`);
    if (!limited.allowed) return rateLimited(res, limited);
    const body = await readJson(req);
    const user = db.prepare("SELECT * FROM admin_users WHERE id = ?").get(session.user_id);
    if (user.mfa_enabled) throw new HttpError(409, "MFA is already enabled.");
    if (!user.mfa_pending_secret) throw new HttpError(409, "Start MFA setup first.");
    if (!sec.verifyPassword(String(body.password || ""), user.password_hash)) {
      throw new HttpError(401, "Password is incorrect.");
    }
    const enableStep = sec.totpStep(user.mfa_pending_secret, body.code);
    if (!enableStep) {
      throw new HttpError(422, "That authenticator code is not valid.");
    }
    db.prepare(
      "UPDATE admin_users SET mfa_enabled = 1, mfa_secret = mfa_pending_secret, mfa_pending_secret = '', last_totp_step = ?, updated_at = ? WHERE id = ?"
    ).run(enableStep, dbLayer.nowIso(), user.id);
    auditAdmin(req, session, "account.mfa_enable", "admin_users", user.id, {});
    sendJson(res, 200, { ok: true, message: "Two-factor authentication is now enabled." });
  }

  async function adminMfaDisable(req, res, session) {
    const limited = accountLimiter.check(`account:${session.user_id}`);
    if (!limited.allowed) return rateLimited(res, limited);
    const body = await readJson(req);
    const user = db.prepare("SELECT * FROM admin_users WHERE id = ?").get(session.user_id);
    if (!user.mfa_enabled) throw new HttpError(409, "MFA is not enabled.");
    if (!sec.verifyPassword(String(body.password || ""), user.password_hash)) {
      throw new HttpError(401, "Password is incorrect.");
    }
    const disableStep = sec.totpStep(user.mfa_secret, body.code);
    if (!disableStep || disableStep < Number(user.last_totp_step || 0)) {
      throw new HttpError(422, "That authenticator code is not valid.");
    }
    db.prepare(
      "UPDATE admin_users SET mfa_enabled = 0, mfa_secret = '', mfa_pending_secret = '', last_totp_step = ?, updated_at = ? WHERE id = ?"
    ).run(disableStep, dbLayer.nowIso(), user.id);
    auditAdmin(req, session, "account.mfa_disable", "admin_users", user.id, {});
    sendJson(res, 200, { ok: true, message: "Two-factor authentication disabled." });
  }

  function adminSessionsRevoke(req, res, session) {
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(session.user_id);
    clearSessionCookie(res);
    auditAdmin(req, session, "account.sessions_revoke", "admin_users", session.user_id, {});
    sendJson(res, 200, { ok: true, message: "All sessions were signed out." });
  }

  function adminSecuritySummary(req, res, session) {
    const events = db
      .prepare(
        `SELECT id, actor_email, action, details, ip, created_at FROM audit_logs
         WHERE action LIKE 'auth.%' OR action LIKE 'account.%'
         ORDER BY id DESC LIMIT 40`
      )
      .all();
    const locked = db
      .prepare("SELECT COUNT(*) AS c FROM auth_throttle WHERE locked_until > ?")
      .get(Date.now()).c;
    sendJson(res, 200, {
      ok: true,
      lockedAccounts: locked,
      policy: {
        sessionHours: envInfo.sessionHours,
        idleMinutes: envInfo.adminIdleMinutes,
        maxLoginAttempts: 10,
        lockWindowMinutes: 15,
      },
      events: events.map((r) => ({
        id: r.id,
        actor: r.actor_email,
        action: r.action,
        details: dbLayer.parseJson(r.details, r.details),
        ip: r.ip,
        createdAt: r.created_at,
      })),
    });
  }

  async function adminMediaUpload(req, res, session) {
    const ip = sec.clientIp(req, envInfo.trustProxy);
    const limited = mediaLimiter.check(`media:${ip}`);
    if (!limited.allowed) return rateLimited(res, limited);
    const body = await readJson(req, MAX_UPLOAD_JSON);
    const saved = saveUpload(body, UPLOAD_DIR);
    if (saved.error) throw new HttpError(422, saved.error);
    auditAdmin(req, session, "media.upload", "uploads", saved.url, { size: saved.size, mime: saved.mime });
    sendJson(res, 201, { ok: true, file: saved });
  }

  const MEDIA_KINDS = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
    ".pdf": "application/pdf",
  };

  function adminMediaList(req, res) {
    let names = [];
    try {
      names = fs.readdirSync(UPLOAD_DIR);
    } catch {
      names = [];
    }
    const files = [];
    let totalSize = 0;
    for (const name of names) {
      const ext = path.extname(name).toLowerCase();
      const mime = MEDIA_KINDS[ext];
      if (!mime) continue;
      let stat;
      try {
        stat = fs.statSync(path.join(UPLOAD_DIR, name));
      } catch {
        continue;
      }
      if (!stat.isFile()) continue;
      totalSize += stat.size;
      files.push({
        name,
        url: `/uploads/${name}`,
        mime,
        kind: mime === "application/pdf" ? "document" : "image",
        size: stat.size,
        modifiedAt: stat.mtime.toISOString(),
      });
    }
    files.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
    sendJson(res, 200, {
      ok: true,
      files: files.slice(0, 200),
      totals: { count: files.length, size: totalSize },
    });
  }

  function adminSessionsList(req, res, session) {
    const rows = db
      .prepare(
        `SELECT id, ip, user_agent, created_at, last_seen, expires_at
         FROM sessions WHERE user_id = ? AND expires_at > ?
         ORDER BY last_seen DESC`
      )
      .all(session.user_id, dbLayer.nowIso());
    sendJson(res, 200, {
      ok: true,
      currentSessionId: session.session_id,
      idleMinutes: envInfo.adminIdleMinutes,
      sessions: rows.map((r) => ({
        id: r.id,
        ip: r.ip || "",
        userAgent: r.user_agent || "",
        createdAt: r.created_at,
        lastSeen: r.last_seen,
        expiresAt: r.expires_at,
        current: r.id === session.session_id,
      })),
    });
  }

  function adminBackupInfo(req, res) {
    const dbFile = envInfo.dbPath;
    let dbSize = 0;
    let walPresent = false;
    try {
      dbSize = fs.statSync(dbFile).size;
      walPresent = fs.existsSync(dbFile + "-wal");
    } catch {
      dbSize = 0;
    }
    let uploadCount = 0;
    let uploadSize = 0;
    try {
      for (const name of fs.readdirSync(UPLOAD_DIR)) {
        const stat = fs.statSync(path.join(UPLOAD_DIR, name));
        if (stat.isFile()) {
          uploadCount += 1;
          uploadSize += stat.size;
        }
      }
    } catch {
      uploadCount = 0;
    }
    const lastAudit = db.prepare("SELECT MAX(created_at) AS t FROM audit_logs").get();
    const lastBackup = db
      .prepare("SELECT MAX(created_at) AS t FROM audit_logs WHERE action LIKE 'backup%'")
      .get();
    sendJson(res, 200, {
      ok: true,
      backup: {
        database: {
          file: path.basename(dbFile),
          size: dbSize,
          journal: walPresent ? "WAL present" : "checkpointed",
        },
        uploads: { directory: "server/uploads", count: uploadCount, size: uploadSize },
        audit: { lastEntry: (lastAudit && lastAudit.t) || null, lastBackup: (lastBackup && lastBackup.t) || null },
        paths: { data: "server/data", uploads: "server/uploads", env: ".env" },
        note:
          "Stop the server, then copy server/data and server/uploads to your backup location. " +
          "The .env file holds secrets and should be backed up separately and never committed.",
      },
    });
  }

  function adminStatus(req, res) {
    const dbFile = envInfo.dbPath;
    const count = (sql, ...args) => db.prepare(sql).get(...args).c;
    const fileSize = (file) => {
      try {
        return fs.statSync(file).size;
      } catch {
        return 0;
      }
    };
    let uploadCount = 0;
    let uploadSize = 0;
    try {
      for (const name of fs.readdirSync(UPLOAD_DIR)) {
        const stat = fs.statSync(path.join(UPLOAD_DIR, name));
        if (stat.isFile()) {
          uploadCount += 1;
          uploadSize += stat.size;
        }
      }
    } catch {
      uploadCount = 0;
    }
    const lastAudit = db
      .prepare("SELECT action, entity, created_at FROM audit_logs ORDER BY id DESC LIMIT 1")
      .get();
    sendJson(res, 200, {
      ok: true,
      status: {
        runtime: {
          node: process.version,
          platform: process.platform,
          arch: process.arch,
          uptimeSeconds: Math.round(process.uptime()),
          memoryRss: process.memoryUsage().rss,
        },
        database: {
          file: path.basename(dbFile),
          size: fileSize(dbFile),
          walSize: fileSize(dbFile + "-wal"),
        },
        uploads: { count: uploadCount, size: uploadSize },
        content: {
          projects: count("SELECT COUNT(*) AS c FROM projects"),
          publishedProjects: count("SELECT COUNT(*) AS c FROM projects WHERE enabled = 1"),
          skills: count("SELECT COUNT(*) AS c FROM skills"),
          services: count("SELECT COUNT(*) AS c FROM services"),
          certificates: count("SELECT COUNT(*) AS c FROM certificates"),
        },
        inbox: {
          newInquiries: count("SELECT COUNT(*) AS c FROM inquiries WHERE status = 'new'"),
          newMessages: count("SELECT COUNT(*) AS c FROM contact_messages WHERE status = 'new'"),
        },
        config: {
          origin: envInfo.appOrigin,
          secureCookie: envInfo.secureCookie,
          emailNotifications: envInfo.notify.enabled,
          trustProxy: envInfo.trustProxy,
        },
        maintenance: dbLayer.getSetting(db, "site.maintenance", "0") === "1",
        lastAudit: lastAudit
          ? { action: lastAudit.action, entity: lastAudit.entity, at: lastAudit.created_at }
          : null,
        serverTime: dbLayer.nowIso(),
      },
    });
  }

  function adminBackupDownload(req, res, session) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "shaheer-backup-"));
    const file = path.join(dir, "portfolio.db");
    try {
      db.exec(`VACUUM INTO '${file.replace(/'/g, "''").replace(/\\/g, "/")}'`);
    } catch {
      fs.rmSync(dir, { recursive: true, force: true });
      throw new HttpError(500, "Could not create a database snapshot.");
    }
    auditAdmin(req, session, "backup.download", "database", "", {
      bytes: fs.statSync(file).size,
    });
    res.on("close", () => fs.rmSync(dir, { recursive: true, force: true }));
    const name = `portfolio-backup-${dbLayer.nowIso().slice(0, 10)}.db`;
    if (!serveFile(req, res, file, { attachment: name, cache: "no-store" })) {
      fs.rmSync(dir, { recursive: true, force: true });
      throw new HttpError(500, "Snapshot is not readable.");
    }
  }

  function adminContentExport(req, res, session) {
    auditAdmin(req, session, "backup.export", "content", "", {});
    const name = `portfolio-content-${dbLayer.nowIso().slice(0, 10)}.json`;
    sendJson(
      res,
      200,
      { exportedAt: dbLayer.nowIso(), source: "database", content: dbLayer.readContent(db) },
      { "Content-Disposition": `attachment; filename="${name}"` }
    );
  }

  /* --------------------------- admin dispatcher --------------------------- */

  async function handleAdminApi(req, res, url) {
    const pathname = url.pathname;
    const method = req.method;

    if (pathname === "/api/admin/login" && method === "POST") return adminLogin(req, res);
    if (pathname === "/api/admin/session" && method === "GET") {
      const session = requireSession(req, res);
      if (!session) return;
      sendJson(res, 200, {
        ok: true,
        user: { email: session.email, mfaEnabled: !!session.mfa_enabled },
        csrfToken: session.csrf_token,
      });
      return;
    }

    const session = requireSession(req, res);
    if (!session) return;

    if (method !== "GET" && method !== "HEAD") {
      if (!sec.originAllowed(req, expectedOrigin(req))) throw new HttpError(403, "Request origin is not allowed.");
      if (!requireCsrf(req, res, session)) return;
    }

    if (pathname === "/api/admin/logout" && method === "POST") return adminLogout(req, res, session);
    if (pathname === "/api/admin/overview" && method === "GET") return adminOverview(req, res);
    if (pathname === "/api/admin/meta" && method === "GET") return adminMeta(req, res);
    if (pathname === "/api/admin/audit" && method === "GET") return adminAuditList(req, res, url);
    if (pathname === "/api/admin/security" && method === "GET") return adminSecuritySummary(req, res, session);

    if (pathname === "/api/admin/profile") {
      if (method === "GET") return adminProfileGet(req, res);
      if (method === "PUT") return adminProfileUpdate(req, res, session);
    }

    if (pathname === "/api/admin/settings") {
      if (method === "GET") return adminSettingsGet(req, res);
      if (method === "PUT") return adminSettingsUpdate(req, res, session);
    }

    if (pathname === "/api/admin/inquiries" && method === "GET") return listInquiries(req, res, url);
    let match = pathname.match(/^\/api\/admin\/inquiries\/(\d+)$/);
    if (match) {
      const id = Number(match[1]);
      if (method === "GET") return inquiryDetail(req, res, id);
      if (method === "PATCH") return inquiryUpdate(req, res, session, id);
      if (method === "DELETE") return inquiryDelete(req, res, session, id);
    }

    if (pathname === "/api/admin/messages" && method === "GET") return listMessages(req, res, url);
    match = pathname.match(/^\/api\/admin\/messages\/(\d+)$/);
    if (match) {
      const id = Number(match[1]);
      if (method === "GET") return messageDetail(req, res, id);
      if (method === "PATCH") return messageUpdate(req, res, session, id);
      if (method === "DELETE") return messageDelete(req, res, session, id);
    }

    if (pathname === "/api/admin/media" && method === "GET") return adminMediaList(req, res);
    if (pathname === "/api/admin/launch-readiness" && method === "GET") return adminLaunchReadiness(req, res);
    if (pathname === "/api/admin/media" && method === "POST") return adminMediaUpload(req, res, session);
    if (pathname === "/api/admin/sessions" && method === "GET") return adminSessionsList(req, res, session);
    if (pathname === "/api/admin/backup" && method === "GET") return adminBackupInfo(req, res);
    if (pathname === "/api/admin/backup/database" && method === "GET") {
      return adminBackupDownload(req, res, session);
    }
    if (pathname === "/api/admin/backup/content" && method === "GET") {
      return adminContentExport(req, res, session);
    }
    if (pathname === "/api/admin/status" && method === "GET") return adminStatus(req, res);

    if (pathname === "/api/admin/account/password" && method === "POST") {
      return adminPasswordChange(req, res, session);
    }
    if (pathname === "/api/admin/account/mfa/setup" && method === "POST") return adminMfaSetup(req, res, session);
    if (pathname === "/api/admin/account/mfa/enable" && method === "POST") return adminMfaEnable(req, res, session);
    if (pathname === "/api/admin/account/mfa/disable" && method === "POST") return adminMfaDisable(req, res, session);
    if (pathname === "/api/admin/sessions/revoke-all" && method === "POST") return adminSessionsRevoke(req, res, session);

    match = pathname.match(/^\/api\/admin\/(skills|services|projects|certificates|experience|education)(?:\/(\d+))?$/);
    if (match) {
      const name = match[1];
      const id = match[2] ? Number(match[2]) : null;
      if (!id && method === "GET") return resourceList(req, res, name, url);
      if (!id && method === "POST") return resourceCreate(req, res, session, name);
      if (id && method === "PUT") return resourceUpdate(req, res, session, name, id);
      if (id && method === "DELETE") return resourceDelete(req, res, session, name, id);
    }

    throw new HttpError(404, "Admin API route not found.");
  }

  /* ------------------------------ static ------------------------------ */

  function maintenancePage(message) {
    const safeMessage = String(message || "The portfolio is being updated. Please check back shortly.")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Updating — Muhammad Shaheer</title>
<style>
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#080D1B;color:#F4F7FF;
       font-family:system-ui,-apple-system,"Segoe UI",sans-serif;padding:24px;text-align:center}
  .card{max-width:480px;border:1px solid rgba(167,179,202,.2);border-radius:20px;padding:40px 32px;
        background:linear-gradient(160deg,rgba(20,33,61,.9),rgba(8,13,27,.95));box-shadow:0 30px 80px rgba(0,0,0,.5)}
  .mono{display:inline-grid;place-items:center;width:56px;height:56px;border-radius:16px;margin-bottom:18px;
        background:linear-gradient(135deg,#4263EB,#8B5CF6);font-weight:700;letter-spacing:.05em}
  h1{font-size:1.5rem;margin:0 0 10px}
  p{color:#A7B3CA;line-height:1.7;margin:0}
</style></head><body><main class="card"><div class="mono">MS</div>
<h1>Portfolio update in progress</h1><p>${safeMessage}</p></main></body></html>`;
  }

  function handleAdminStatic(req, res, pathname) {
    if (pathname === "/admin" || pathname === "/admin/") {
      const file = path.join(ADMIN_DIR, "index.html");
      if (!fs.existsSync(file)) {
        sendHtml(
          res,
          503,
          "<!DOCTYPE html><meta charset=utf-8><title>Admin UI missing</title><p>Admin interface is not installed yet.</p>",
          adminCacheHeaders
        );
        return;
      }
      serveFile(req, res, file, { cache: "no-cache" });
      return;
    }
    const rel = pathname.replace(/^\/admin\/?/, "");
    if (!rel || rel.includes("..")) return notFound(res, req);
    const file = path.resolve(ADMIN_DIR, rel);
    if (!file.startsWith(ADMIN_DIR + path.sep)) return notFound(res, req);
    const ext = path.extname(file).toLowerCase();
    const allowed = [".css", ".js", ".svg", ".png", ".webp", ".ico", ".woff2", ".html"];
    if (!allowed.includes(ext)) return notFound(res, req);
    if (!serveFile(req, res, file, { cache: [".html", ".js", ".css"].includes(ext) ? "no-cache" : "public, max-age=300" })) {
      notFound(res, req);
    }
  }

  function handleStatic(req, res, pathname) {
    let decoded;
    try {
      decoded = decodeURIComponent(pathname);
    } catch {
      return notFound(res, req);
    }
    if (decoded.includes("\0")) return notFound(res, req);
    if (/(^|[\/\\])\.\.([\/\\]|$)/.test(decoded)) return notFound(res, req);
    const rel = decoded.replace(/^\/+/, "");
    const first = rel.split("/")[0];
    if (first === "server" || first === "data" || first.startsWith(".")) return notFound(res, req);
    if (/^\.env/i.test(rel) || /(^|\/)\.env/i.test(rel)) return notFound(res, req);

    if (decoded === "/" || decoded === "") {
      return serveFile(req, res, path.join(ROOT, "index.html"), { cache: "no-cache" }) || notFound(res, req);
    }

    if (decoded.startsWith("/uploads/")) {
      const name = path.basename(decoded);
      if (!/^[A-Za-z0-9._-]+$/.test(name)) return notFound(res, req);
      const file = path.join(UPLOAD_DIR, name);
      if (!file.startsWith(UPLOAD_DIR + path.sep)) return notFound(res, req);
      if (!serveFile(req, res, file, { cache: "public, max-age=86400" })) notFound(res, req);
      return;
    }

    const file = path.resolve(ROOT, rel);
    if (!file.startsWith(ROOT + path.sep)) return notFound(res, req);
    const ext = path.extname(file).toLowerCase();
    if (!MIME[ext]) return notFound(res, req);
    const cache = ext === ".html" ? "no-cache" : "public, max-age=3600, must-revalidate";
    if (!serveFile(req, res, file, { cache })) notFound(res, req);
  }

  /* ------------------------------- router ------------------------------- */

  const server = http.createServer(async (req, res) => {
    res.setHeader("X-Powered-By", "");
    res.removeHeader("X-Powered-By");
    if (envInfo.secureCookie) {
      res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    }
    let url;
    try {
      url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    } catch {
      return sendJson(res, 400, { ok: false, error: "Bad request URL." });
    }
    const pathname = url.pathname;

    try {
      if (pathname === "/api/health") {
        db.prepare("SELECT 1 AS ok").get();
        return sendJson(res, 200, { ok: true, status: "healthy", time: dbLayer.nowIso() });
      }
      if (pathname.startsWith("/api/admin")) {
        if (!["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD"].includes(req.method)) {
          return sendJson(res, 405, { ok: false, error: "Method not allowed." }, { Allow: "GET, POST, PUT, PATCH, DELETE" });
        }
        return await handleAdminApi(req, res, url);
      }
      if (pathname === "/api/content" && req.method === "GET") return handleContent(req, res);
      if (pathname === "/api/inquiries" && req.method === "POST") return await handleInquiry(req, res);
      if (pathname === "/api/contact" && req.method === "POST") return await handleContact(req, res);
      if (pathname.startsWith("/api/")) return sendJson(res, 404, { ok: false, error: "API route not found." });

      if (!["GET", "HEAD"].includes(req.method)) {
        return sendJson(res, 405, { ok: false, error: "Method not allowed." }, { Allow: "GET, HEAD" });
      }

      if (pathname === "/admin" || pathname.startsWith("/admin/")) {
        return handleAdminStatic(req, res, pathname);
      }

      const maintenance = dbLayer.getSetting(db, "site.maintenance", "0") === "1";
      const isPage =
        pathname === "/" || pathname.endsWith(".html") || !path.extname(pathname);
      const acceptsHtml = String(req.headers.accept || "").includes("text/html");
      if (maintenance && isPage && acceptsHtml) {
        return sendHtml(res, 503, maintenancePage(dbLayer.getSetting(db, "site.maintenance_message", "")), {
          robots: "noindex, nofollow",
        });
      }

      return handleStatic(req, res, pathname);
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }
      const status = error instanceof HttpError ? error.status : 500;
      if (status >= 500) console.error("[server]", error);
      sendJson(
        res,
        status,
        {
          ok: false,
          error: status >= 500 ? "Something went wrong on the server." : error.message,
          ...(error instanceof HttpError ? error.extra : {}),
        },
        status === 429 ? {} : {}
      );
    }
  });

  server.on("clientError", (err, socket) => {
    if (socket.writable) socket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
  });

  const cleaner = setInterval(() => {
    try {
      db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(dbLayer.nowIso());
    } catch (error) {
      console.warn("[server] session cleanup failed:", error.message);
    }
  }, 60 * 60 * 1000);
  cleaner.unref();

  let closed = false;
  function close() {
    if (closed) return Promise.resolve();
    closed = true;
    clearInterval(cleaner);
    return new Promise((resolve) => {
      server.close(() => {
        try {
          db.close();
        } catch {
          /* ignore */
        }
        resolve();
      });
    });
  }

  return {
    server,
    db,
    config,
    close,
    seeded,
    startBanner,
    port: envInfo.port,
    host: envInfo.host,
    secureCookie: envInfo.secureCookie,
    dbPath: envInfo.dbPath,
  };
}

module.exports = { buildServer, HttpError };
