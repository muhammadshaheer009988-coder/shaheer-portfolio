/* ============================================================
   MUHAMMAD SHAHEER — security helpers (zero dependencies)
   - scrypt password hashing with timing-safe verification
   - server-side session tokens (only SHA-256 hashes stored)
   - CSRF tokens, secure cookies, TOTP MFA, rate limiting
   - strict validation / sanitisation helpers
   ============================================================ */
"use strict";

const crypto = require("node:crypto");

const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(String(password), salt, SCRYPT.keylen, {
    N: SCRYPT.N,
    r: SCRYPT.r,
    p: SCRYPT.p,
  });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("hex")}$${hash.toString("hex")}`;
}

function verifyPassword(password, stored) {
  try {
    const parts = String(stored || "").split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt") return false;
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    const salt = Buffer.from(parts[4], "hex");
    const expected = Buffer.from(parts[5], "hex");
    const actual = crypto.scryptSync(String(password), salt, expected.length, { N, r, p });
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");
const sha256 = (value) => crypto.createHash("sha256").update(String(value)).digest("hex");

function passwordProblem(password) {
  const pw = String(password || "");
  if (pw.length < 12) return "Password must be at least 12 characters long.";
  if (pw.length > 200) return "Password is too long.";
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) {
    return "Password must include at least one letter and one number.";
  }
  return "";
}

/* ------------------------------- TOTP ------------------------------- */

const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(input) {
  const clean = String(input || "").toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out = [];
  for (const char of clean) {
    const idx = B32.indexOf(char);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateTotpSecret() {
  return base32Encode(crypto.randomBytes(20));
}

function totpAt(secret, timeStep, digits = 6) {
  const key = base32Decode(secret);
  const counter = Buffer.alloc(8);
  counter.writeUInt32BE(Math.floor(timeStep / 0x100000000), 0);
  counter.writeUInt32BE(timeStep >>> 0, 4);
  const hmac = crypto.createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 10 ** digits).padStart(digits, "0");
}

function totpStep(secret, code, window = 1) {
  const token = String(code || "").replace(/\s/g, "");
  if (!/^\d{6}$/.test(token)) return 0;
  const step = Math.floor(Date.now() / 30000);
  for (let i = -window; i <= window; i += 1) {
    const candidateStep = step + i;
    const candidate = totpAt(secret, candidateStep);
    const a = Buffer.from(candidate);
    const b = Buffer.from(token);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) return candidateStep;
  }
  return 0;
}

function verifyTotp(secret, code, window = 1) {
  return totpStep(secret, code, window) > 0;
}

function otpauthUrl(secret, email, issuer = "Shaheer Admin") {
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/* ------------------------------ cookies ------------------------------ */

function parseCookies(header) {
  const cookies = {};
  String(header || "")
    .split(";")
    .forEach((part) => {
      const index = part.indexOf("=");
      if (index < 0) return;
      const key = part.slice(0, index).trim();
      if (!key) return;
      try {
        cookies[key] = decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        cookies[key] = part.slice(index + 1).trim();
      }
    });
  return cookies;
}

function serializeCookie(name, value, options = {}) {
  const parts = [`${name}=${encodeURIComponent(value)}`];
  if (options.maxAge != null) parts.push(`Max-Age=${Math.floor(options.maxAge)}`);
  parts.push(`Path=${options.path || "/"}`);
  if (options.httpOnly !== false) parts.push("HttpOnly");
  if (options.secure) parts.push("Secure");
  parts.push(`SameSite=${options.sameSite || "Strict"}`);
  return parts.join("; ");
}

/* --------------------------- rate limiting --------------------------- */

function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  let lastSweep = Date.now();

  function sweep(now) {
    if (now - lastSweep < windowMs) return;
    lastSweep = now;
    for (const [key, entry] of hits) {
      if (entry.reset <= now) hits.delete(key);
    }
  }

  return {
    check(key) {
      const now = Date.now();
      sweep(now);
      const entry = hits.get(key);
      if (!entry || entry.reset <= now) {
        hits.set(key, { count: 1, reset: now + windowMs });
        return { allowed: true, remaining: max - 1, retryAfter: 0 };
      }
      entry.count += 1;
      if (entry.count > max) {
        return {
          allowed: false,
          remaining: 0,
          retryAfter: Math.max(1, Math.ceil((entry.reset - now) / 1000)),
        };
      }
      return { allowed: true, remaining: max - entry.count, retryAfter: 0 };
    },
    reset(key) {
      hits.delete(key);
    },
  };
}

/* ---------------------------- validation ---------------------------- */

function text(value, max = 500) {
  return String(value == null ? "" : value)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);
}

function multiline(value, max = 5000) {
  return String(value == null ? "" : value)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .trim()
    .slice(0, max);
}

function email(value) {
  const clean = String(value == null ? "" : value).trim().toLowerCase().slice(0, 254);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean)) return "";
  return clean;
}

function safeUrl(value, { allowEmpty = true, max = 2000 } = {}) {
  const raw = String(value == null ? "" : value).trim().slice(0, max);
  if (!raw) return allowEmpty ? "" : null;
  if (/^\/(?!\/)/.test(raw)) return raw;
  if (/^https?:\/\/[^\s<>"']+$/i.test(raw)) return raw;
  if (/^[A-Za-z0-9._~\-/]+$/.test(raw) && !/(^|\/)\.\.(\/|$)/.test(raw)) return raw;
  return null;
}

function bool(value) {
  return value === true || value === 1 || value === "1" || value === "true" || value === "on";
}

function int(value, fallback = 0) {
  if (value == null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? Math.trunc(n) : fallback;
}

function listOfStrings(value, maxItems = 40, maxLen = 120) {
  let items = [];
  if (Array.isArray(value)) items = value;
  else if (typeof value === "string") items = value.split(/\r?\n|,/);
  return items
    .map((item) => text(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function slugify(value, fallback = "") {
  const slug = String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return slug || fallback;
}

function isJsonRequest(req) {
  const type = String(req.headers["content-type"] || "");
  return type.includes("application/json");
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a == null ? "" : a));
  const bufB = Buffer.from(String(b == null ? "" : b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

function clientIp(req, trustProxy) {
  if (trustProxy) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || "";
}

function originAllowed(req, expectedOrigin) {
  const origin = req.headers.origin;
  if (!origin) return true;
  return String(origin).replace(/\/$/, "") === String(expectedOrigin || "").replace(/\/$/, "");
}

function securityHeaders({ contentType, secure = false } = {}) {
  const headers = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
    "X-XSS-Protection": "0",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Cross-Origin-Opener-Policy": "same-origin",
    "X-Permitted-Cross-Domain-Policies": "none",
  };
  if (contentType && contentType.includes("text/html")) {
    headers["Content-Security-Policy"] = [
      "default-src 'self'",
      // Hashes cover the two inline scripts in index.html (JSON-LD block and
      // the early scroll-restoration fix); update them if those blocks change.
      "script-src 'self' 'sha256-92uKF/RwK4JsAg2FA1TI9bvgrfbOuphVq3v5K8XNVIQ=' 'sha256-H8Cro+R4CAJNhx9eUNKco1R2j+Adwm8thh/8q+KgAxk='",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self'",
      "media-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      secure ? "upgrade-insecure-requests" : "",
    ]
      .filter(Boolean)
      .join("; ");
  }
  if (secure) {
    headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains";
  }
  return headers;
}

module.exports = {
  hashPassword,
  verifyPassword,
  passwordProblem,
  randomToken,
  sha256,
  generateTotpSecret,
  verifyTotp,
  totpStep,
  otpauthUrl,
  parseCookies,
  serializeCookie,
  createRateLimiter,
  text,
  multiline,
  email,
  safeUrl,
  bool,
  int,
  listOfStrings,
  slugify,
  isJsonRequest,
  safeEqual,
  clientIp,
  originAllowed,
  securityHeaders,
};
