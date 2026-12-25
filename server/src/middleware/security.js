// security.js: extra CSRF defences for cookie-based auth.
//   1. Changes must be sent as JSON. A plain HTML form on another site cannot send
//      Content-Type: application/json without a CORS preflight, which this API never allows.
//   2. If the browser sends an Origin header, it must be this app's own origin.
import { config } from "../config.js";
import { HttpError, forbidden } from "../utils/httpError.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function requireJsonForChanges(req, res, next) {
  if (SAFE_METHODS.has(req.method) || req.method === "DELETE") return next();
  // Photo uploads are multipart. A plain HTML form can also send multipart, so these must carry a
  // custom header, which a cross-site form cannot add (it would need a CORS preflight we never allow).
  if (req.method === "POST" && /^\/requests\/[^/]+\/photos$/.test(req.path) && req.is("multipart/form-data")) {
    if (req.get("X-Requested-With") !== "fetch") throw forbidden("Uploads must be sent by the app.");
    return next();
  }
  if (!req.is("application/json")) {
    throw new HttpError(415, "Send the data as JSON (Content-Type: application/json).");
  }
  next();
}

export function checkOrigin(req, res, next) {
  if (SAFE_METHODS.has(req.method)) return next();
  const origin = req.get("origin");
  if (!origin) return next(); // non-browser clients (tests, curl) do not send Origin
  const self = `${req.protocol}://${req.get("host")}`;
  if (origin !== self && origin !== config.clientOrigin) {
    throw forbidden("Cross-site request blocked.");
  }
  next();
}
