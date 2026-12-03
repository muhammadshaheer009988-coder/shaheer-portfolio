/* Media uploads: validated images (JPEG/PNG/WebP) and PDF documents.
   Files are stored on disk with random names; only metadata is returned. */
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const MAX_BYTES = 6 * 1024 * 1024;

const TYPES = {
  "image/jpeg": { ext: "jpg", kind: "image" },
  "image/png": { ext: "png", kind: "image" },
  "image/webp": { ext: "webp", kind: "image" },
  "application/pdf": { ext: "pdf", kind: "document" },
};

function magicMatches(mime, buffer) {
  if (buffer.length < 12) return false;
  if (mime === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === "image/png") {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mime === "image/webp") {
    return (
      buffer.slice(0, 4).toString("ascii") === "RIFF" &&
      buffer.slice(8, 12).toString("ascii") === "WEBP"
    );
  }
  if (mime === "application/pdf") return buffer.slice(0, 5).toString("ascii") === "%PDF-";
  return false;
}

function saveUpload(payload, uploadDir) {
  const name = String((payload && payload.name) || "").slice(0, 160);
  const mime = String((payload && payload.mime) || "").toLowerCase();
  const data = String((payload && payload.data) || "");

  const type = TYPES[mime];
  if (!type) return { error: "Only JPEG, PNG, WebP images or PDF files are allowed." };
  if (!data) return { error: "File data is missing." };

  let buffer;
  try {
    buffer = Buffer.from(data, "base64");
  } catch {
    return { error: "File data could not be decoded." };
  }
  if (!buffer.length) return { error: "The uploaded file is empty." };
  if (buffer.length > MAX_BYTES) return { error: "File is larger than 6 MB." };
  if (!magicMatches(mime, buffer)) return { error: "File contents do not match the declared type." };

  fs.mkdirSync(uploadDir, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}.${type.ext}`;
  fs.writeFileSync(path.join(uploadDir, filename), buffer);
  return {
    url: `/uploads/${filename}`,
    mime,
    kind: type.kind,
    size: buffer.length,
    originalName: name || filename,
  };
}

module.exports = { saveUpload, MAX_BYTES, TYPES };
