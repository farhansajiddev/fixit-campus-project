// config.js: read settings from environment variables (.env in development).
// Secrets never live in the code or in GitHub: copy .env.example to .env and fill it in.
import dotenv from "dotenv";
import os from "node:os";
import path from "node:path";

dotenv.config({ quiet: true });

const env = process.env.NODE_ENV || "development";

function required(name, fallbackForTests) {
  const value = process.env[name] || (env === "test" ? fallbackForTests : undefined);
  if (!value) {
    throw new Error(`Missing environment variable ${name}. Copy .env.example to .env and set it.`);
  }
  return value;
}

export const config = {
  env,
  port: Number(process.env.PORT) || 5000,
  mongoUri: env === "test"
    ? process.env.MONGODB_URI_TEST || "mongodb://127.0.0.1:27017/fixit_campus_test"
    : required("MONGODB_URI"),
  jwtSecret: required("JWT_SECRET", "test-only-secret-not-for-real-use"),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "2h",
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
  // Photo uploads are stored here (outside the web root; served only through the API)
  uploadDir: path.resolve(process.env.UPLOAD_DIR || (env === "test" ? path.join(os.tmpdir(), "fixit-test-uploads") : "uploads")),
  isProduction: env === "production",
  // Login cookie only over HTTPS. On by default in production; COOKIE_SECURE=false allows a local
  // production build on http://localhost (Docker Compose).
  cookieSecure: process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : env === "production"
};

if (config.jwtSecret.length < 32 && env !== "test") {
  throw new Error("JWT_SECRET must be at least 32 characters. Generate one with: node -e \"console.log(require('crypto').randomBytes(48).toString('hex'))\"");
}

// Dates (target date, overdue) are worked out in campus time
process.env.TZ = process.env.TZ || "Asia/Karachi";
