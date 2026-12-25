// auth.js: JWT in an httpOnly cookie, plus login/role guards.
import jwt from "jsonwebtoken";
import { config } from "../config.js";
import { User } from "../models/User.js";
import { forbidden, unauthorized } from "../utils/httpError.js";

export const COOKIE_NAME = "fixit_token";

const cookieOptions = () => ({
  httpOnly: true,                 // JavaScript in the page cannot read the token
  sameSite: "strict",             // not sent with requests started by other sites (CSRF defence)
  secure: config.cookieSecure,     // HTTPS only (production)
  path: "/"
});

export function setAuthCookie(res, user) {
  const token = jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn
  });
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), maxAge: 2 * 60 * 60 * 1000 });
}

export function clearAuthCookie(res) {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

/** Requires a valid token; puts the current user on req.user. */
export async function requireAuth(req, res, next) {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) throw unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    clearAuthCookie(res);
    throw unauthorized("Your session has expired. Please log in again.");
  }

  // Load the user fresh, so a deleted account or a role change takes effect immediately
  const user = await User.findById(payload.sub);
  if (!user) {
    clearAuthCookie(res);
    throw unauthorized();
  }
  if (!user.active) {
    clearAuthCookie(res);
    throw unauthorized("This account has been deactivated. Contact the facilities office.");
  }
  req.user = user;
  next();
}

/** Only users with one of these roles may continue. */
export const requireRole = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user?.role)) {
    throw forbidden(`Only ${roles.join(" or ")} accounts can do that.`);
  }
  next();
};
