/* MUHAMMAD SHAHEER — server entry point
   Usage:
     node server/index.js
     node server/index.js --reset-admin
   Configuration comes from environment variables or a .env file. */
"use strict";

const { buildServer } = require("./app");
const sec = require("./security");
const dbLayer = require("./db");
const crypto = require("node:crypto");

const app = buildServer();
const { server, db } = app;

if (process.argv.includes("--reset-admin")) {
  const user = db.prepare("SELECT * FROM admin_users ORDER BY id LIMIT 1").get();
  if (!user) {
    console.error("No admin account exists. Start the server once to create one.");
    app.close().then(() => process.exit(1));
  } else {
    const password = `Sh${crypto.randomBytes(9).toString("hex")}9`;
    db.prepare("UPDATE admin_users SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      sec.hashPassword(password),
      dbLayer.nowIso(),
      user.id
    );
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(user.id);
    dbLayer.audit(db, "system", "admin.password_reset", "admin_users", user.id, {}, "local");
    console.log("");
    console.log("  Admin password reset");
    console.log(`  Email:    ${user.email}`);
    console.log(`  Password: ${password}`);
    console.log("  Sign in at /admin and change this password immediately.");
    console.log("");
    app.close().then(() => process.exit(0));
  }
} else {
  server.listen(app.port, app.host, () => {
    const port = server.address().port;
    const base = process.env.APP_ORIGIN || `http://localhost:${port}`;
    console.log("");
    console.log("  Muhammad Shaheer — portfolio server");
    console.log(`  Public site:  ${base}/`);
    console.log(`  Admin panel:  ${base}/admin`);
    console.log(`  Health check: ${base}/api/health`);
    console.log(`  Database:     ${app.dbPath}`);
    console.log(`  Cookies:      ${app.secureCookie ? "Secure" : "HTTP (development)"}`);
    console.log(`  Seeded:       ${app.seeded ? "yes (from config.js)" : "existing database"}`);
    for (const line of app.startBanner || []) console.log(`  ${line}`);
    console.log("");
  });

  const shutdown = (signal) => {
    console.log(`\n[server] ${signal} received, shutting down...`);
    app.close().then(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}
