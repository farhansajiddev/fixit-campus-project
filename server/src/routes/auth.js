// routes/auth.js: register, login, logout, current user.
import { Router } from "express";
import bcrypt from "bcryptjs";
import { rateLimit } from "express-rate-limit";
import { config } from "../config.js";
import { User } from "../models/User.js";
import { clearAuthCookie, requireAuth, setAuthCookie } from "../middleware/auth.js";
import { conflict, forbidden, unauthorized, unprocessable } from "../utils/httpError.js";
import { validateRegistration } from "../utils/validate.js";

export const authRouter = Router();

// Slow down password guessing: 10 attempts per 15 minutes per IP (off during automated tests)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skip: () => config.env === "test",
  message: { ok: false, error: "Too many attempts. Please wait 15 minutes and try again." }
});

const BCRYPT_ROUNDS = 12;

/** POST /api/auth/register: create a student account and log in. */
authRouter.post("/register", authLimiter, async (req, res) => {
  const { data, errors } = validateRegistration(req.body);
  if (Object.keys(errors).length) throw unprocessable(errors);

  if (await User.exists({ email: data.email })) {
    throw conflict("An account with this email already exists.", { fields: { email: "This email is already registered." } });
  }

  const user = await User.create({
    name: data.name,
    email: data.email,
    passwordHash: await bcrypt.hash(data.password, BCRYPT_ROUNDS),
    role: "student"                 // nobody can sign themselves up as staff
  });
  setAuthCookie(res, user);
  res.status(201).json({ ok: true, data: user });
});

/** POST /api/auth/login */
authRouter.post("/login", authLimiter, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!email || !password) {
    throw unprocessable({
      ...(!email && { email: "Enter your email." }),
      ...(!password && { password: "Enter your password." })
    });
  }

  const user = await User.findOne({ email }).select("+passwordHash");
  // Same message whether the email or the password is wrong, so emails cannot be discovered
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw unauthorized("Email or password is incorrect.");
  }
  if (!user.active) throw forbidden("This account has been deactivated. Contact the facilities office.");
  setAuthCookie(res, user);
  res.json({ ok: true, data: user });
});

/** POST /api/auth/logout */
authRouter.post("/logout", (req, res) => {
  clearAuthCookie(res);
  res.status(204).end();
});

/** GET /api/auth/me: who is logged in (the React app calls this on start-up). */
authRouter.get("/me", requireAuth, (req, res) => {
  res.json({ ok: true, data: req.user });
});
