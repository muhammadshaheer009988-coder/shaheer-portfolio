/* API test suite — runs against a throwaway SQLite database and synthetic admin.
   Usage: npm test  (from the server folder) or: node test/api.test.js */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const DB_PATH = path.join(__dirname, "..", "data", "test-api.db");
for (const file of [DB_PATH, DB_PATH + "-wal", DB_PATH + "-shm"]) {
  try {
    fs.rmSync(file);
  } catch {
    /* missing is fine */
  }
}

Object.assign(process.env, {
  DB_PATH,
  PORT: "0",
  ADMIN_EMAIL: "suite-admin@example.com",
  ADMIN_PASSWORD: "TestSuitePass123",
  FORM_ACCESS_KEY: "test-form-key",
  TRUST_PROXY: "1",
  NODE_ENV: "test",
});
delete process.env.APP_ORIGIN;
delete process.env.SECURE_COOKIE;
delete process.env.RESEND_API_KEY;
delete process.env.NOTIFY_EMAIL;
delete process.env.NOTIFY_FROM;

const { buildServer } = require("../app");

const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

let failures = 0;
let checks = 0;
function check(name, condition, detail = "") {
  checks += 1;
  if (condition) {
    console.log("PASS  " + name);
  } else {
    failures += 1;
    console.log("FAIL  " + name + (detail ? "  [" + detail + "]" : ""));
  }
}

function base32Decode(input) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const out = [];
  for (const ch of String(input).replace(/=+$/g, "").toUpperCase()) {
    const idx = alphabet.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function totpCode(secret) {
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buf.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac("sha1", base32Decode(secret)).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code = (hmac.readUInt32BE(offset) & 0x7fffffff) % 1000000;
  return String(code).padStart(6, "0");
}

const brief = (over = {}) => ({
  fullName: "Suite Client",
  email: "suite-client@example.com",
  description: "We need a complete e-commerce platform with payments and an admin panel.",
  consent: true,
  category: "Web Application",
  budget: "5000",
  timeline: "2 months",
  ...over,
});

const contactMsg = (over = {}) => ({
  name: "Suite Visitor",
  email: "suite-visitor@example.com",
  subject: "Project question",
  message: "Hello, I would like to discuss a new project with you soon.",
  accessKey: "test-form-key",
  ...over,
});

(async () => {
  const app = buildServer();
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const BASE = "http://127.0.0.1:" + app.server.address().port;

  let cookie = "";
  let csrf = "";
  let uploadedFile = "";

  async function api(method, route, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body !== undefined) headers["content-type"] = "application/json";
    if (["POST", "PUT", "PATCH", "DELETE"].includes(method) && !headers.origin) {
      headers.origin = options.origin || BASE;
    }
    headers["x-forwarded-for"] = options.ip || "10.10.0.1";
    if (options.cookie !== false && cookie && !headers.cookie) headers.cookie = cookie;
    const res = await fetch(BASE + route, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      redirect: "manual",
    });
    const setCookies = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    for (const line of setCookies) {
      const pair = line.split(";")[0];
      if (pair.startsWith("ms_admin_session=")) {
        cookie = pair.endsWith("=") ? "" : pair;
      }
    }
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* not json */
    }
    return { status: res.status, json, text, headers: res.headers };
  }

  const admin = (method, route, body) => {
    const options = { headers: { "x-csrf-token": csrf } };
    if (method !== "GET" && method !== "HEAD") options.body = body === undefined ? {} : body;
    return api(method, route, options);
  };

  try {
    /* ------------------------------ health + headers ------------------------------ */
    const health = await api("GET", "/api/health");
    check("health endpoint returns ok", health.status === 200 && health.json?.ok === true);

    const home = await api("GET", "/", { headers: { accept: "text/html" } });
    const csp = home.headers.get("content-security-policy") || "";
    check("CSP includes JSON-LD hash", /sha256-92uKF\/RwK4JsAg2FA1TI9bvgrfbOuphVq3v5K8XNVIQ=/.test(csp));
    check("security headers present", home.headers.get("x-content-type-options") === "nosniff");
    check("public page served", home.status === 200 && home.text.includes("Muhammad Shaheer"));

    /* ------------------------------ static protection ------------------------------ */
    const blocked = [
      "/server/app.js",
      "/server/db.js",
      "/.env",
      "/%2eenv",
      "/assets/%2e%2e/server/app.js",
      "/assets/..%5cserver%5capp.js",
      "/server/data/portfolio.db",
    ];
    for (const route of blocked) {
      const res = await api("GET", route, { cookie: false });
      check("blocks private path " + route, res.status === 404, "got " + res.status);
    }
    const methodGuard = await api("POST", "/", { body: {}, cookie: false });
    check("static POST rejected with 405", methodGuard.status === 405, "got " + methodGuard.status);

    /* ------------------------------ public content ------------------------------ */
    const content = await api("GET", "/api/content", { cookie: false });
    check("content API served from database", content.status === 200 && content.json?.source === "database");
    check("skills seeded", (content.json?.content?.skills?.length || 0) > 50);
    check("20 services seeded", (content.json?.content?.services?.length || 0) === 20);
    check(
      "skills carry no fabricated proficiency level",
      (content.json?.content?.skills || []).every((skill) => skill.level === undefined && skill.percentage === undefined)
    );
    check("hero copy served", typeof content.json?.settings?.heroHeadline === "string" && content.json.settings.heroHeadline.length > 5);

    /* ------------------------------ inquiry validation ------------------------------ */
    const noConsent = await api("POST", "/api/inquiries", { body: brief({ consent: false }), ip: "10.1.0.1", cookie: false });
    check("inquiry without consent rejected", noConsent.status === 422);
    const shortDesc = await api("POST", "/api/inquiries", { body: brief({ description: "too short" }), ip: "10.1.0.2", cookie: false });
    check("inquiry with short description rejected", shortDesc.status === 422);
    const honeypot = await api("POST", "/api/inquiries", { body: brief({ website: "spam.example" }), ip: "10.1.0.3", cookie: false });
    check("inquiry honeypot rejected", honeypot.status === 400);
    const evilOrigin = await api("POST", "/api/inquiries", {
      body: brief(),
      ip: "10.1.0.4",
      cookie: false,
      origin: "http://evil.example",
    });
    check("inquiry from foreign origin rejected", evilOrigin.status === 403);

    const validBrief = await api("POST", "/api/inquiries", { body: brief(), ip: "10.1.0.5", cookie: false });
    check(
      "valid inquiry stored with reference",
      validBrief.status === 201 && /^MS-/.test(validBrief.json?.reference || ""),
      "got " + validBrief.status
    );

    const limitIp = "10.1.9.9";
    let rateOk = 0;
    for (let i = 0; i < 5; i += 1) {
      const res = await api("POST", "/api/inquiries", {
        body: brief({ description: "Rate-limit probe brief number " + i + " with enough characters." }),
        ip: limitIp,
        cookie: false,
      });
      if (res.status === 201) rateOk += 1;
    }
    const rateBlocked = await api("POST", "/api/inquiries", { body: brief(), ip: limitIp, cookie: false });
    check("inquiry rate limiter allows 5 then blocks", rateOk === 5 && rateBlocked.status === 429, "allowed " + rateOk);

    /* ------------------------------ contact form ------------------------------ */
    const wrongKey = await api("POST", "/api/contact", { body: contactMsg({ accessKey: "nope" }), ip: "10.2.0.1", cookie: false });
    check("contact rejects wrong access key", wrongKey.status === 403);
    const badEmail = await api("POST", "/api/contact", { body: contactMsg({ email: "nope" }), ip: "10.2.0.2", cookie: false });
    check("contact rejects invalid email", badEmail.status === 422);
    const goodContact = await api("POST", "/api/contact", { body: contactMsg(), ip: "10.2.0.3", cookie: false });
    check(
      "contact message stored with reference",
      goodContact.status === 201 && /^MSG-/.test(goodContact.json?.reference || ""),
      "got " + goodContact.status
    );

    /* ------------------------------ authentication ------------------------------ */
    const anonSession = await api("GET", "/api/admin/session", { cookie: false, ip: "10.3.0.1" });
    check("session endpoint requires auth", anonSession.status === 401);

    const wrongLogin = await api("POST", "/api/admin/login", {
      body: { email: "suite-admin@example.com", password: "WrongPassword123" },
      ip: "10.3.0.2",
      cookie: false,
    });
    check("wrong password rejected", wrongLogin.status === 401);

    const login = await api("POST", "/api/admin/login", {
      body: { email: "suite-admin@example.com", password: "TestSuitePass123" },
      ip: "10.3.0.3",
      cookie: false,
    });
    csrf = login.json?.csrfToken || "";
    check("admin login succeeds", login.status === 200 && !!csrf && !!cookie);
    check("login returns synthetic admin user", login.json?.user?.email === "suite-admin@example.com");

    const session = await api("GET", "/api/admin/session", { ip: "10.3.0.3" });
    check("session cookie accepted", session.status === 200 && session.json?.csrfToken === csrf);

    const noCsrf = await api("PUT", "/api/admin/settings", { body: { siteTitle: "X" }, ip: "10.3.0.3" });
    check("state-changing request without CSRF rejected", noCsrf.status === 403);
    const badCsrf = await api("PUT", "/api/admin/settings", {
      body: { siteTitle: "X" },
      ip: "10.3.0.3",
      headers: { "x-csrf-token": "wrong-token" },
    });
    check("wrong CSRF token rejected", badCsrf.status === 403);

    const meta = await admin("GET", "/api/admin/meta");
    check("admin meta exposes categories", meta.status === 200 && Array.isArray(meta.json?.skillCategories) && meta.json.skillCategories.length > 0);
    const skillCategory = meta.json?.skillCategories?.[0]?.key || "frontend";

    /* ------------------------------ settings regression ------------------------------ */
    const relativeImage = await admin("PUT", "/api/admin/settings", { ogImage: "assets/img/hero-v3.jpg" });
    check("relative social image accepted", relativeImage.status === 200, "got " + relativeImage.status);
    const emptyImage = await admin("PUT", "/api/admin/settings", { ogImage: "" });
    check("empty optional social image accepted", emptyImage.status === 200, "got " + emptyImage.status);
    const badSocial = await admin("PUT", "/api/admin/settings", { github: "javascript:alert(1)" });
    check("unsafe social URL rejected", badSocial.status === 422);
    const savedResponseTime = await admin("PUT", "/api/admin/settings", { responseTime: "Within 24 hours" });
    const responseTimeContent = await api("GET", "/api/content", { cookie: false });
    check(
      "response time saved and served",
      savedResponseTime.status === 200 && responseTimeContent.json?.settings?.responseTime === "Within 24 hours"
    );

    const savedBlocks = await admin("PUT", "/api/admin/settings", {
      process: [
        { title: "Suite Step One", text: "Temporary process step." },
        { title: "Suite Step Two", text: "Second temporary step." },
      ],
      strengths: [{ title: "Suite Strength", text: "Temporary strength." }],
    });
    const blocksContent = await api("GET", "/api/content", { cookie: false });
    check(
      "process and strengths saved and served",
      savedBlocks.status === 200 &&
        blocksContent.json?.content?.process?.[0]?.title === "Suite Step One" &&
        blocksContent.json?.content?.strengths?.[0]?.title === "Suite Strength"
    );
    const blocksSettings = await admin("GET", "/api/admin/settings");
    check(
      "settings API returns content blocks",
      Array.isArray(blocksSettings.json?.settings?.process) && blocksSettings.json.settings.process.length === 2
    );
    const rejectedBlocks = await admin("PUT", "/api/admin/settings", { process: "not-a-list" });
    check("invalid content block list rejected", rejectedBlocks.status === 422);

    const savedCopy = await admin("PUT", "/api/admin/settings", {
      aboutText: "Suite about paragraph.",
      footerTagline: "Suite footer tagline.",
      footerNote: "Suite footer note.",
      contactIntro: "Suite contact intro.",
      showServices: false,
    });
    const copyContent = await api("GET", "/api/content", { cookie: false });
    check(
      "page copy and section toggles saved and served",
      savedCopy.status === 200 &&
        copyContent.json?.settings?.aboutText === "Suite about paragraph." &&
        copyContent.json?.settings?.footerTagline === "Suite footer tagline." &&
        copyContent.json?.settings?.showSections?.services === false,
      "got " + savedCopy.status
    );
    await admin("PUT", "/api/admin/settings", { showServices: true });

    const securityNoAuth = await api("GET", "/api/admin/security", { cookie: false, ip: "10.3.0.7" });
    check("security summary requires session", securityNoAuth.status === 401, "got " + securityNoAuth.status);
    const securitySummary = await admin("GET", "/api/admin/security");
    check(
      "security summary reports policy and events",
      securitySummary.status === 200 &&
        Number(securitySummary.json?.policy?.idleMinutes) >= 15 &&
        Array.isArray(securitySummary.json?.events),
      "got " + securitySummary.status
    );

    const lockEmail = "lockout-suite@example.com";
    let lockAttempt = null;
    for (let i = 0; i < 5; i += 1) {
      lockAttempt = await api("POST", "/api/admin/login", {
        body: { email: lockEmail, password: "WrongPass123" },
        ip: "10.9.9.9",
        cookie: false,
      });
    }
    check("login lockout engages after repeated failures", lockAttempt.status === 429, "got " + lockAttempt.status);
    const lockRecovery = await api("POST", "/api/admin/login", {
      body: { email: lockEmail, password: "AnotherWrong1" },
      ip: "10.9.9.8",
      cookie: false,
    });
    check("lockout applies across IPs for the account", lockRecovery.status === 429, "got " + lockRecovery.status);

    const status = await admin("GET", "/api/admin/status");
    check(
      "system status reports runtime and storage",
      status.status === 200 &&
        typeof status.json?.status?.runtime?.node === "string" &&
        status.json.status.database.size > 0
    );

    const dbDownload = await api("GET", "/api/admin/backup/database");
    check(
      "database snapshot download served",
      dbDownload.status === 200 &&
        /attachment/.test(dbDownload.headers.get("content-disposition") || "") &&
        dbDownload.text.length > 1000,
      "got " + dbDownload.status
    );
    const exportDownload = await api("GET", "/api/admin/backup/content");
    check(
      "content export download served",
      exportDownload.status === 200 &&
        /attachment/.test(exportDownload.headers.get("content-disposition") || "") &&
        Array.isArray(exportDownload.json?.content?.projects),
      "got " + exportDownload.status
    );

    /* ------------------------------ skills CRUD ------------------------------ */
    const skillName = "Suite Test Skill " + Date.now();
    const createdSkill = await admin("POST", "/api/admin/skills", {
      category: skillCategory,
      name: skillName,
      enabled: true,
      description: "Temporary skill created by the automated test suite.",
    });
    const skillId = createdSkill.json?.item?.id;
    check("skill created", createdSkill.status === 201 && !!skillId, "got " + createdSkill.status);

    const badCategory = await admin("POST", "/api/admin/skills", { category: "not-a-category", name: "Nope" });
    check("unknown skill category rejected", badCategory.status === 422);

    let publicSkills = (await api("GET", "/api/content", { cookie: false })).json?.content?.skills || [];
    check("published skill appears publicly", publicSkills.some((s) => s.name === skillName));

    const disabledSkill = await admin("PUT", "/api/admin/skills/" + skillId, {
      category: skillCategory,
      name: skillName,
      enabled: false,
      description: "Temporary skill created by the automated test suite.",
    });
    publicSkills = (await api("GET", "/api/content", { cookie: false })).json?.content?.skills || [];
    check("disabled skill hidden publicly", disabledSkill.status === 200 && !publicSkills.some((s) => s.name === skillName));

    const deletedSkill = await admin("DELETE", "/api/admin/skills/" + skillId);
    check("skill deleted", deletedSkill.status === 200);

    /* ------------------------------ project regression ------------------------------ */
    const draftProject = await admin("POST", "/api/admin/projects", {
      title: "Suite Draft Project",
      description: "Created without the full case study.",
    });
    check(
      "incomplete project stored as unpublished draft",
      draftProject.status === 201 && draftProject.json?.item?.enabled === false,
      "got " + draftProject.status
    );
    const draftId = draftProject.json?.item?.id;
    const blockedPublish = await admin("PUT", "/api/admin/projects/" + draftId, {
      title: "Suite Draft Project",
      description: "Created without the full case study.",
      enabled: true,
    });
    check(
      "publishing incomplete project blocked",
      blockedPublish.status === 422 && /publish blocked/i.test(blockedPublish.json?.error || ""),
      "got " + blockedPublish.status + " " + (blockedPublish.json?.error || "")
    );
    await admin("DELETE", "/api/admin/projects/" + draftId);

    const completeProject = (over = {}) => ({
      title: "Suite Complete Project",
      description: "A complete synthetic case study used by the automated test suite.",
      detail: "Synthetic context written only for API tests.",
      role: "Synthetic role for tests.",
      challenge: "Synthetic problem for tests.",
      approach: "Synthetic approach for tests.",
      outcome: "Synthetic outcome for tests.",
      stack: ["HTML", "CSS", "JavaScript"],
      image: "/assets/img/project-atlas.jpg",
      enabled: true,
      ...over,
    });
    const project = await admin("POST", "/api/admin/projects", completeProject());
    check(
      "complete project published",
      project.status === 201 && project.json?.item?.enabled === true && project.json?.item?.role === "Synthetic role for tests.",
      "got " + project.status + " " + (project.json?.error || "")
    );
    const projectId = project.json?.item?.id;
    const badLive = await admin("PUT", "/api/admin/projects/" + projectId, completeProject({ liveUrl: "javascript:alert(1)" }));
    check("unsafe project live URL rejected", badLive.status === 422);
    const goodLive = await admin("PUT", "/api/admin/projects/" + projectId, completeProject({
      liveUrl: "https://example.com/demo",
      approach: "Updated synthetic approach.",
    }));
    check(
      "valid project live URL and case-study fields accepted",
      goodLive.status === 200 &&
        goodLive.json?.item?.liveUrl === "https://example.com/demo" &&
        goodLive.json?.item?.approach === "Updated synthetic approach."
    );
    const readiness = await admin("GET", "/api/admin/launch-readiness");
    const readinessBody = readiness.json?.readiness;
    check(
      "launch readiness reports live checklist",
      readiness.status === 200 &&
        readinessBody?.items?.length === 7 &&
        typeof readinessBody?.percent === "number" &&
        readinessBody.items.some((i) => i.key === "projects" && i.done === true),
      "got " + readiness.status
    );
    check(
      "launch readiness flags unconfigured email",
      readinessBody?.items?.some((i) => i.key === "notifications" && i.done === false)
    );

    /* ------------------------------ inquiries admin ------------------------------ */
    const inquiryList = await admin("GET", "/api/admin/inquiries");
    check(
      "inquiry list returns stored briefs",
      inquiryList.status === 200 && inquiryList.json.items.length >= 6,
      "status " + inquiryList.status + ", items " + (inquiryList.json?.items?.length ?? "n/a") + ", total " + (inquiryList.json?.total ?? "n/a")
    );
    const inquiry = inquiryList.json.items[0];
    const inquiryDetail = await admin("GET", "/api/admin/inquiries/" + inquiry.id);
    check("inquiry detail includes brief", inquiryDetail.status === 200 && inquiryDetail.json.item.description.length > 20);
    const badStatus = await admin("PATCH", "/api/admin/inquiries/" + inquiry.id, { status: "nonsense" });
    check("invalid inquiry status rejected", badStatus.status === 422);
    const updatedInquiry = await admin("PATCH", "/api/admin/inquiries/" + inquiry.id, { status: "contacted", notes: "Suite note." });
    check("inquiry status updated", updatedInquiry.status === 200 && updatedInquiry.json.item.status === "contacted");

    /* ------------------------------ messages admin ------------------------------ */
    const messageList = await admin("GET", "/api/admin/messages");
    check("message list returns contact message", messageList.status === 200 && messageList.json.items.length >= 1);
    const messageId = messageList.json.items[0].id;
    const messageDetail = await admin("GET", "/api/admin/messages/" + messageId);
    check("message detail includes body text", messageDetail.status === 200 && messageDetail.json.item.message.length > 20);
    const updatedMessage = await admin("PATCH", "/api/admin/messages/" + messageId, { status: "read", notes: "Seen." });
    check("message status updated", updatedMessage.status === 200 && updatedMessage.json.item.status === "read");

    /* ------------------------------ overview + audit ------------------------------ */
    const overview = await admin("GET", "/api/admin/overview");
    check(
      "overview counts reflect database",
      overview.status === 200 && overview.json.counts.skills.total > 50 && overview.json.counts.inquiries.total >= 6
    );
    const audit = await admin("GET", "/api/admin/audit?limit=50");
    check(
      "audit log records admin actions",
      audit.status === 200 && audit.json.items.some((e) => e.action === "auth.login")
    );

    /* ------------------------------ media upload ------------------------------ */
    const upload = await admin("POST", "/api/admin/media", {
      name: "pixel.png",
      mime: "image/png",
      data: PNG_BASE64,
    });
    check("png upload accepted", upload.status === 201 && /^\/uploads\/.+\.png$/.test(upload.json?.file?.url || ""), "got " + upload.status);
    if (upload.json?.file?.url) {
      uploadedFile = path.join(__dirname, "..", "uploads", path.basename(upload.json.file.url));
      const served = await api("GET", upload.json.file.url, { cookie: false });
      check("uploaded file served", served.status === 200 && (served.headers.get("content-type") || "").includes("image/png"));
    }
    const fakePng = await admin("POST", "/api/admin/media", {
      name: "fake.png",
      mime: "image/png",
      data: Buffer.from("this is definitely not a png file").toString("base64"),
    });
    check("magic-byte validation rejects fake png", fakePng.status === 422);
    const badMime = await admin("POST", "/api/admin/media", {
      name: "evil.exe",
      mime: "application/x-msdownload",
      data: Buffer.from("MZ binary").toString("base64"),
    });
    check("disallowed upload mime rejected", badMime.status === 422);

    /* ------------------------------ media library, sessions, backup ------------------------------ */
    const mediaList = await admin("GET", "/api/admin/media");
    check(
      "media library lists uploaded file",
      mediaList.status === 200 && mediaList.json.files.some((f) => f.url === upload.json?.file?.url)
    );
    const sessionsList = await admin("GET", "/api/admin/sessions");
    check(
      "sessions list marks the current session",
      sessionsList.status === 200 && sessionsList.json.sessions.some((s) => s.current === true)
    );
    const backupInfo = await admin("GET", "/api/admin/backup");
    check(
      "backup info reports a database size",
      backupInfo.status === 200 && backupInfo.json.backup.database.size > 0,
      "size " + (backupInfo.json?.backup?.database?.size || 0)
    );
    const themeSaved = await admin("PUT", "/api/admin/settings", { themeDefault: "light" });
    const themedContent = await api("GET", "/api/content", { cookie: false });
    check(
      "default theme saved and served publicly",
      themeSaved.status === 200 && themedContent.json?.settings?.themeDefault === "light"
    );
    await admin("PUT", "/api/admin/settings", { themeDefault: "dark" });

    /* ------------------------------ MFA lifecycle ------------------------------ */
    const mfaSetup = await admin("POST", "/api/admin/account/mfa/setup");
    const secret = mfaSetup.json?.secret || "";
    check("mfa setup returns secret", mfaSetup.status === 200 && secret.length >= 16);
    check("mfa otpauth url generated", /^otpauth:\/\/totp\//.test(mfaSetup.json?.otpauth || ""));
    const wrongCode = await admin("POST", "/api/admin/account/mfa/enable", { password: "TestSuitePass123", code: "000000" });
    check("mfa enable rejects wrong code", wrongCode.status === 422);
    const enabled = await admin("POST", "/api/admin/account/mfa/enable", {
      password: "TestSuitePass123",
      code: totpCode(secret),
    });
    check("mfa enabled with valid code", enabled.status === 200, "got " + enabled.status);

    const loginNoTotp = await api("POST", "/api/admin/login", {
      body: { email: "suite-admin@example.com", password: "TestSuitePass123" },
      ip: "10.3.0.4",
      cookie: false,
    });
    check("login without totp reports mfa required", loginNoTotp.status === 401 && loginNoTotp.json?.mfaRequired === true);
    const loginWithTotp = await api("POST", "/api/admin/login", {
      body: { email: "suite-admin@example.com", password: "TestSuitePass123", totp: totpCode(secret) },
      ip: "10.3.0.5",
      cookie: false,
    });
    csrf = loginWithTotp.json?.csrfToken || csrf;
    check("login succeeds with totp", loginWithTotp.status === 200 && !!loginWithTotp.json?.user?.mfaEnabled);

    const disabled = await admin("POST", "/api/admin/account/mfa/disable", {
      password: "TestSuitePass123",
      code: totpCode(secret),
    });
    check("mfa disabled with password and code", disabled.status === 200);
    const plainLogin = await api("POST", "/api/admin/login", {
      body: { email: "suite-admin@example.com", password: "TestSuitePass123" },
      ip: "10.3.0.6",
      cookie: false,
    });
    csrf = plainLogin.json?.csrfToken || csrf;
    check("login without totp works after disabling mfa", plainLogin.status === 200);

    /* ------------------------------ password change ------------------------------ */
    const wrongCurrent = await admin("POST", "/api/admin/account/password", {
      currentPassword: "NopeNope12345",
      newPassword: "TestSuitePass456",
    });
    check("password change rejects wrong current password", wrongCurrent.status === 401);
    const changed = await admin("POST", "/api/admin/account/password", {
      currentPassword: "TestSuitePass123",
      newPassword: "TestSuitePass456",
    });
    check("password changed", changed.status === 200);
    const oldLogin = await api("POST", "/api/admin/login", {
      body: { email: "suite-admin@example.com", password: "TestSuitePass123" },
      ip: "10.3.0.7",
      cookie: false,
    });
    check("old password no longer works", oldLogin.status === 401);
    const newLogin = await api("POST", "/api/admin/login", {
      body: { email: "suite-admin@example.com", password: "TestSuitePass456" },
      ip: "10.3.0.8",
      cookie: false,
    });
    csrf = newLogin.json?.csrfToken || csrf;
    check("new password works", newLogin.status === 200);

    /* ------------------------------ sessions ------------------------------ */
    const revoke = await admin("POST", "/api/admin/sessions/revoke-all");
    check("revoke all sessions succeeds", revoke.status === 200);
    const afterRevoke = await api("GET", "/api/admin/session", { ip: "10.3.0.8" });
    check("session invalid after revoke", afterRevoke.status === 401);

    const finalLogin = await api("POST", "/api/admin/login", {
      body: { email: "suite-admin@example.com", password: "TestSuitePass456" },
      ip: "10.3.0.9",
      cookie: false,
    });
    csrf = finalLogin.json?.csrfToken || "";
    const logout = await admin("POST", "/api/admin/logout");
    check("logout succeeds", logout.status === 200);
    const afterLogout = await api("GET", "/api/admin/session", { ip: "10.3.0.9" });
    check("session invalid after logout", afterLogout.status === 401);
  } catch (error) {
    failures += 1;
    console.error("SUITE ERROR:", error);
  } finally {
    if (uploadedFile) {
      try {
        fs.rmSync(uploadedFile);
      } catch {
        /* ignore */
      }
    }
    await app.close();
  }

  console.log("\n" + (failures ? "FAILED" : "ALL PASSED") + ": " + (checks - failures) + "/" + checks + " checks");
  process.exit(failures ? 1 : 0);
})();
