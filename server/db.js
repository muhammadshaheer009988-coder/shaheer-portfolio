/* ============================================================
   MUHAMMAD SHAHEER — SQLite database layer
   Uses Node's built-in node:sqlite (Node 22.5+). No dependencies.
   On first run the database is seeded from assets/js/config.js.
   After that, the admin dashboard is the source of truth.
   ============================================================ */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DatabaseSync } = require("node:sqlite");

const nowIso = () => new Date().toISOString();

const SCHEMA = `
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  name TEXT NOT NULL DEFAULT '',
  monogram TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  photo TEXT NOT NULL DEFAULT '',
  cv TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  availability TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS skills (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  category TEXT NOT NULL,
  name TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'code',
  description TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  learning INTEGER NOT NULL DEFAULT 0,
  experience TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(category, name)
);

CREATE TABLE IF NOT EXISTS services (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT NOT NULL DEFAULT 'code',
  title TEXT NOT NULL,
  text TEXT NOT NULL DEFAULT '',
  features TEXT NOT NULL DEFAULT '[]',
  stack TEXT NOT NULL DEFAULT '[]',
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'other',
  description TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  challenge TEXT NOT NULL DEFAULT '',
  approach TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  lessons TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  gallery TEXT NOT NULL DEFAULT '[]',
  stack TEXT NOT NULL DEFAULT '[]',
  features TEXT NOT NULL DEFAULT '[]',
  live_url TEXT NOT NULL DEFAULT '',
  github_url TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS certificates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  issuer TEXT NOT NULL DEFAULT '',
  issue_date TEXT NOT NULL DEFAULT '',
  credential_id TEXT NOT NULL DEFAULT '',
  verify_url TEXT NOT NULL DEFAULT '',
  image TEXT NOT NULL DEFAULT '',
  file TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS experience (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  role TEXT NOT NULL,
  company TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  period TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS education (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  degree TEXT NOT NULL,
  institution TEXT NOT NULL DEFAULT '',
  period TEXT NOT NULL DEFAULT '',
  summary TEXT NOT NULL DEFAULT '',
  enabled INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  country TEXT NOT NULL DEFAULT '',
  project_type TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  reference_url TEXT NOT NULL DEFAULT '',
  features TEXT NOT NULL DEFAULT '[]',
  frontend TEXT NOT NULL DEFAULT '',
  backend TEXT NOT NULL DEFAULT '',
  auth TEXT NOT NULL DEFAULT '',
  database_choice TEXT NOT NULL DEFAULT '',
  admin_panel TEXT NOT NULL DEFAULT '',
  payment TEXT NOT NULL DEFAULT '',
  design TEXT NOT NULL DEFAULT '',
  budget TEXT NOT NULL DEFAULT '',
  timeline TEXT NOT NULL DEFAULT '',
  extra TEXT NOT NULL DEFAULT '',
  consent INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new',
  notes TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT 'brief',
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  budget TEXT NOT NULL DEFAULT '',
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  notes TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  mfa_secret TEXT NOT NULL DEFAULT '',
  mfa_pending_secret TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_login_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_token TEXT NOT NULL,
  user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  ip TEXT NOT NULL DEFAULT '',
  user_agent TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_email TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  entity TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  details TEXT NOT NULL DEFAULT '',
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS auth_throttle (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  failures INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_skills_category ON skills(category, sort_order);
CREATE INDEX IF NOT EXISTS idx_projects_enabled ON projects(enabled, sort_order);
CREATE INDEX IF NOT EXISTS idx_services_enabled ON services(enabled, sort_order);
CREATE INDEX IF NOT EXISTS idx_inquiries_status ON inquiries(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_messages_status ON contact_messages(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_expiry ON sessions(expires_at);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
`;

const DEFAULT_SETTINGS = [
  "site.title",
  "site.seo_title",
  "site.seo_description",
  "site.seo_keywords",
  "site.og_image",
  "site.availability",
  "site.maintenance",
  "site.maintenance_message",
  "site.profile_visibility",
  "site.hero_headline",
  "site.hero_text",
  "site.footer_text",
  "site.about_text",
  "site.footer_tagline",
  "site.footer_note",
  "site.contact_intro",
  "site.show_skills",
  "site.show_services",
  "site.show_projects",
  "site.show_process",
  "site.show_strengths",
  "site.show_certificates",
  "site.show_brief",
  "contact.email",
  "contact.phone",
  "socials.github",
  "socials.linkedin",
  "socials.facebook",
  "socials.whatsapp",
  "socials.twitter",
];

function buildSeedSettings(config) {
  const I = config.identity || {};
  const S = config.socials || {};
  const SITE = config.site || {};
  const C = config.contact || {};
  const SEO = config.seo || {};
  const settings = {
    "site.title": I.name || "Muhammad Shaheer",
    "site.seo_title": SEO.title || `${I.name || "Muhammad Shaheer"} — ${I.title || "Full Stack Web Developer"}`,
    "site.seo_description": SEO.description || I.description || "",
    "site.seo_keywords": JSON.stringify(SEO.keywords || []),
    "site.og_image": SEO.ogImage || "assets/img/hero-v3.jpg",
    "site.availability": I.availability || "",
    "site.maintenance": "0",
    "site.maintenance_message": "The portfolio is being updated. Please check back shortly.",
    "site.profile_visibility": "public",
    "site.hero_headline": I.heroHeadline || "",
    "site.hero_text": I.heroText || "",
    "site.footer_text": "",
    "site.about_text": "",
    "site.footer_tagline": "",
    "site.footer_note": "",
    "site.contact_intro": "",
    "site.show_skills": "1",
    "site.show_services": "1",
    "site.show_projects": "1",
    "site.show_process": "1",
    "site.show_strengths": "1",
    "site.show_certificates": "1",
    "site.show_brief": "1",
    "site.process": JSON.stringify(config.process || []),
    "site.strengths": JSON.stringify(config.strengths || []),
    "contact.email": I.email || C.email || "",
    "contact.phone": I.phone || C.phone || "",
    "socials.github": S.github || "",
    "socials.linkedin": S.linkedin || "",
    "socials.facebook": S.facebook || "",
    "socials.whatsapp": S.whatsapp || "",
    "socials.twitter": S.twitter || "",
    "skill_categories": JSON.stringify(config.skillCategories || []),
    "project_categories": JSON.stringify(config.projectCategories || []),
    "brief_options": JSON.stringify({
      projectTypes: (config.brief && config.brief.projectTypes) || [],
      budgets: (config.brief && config.brief.budgets) || [],
      timelines: (config.brief && config.brief.timelines) || [],
      features: (config.brief && config.brief.features) || [],
      contactCategories: (config.contact && config.contact.categories) || [],
    }),
  };
  return settings;
}

function setSetting(db, key, value, ts) {
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  ).run(key, String(value == null ? "" : value), ts);
}

function getSetting(db, key, fallback = "") {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(key);
  return row ? row.value : fallback;
}

function parseJson(value, fallback) {
  try {
    const parsed = JSON.parse(value);
    return parsed == null ? fallback : parsed;
  } catch {
    return fallback;
  }
}

function seedDatabase(db, config) {
  const ts = nowIso();
  const seeded = db.prepare("SELECT COUNT(*) AS c FROM settings").get().c > 0;
  if (seeded) {
    const ensure = db.prepare(
      "INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, ?)"
    );
    ensure.run("site.process", JSON.stringify(config.process || []), ts);
    ensure.run("site.strengths", JSON.stringify(config.strengths || []), ts);
    for (const key of [
      "site.about_text",
      "site.footer_tagline",
      "site.footer_note",
      "site.contact_intro",
      "site.show_skills",
      "site.show_services",
      "site.show_projects",
      "site.show_process",
      "site.show_strengths",
      "site.show_certificates",
      "site.show_brief",
    ]) ensure.run(key, key.startsWith("site.show_") ? "1" : "", ts);
    return false;
  }

  const settings = buildSeedSettings(config);
  const insertSetting = db.prepare(
    "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)"
  );
  for (const [key, value] of Object.entries(settings)) insertSetting.run(key, value, ts);

  const I = config.identity || {};
  db.prepare(
    `INSERT INTO profile
       (id, name, monogram, title, tagline, description, photo, cv, location, availability, email, phone, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    I.name || "",
    I.monogram || "",
    I.title || "",
    I.tagline || "",
    I.description || "",
    I.photo || "",
    I.cv || "",
    I.location || "",
    I.availability || "",
    I.email || (config.contact && config.contact.email) || "",
    I.phone || (config.contact && config.contact.phone) || "",
    ts
  );

  const skills = config.skills || {};
  const insertSkill = db.prepare(
    `INSERT INTO skills (category, name, icon, description, enabled, learning, experience, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const [category, list] of Object.entries(skills)) {
    (Array.isArray(list) ? list : []).forEach((skill, i) => {
      insertSkill.run(
        category,
        String(skill.name || "").trim(),
        skill.icon || "code",
        skill.description || "",
        skill.enabled === false ? 0 : 1,
        skill.learning ? 1 : 0,
        skill.experience || "",
        i,
        ts,
        ts
      );
    });
  }

  const insertService = db.prepare(
    `INSERT INTO services (slug, icon, title, text, features, stack, enabled, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  );
  (config.services || []).forEach((svc, i) => {
    insertService.run(
      svc.slug || `service-${i + 1}`,
      svc.icon || "code",
      svc.title || `Service ${i + 1}`,
      svc.text || "",
      JSON.stringify(svc.features || []),
      JSON.stringify(svc.stack || []),
      i,
      ts,
      ts
    );
  });

  const insertProject = db.prepare(
    `INSERT INTO projects
       (slug, title, category, description, detail, challenge, approach, outcome, lessons, role, image, gallery, stack, features,
        live_url, github_url, featured, enabled, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  (config.projects || []).forEach((p, i) => {
    insertProject.run(
      p.slug || `project-${i + 1}`,
      p.title || `Project ${i + 1}`,
      p.category || "other",
      p.description || "",
      p.detail || "",
      p.challenge || "",
      p.approach || "",
      p.outcome || "",
      p.lessons || "",
      p.role || "",
      p.image || "",
      JSON.stringify(p.gallery || []),
      JSON.stringify(p.stack || []),
      JSON.stringify(p.features || []),
      p.liveUrl || "",
      p.githubUrl || "",
      p.featured ? 1 : 0,
      1,
      i,
      ts,
      ts
    );
  });

  const insertCert = db.prepare(
    `INSERT INTO certificates (title, issuer, issue_date, credential_id, verify_url, image, file, enabled, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  );
  (config.certificates || []).forEach((c, i) => {
    insertCert.run(
      c.title || "Certificate",
      c.issuer || "",
      c.date || c.issueDate || "",
      c.credentialId || "",
      c.verifyUrl || "",
      c.image || "",
      c.file || "",
      i,
      ts,
      ts
    );
  });

  const insertExp = db.prepare(
    `INSERT INTO experience (role, company, location, period, summary, enabled, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?)`
  );
  (config.experience || []).forEach((e, i) => {
    insertExp.run(e.role || "Role", e.company || "", e.location || "", e.period || "", e.summary || "", i, ts, ts);
  });

  const insertEdu = db.prepare(
    `INSERT INTO education (degree, institution, period, summary, enabled, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, 1, ?, ?, ?)`
  );
  (config.education || []).forEach((e, i) => {
    insertEdu.run(e.degree || "Degree", e.institution || "", e.period || "", e.summary || "", i, ts, ts);
  });

  return true;
}

function openDatabase(file) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA);
  const adminColumns = db.prepare("PRAGMA table_info(admin_users)").all().map((c) => c.name);
  if (!adminColumns.includes("mfa_pending_secret")) {
    db.exec("ALTER TABLE admin_users ADD COLUMN mfa_pending_secret TEXT NOT NULL DEFAULT ''");
  }
  if (!adminColumns.includes("last_totp_step")) {
    db.exec("ALTER TABLE admin_users ADD COLUMN last_totp_step INTEGER NOT NULL DEFAULT 0");
  }
  const projectColumns = db.prepare("PRAGMA table_info(projects)").all().map((c) => c.name);
  for (const column of ["role", "approach", "lessons"]) {
    if (!projectColumns.includes(column)) {
      db.exec(`ALTER TABLE projects ADD COLUMN ${column} TEXT NOT NULL DEFAULT ''`);
    }
  }
  db.exec("PRAGMA user_version = 1;");
  return db;
}

/* ------------------------- content serializer ------------------------- */

function readContent(db) {
  const settingsRows = db.prepare("SELECT key, value FROM settings").all();
  const settings = Object.fromEntries(settingsRows.map((r) => [r.key, r.value]));
  const profile = db.prepare("SELECT * FROM profile WHERE id = 1").get() || {};

  const skills = db
    .prepare("SELECT * FROM skills ORDER BY category, sort_order, name")
    .all()
    .map((s) => ({
      id: s.id,
      categoryKey: s.category,
      category: s.category,
      name: s.name,
      icon: s.icon,
      description: s.description,
      enabled: !!s.enabled,
      learning: !!s.learning,
      experience: s.experience,
    }));

  const services = db
    .prepare("SELECT * FROM services ORDER BY sort_order, id")
    .all()
    .map((s) => ({
      id: s.id,
      slug: s.slug,
      icon: s.icon,
      title: s.title,
      text: s.text,
      features: parseJson(s.features, []),
      stack: parseJson(s.stack, []),
      enabled: !!s.enabled,
    }));

  const projects = db
    .prepare("SELECT * FROM projects ORDER BY sort_order, id")
    .all()
    .map((p) => ({
      id: p.id,
      slug: p.slug,
      title: p.title,
      category: p.category,
      description: p.description,
      detail: p.detail,
      challenge: p.challenge,
      approach: p.approach,
      outcome: p.outcome,
      lessons: p.lessons,
      role: p.role,
      image: p.image,
      gallery: parseJson(p.gallery, []),
      stack: parseJson(p.stack, []),
      features: parseJson(p.features, []),
      liveUrl: p.live_url,
      githubUrl: p.github_url,
      featured: !!p.featured,
      enabled: !!p.enabled,
    }));

  const certificates = db
    .prepare("SELECT * FROM certificates ORDER BY sort_order, id")
    .all()
    .map((c) => ({
      id: c.id,
      title: c.title,
      issuer: c.issuer,
      date: c.issue_date,
      credentialId: c.credential_id,
      verifyUrl: c.verify_url,
      image: c.image,
      file: c.file,
      enabled: !!c.enabled,
    }));

  const experience = db
    .prepare("SELECT * FROM experience ORDER BY sort_order, id")
    .all()
    .map((e) => ({
      id: e.id,
      role: e.role,
      company: e.company,
      location: e.location,
      period: e.period,
      summary: e.summary,
      enabled: !!e.enabled,
    }));

  const education = db
    .prepare("SELECT * FROM education ORDER BY sort_order, id")
    .all()
    .map((e) => ({
      id: e.id,
      degree: e.degree,
      institution: e.institution,
      period: e.period,
      summary: e.summary,
      enabled: !!e.enabled,
    }));

  return {
    profile: {
      id: profile.id,
      name: profile.name,
      monogram: profile.monogram,
      title: profile.title,
      tagline: profile.tagline,
      description: profile.description,
      photo: profile.photo,
      cv: profile.cv,
      location: profile.location,
      availability: profile.availability,
      email: profile.email,
      phone: profile.phone,
    },
    settings: {
      siteTitle: settings["site.title"] || "",
      seoTitle: settings["site.seo_title"] || "",
      seoDescription: settings["site.seo_description"] || "",
      seoKeywords: parseJson(settings["site.seo_keywords"], []),
      ogImage: settings["site.og_image"] || "",
      availability: settings["site.availability"] || "",
      heroHeadline: settings["site.hero_headline"] || "",
      heroText: settings["site.hero_text"] || "",
      footerText: settings["site.footer_text"] || "",
      aboutText: settings["site.about_text"] || "",
      footerTagline: settings["site.footer_tagline"] || "",
      footerNote: settings["site.footer_note"] || "",
      contactIntro: settings["site.contact_intro"] || "",
      showSections: {
        skills: settings["site.show_skills"] !== "0",
        services: settings["site.show_services"] !== "0",
        projects: settings["site.show_projects"] !== "0",
        process: settings["site.show_process"] !== "0",
        strengths: settings["site.show_strengths"] !== "0",
        certificates: settings["site.show_certificates"] !== "0",
        brief: settings["site.show_brief"] !== "0",
      },
      maintenance: settings["site.maintenance"] === "1",
      maintenanceMessage: settings["site.maintenance_message"] || "",
      profileVisibility: settings["site.profile_visibility"] || "public",
      themeDefault: settings["site.theme_default"] === "light" ? "light" : "dark",
      socials: {
        github: settings["socials.github"] || "",
        linkedin: settings["socials.linkedin"] || "",
        facebook: settings["socials.facebook"] || "",
        whatsapp: settings["socials.whatsapp"] || "",
        twitter: settings["socials.twitter"] || "",
      },
      email: settings["contact.email"] || "",
      phone: settings["contact.phone"] || "",
      responseTime: settings["contact.response_time"] || "",
      skillCategories: parseJson(settings["skill_categories"], []),
      projectCategories: parseJson(settings["project_categories"], []),
      process: parseJson(settings["site.process"], []),
      strengths: parseJson(settings["site.strengths"], []),
    },
    skills,
    services,
    projects,
    certificates,
    experience,
    education,
  };
}

/* ----------------------------- audit log ----------------------------- */

function audit(db, actorEmail, action, entity, entityId, details, ip) {
  db.prepare(
    `INSERT INTO audit_logs (actor_email, action, entity, entity_id, details, ip, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    actorEmail || "",
    action,
    entity || "",
    entityId == null ? "" : String(entityId),
    typeof details === "string" ? details : JSON.stringify(details || {}),
    ip || "",
    nowIso()
  );
}

function newReference(prefix) {
  const t = Date.now().toString(36).toUpperCase();
  const r = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${t}-${r}`;
}

module.exports = {
  openDatabase,
  seedDatabase,
  readContent,
  getSetting,
  setSetting,
  parseJson,
  audit,
  newReference,
  nowIso,
  DEFAULT_SETTINGS,
};
