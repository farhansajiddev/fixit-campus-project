// routes/users.js: account management.
//
//   GET    /api/users/technicians   active technicians, for the assign menu     (staff/admin)
//   GET    /api/users               all accounts, filter by role or name/email  (admin)
//   POST   /api/users               create an account with any role             (admin)
//   PATCH  /api/users/:id           change role or deactivate / reactivate      (admin)
import { Router } from "express";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { ROLES } from "../constants.js";
import { Request } from "../models/Request.js";
import { User } from "../models/User.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { badRequest, conflict, notFound, unprocessable } from "../utils/httpError.js";
import { validateNewUser } from "../utils/validate.js";

export const usersRouter = Router();
usersRouter.use(requireAuth);

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

usersRouter.get("/technicians", requireRole("staff", "admin"), async (req, res) => {
  const techs = await User.find({ role: "technician", active: true }).sort({ name: 1 });
  // How many active jobs each one has, so staff can share work fairly
  const load = await Request.aggregate([
    { $match: { isActive: true, assignee: { $in: techs.map(t => t._id) } } },
    { $group: { _id: "$assignee", n: { $sum: 1 } } }
  ]);
  const byId = Object.fromEntries(load.map(l => [String(l._id), l.n]));
  res.json({ ok: true, data: techs.map(t => ({ id: t.id, name: t.name, activeJobs: byId[t.id] ?? 0 })) });
});

usersRouter.use(requireRole("admin")); // everything below: admin only

usersRouter.get("/", async (req, res) => {
  const filter = {};
  if (req.query.role && req.query.role !== "all") {
    if (!ROLES.includes(req.query.role)) throw badRequest("Unknown role.", { fields: { role: "Unknown role." } });
    filter.role = req.query.role;
  }
  if (typeof req.query.q === "string" && req.query.q.trim()) {
    if (req.query.q.length > 60) throw badRequest("Search must be up to 60 characters.");
    const pattern = new RegExp(escapeRegex(req.query.q.trim()), "i");
    filter.$or = [{ name: pattern }, { email: pattern }];
  }
  const users = await User.find(filter).sort({ role: 1, name: 1 }).limit(200);
  res.json({ ok: true, data: users });
});

usersRouter.post("/", async (req, res) => {
  const { data, errors } = validateNewUser(req.body);
  if (Object.keys(errors).length) throw unprocessable(errors);
  if (await User.exists({ email: data.email })) {
    throw conflict("An account with this email already exists.", { fields: { email: "This email is already registered." } });
  }
  const user = await User.create({
    name: data.name, email: data.email, role: data.role,
    passwordHash: await bcrypt.hash(data.password, 12)
  });
  res.status(201).json({ ok: true, data: user });
});

usersRouter.patch("/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw badRequest("The user id is not valid.");
  const user = await User.findById(req.params.id);
  if (!user) throw notFound("User not found.");

  const { role, active } = req.body ?? {};
  const errors = {};
  if (role !== undefined && !ROLES.includes(role)) errors.role = "Role must be student, technician, staff or admin.";
  if (active !== undefined && typeof active !== "boolean") errors.active = "Active must be true or false.";
  if (role === undefined && active === undefined) errors.role = "Send a new role or active value.";
  if (Object.keys(errors).length) throw unprocessable(errors);

  // An admin cannot lock themselves out
  if (String(user._id) === String(req.user._id)) {
    throw conflict("You cannot change your own role or deactivate your own account.");
  }
  // Moving a technician with open jobs would leave those jobs with nobody
  if (user.role === "technician" && (role && role !== "technician" || active === false)) {
    const jobs = await Request.countDocuments({ assignee: user._id, isActive: true });
    if (jobs) throw conflict(`${user.name} still has ${jobs} active job${jobs === 1 ? "" : "s"}. Reassign ${jobs === 1 ? "it" : "them"} first.`);
  }

  if (role !== undefined) user.role = role;
  if (active !== undefined) user.active = active;
  await user.save();
  res.json({ ok: true, data: user });
});
