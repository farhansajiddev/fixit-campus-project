// Creates server/.env from .env.example with a fresh random JWT_SECRET.
// Does nothing if .env already exists. Used by run-windows.bat.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const target = path.join(dir, ".env");

if (fs.existsSync(target)) {
  console.log("server/.env already exists, keeping it.");
} else {
  const example = fs.readFileSync(path.join(dir, ".env.example"), "utf8");
  const secret = crypto.randomBytes(48).toString("hex");
  fs.writeFileSync(target, example.replace(/^JWT_SECRET=.*$/m, `JWT_SECRET=${secret}`));
  console.log("Created server/.env with a new random JWT_SECRET.");
}
