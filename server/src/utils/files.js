// files.js: photo checks and storage on disk.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { config } from "../config.js";
import { PHOTO_TYPES } from "../constants.js";

/**
 * Work out the real type from the file's first bytes ("magic numbers").
 * The browser's Content-Type and the file name can be faked, so they are not trusted.
 */
export function sniffImageType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
}

/** Save the bytes under a random name; returns the stored file name. */
export async function savePhoto(buffer, mime) {
  await fs.mkdir(config.uploadDir, { recursive: true });
  const file = `${crypto.randomBytes(16).toString("hex")}.${PHOTO_TYPES[mime]}`;
  await fs.writeFile(path.join(config.uploadDir, file), buffer, { flag: "wx" });
  return file;
}

/** Absolute path of a stored photo (file names are always our own random hex names). */
export function photoPath(file) {
  if (!/^[a-f0-9]{32}\.(jpg|png|webp)$/.test(file)) throw new Error("Bad stored file name");
  return path.join(config.uploadDir, file);
}

export async function removePhoto(file) {
  try {
    await fs.unlink(photoPath(file));
  } catch {
    // already gone: nothing to do
  }
}
