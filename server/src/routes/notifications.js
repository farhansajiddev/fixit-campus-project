// routes/notifications.js: the current user's in-app notifications.
//
//   GET   /api/notifications            newest 20 (or ?limit=), plus the unread count
//   POST  /api/notifications/read-all   mark all as read
//   PATCH /api/notifications/:id/read   mark one as read (only your own)
import { Router } from "express";
import mongoose from "mongoose";
import { Notification } from "../models/Notification.js";
import { requireAuth } from "../middleware/auth.js";
import { badRequest, notFound } from "../utils/httpError.js";

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

const toJSON = n => ({
  id: n._id.toString(),
  type: n.type,
  text: n.text,
  code: n.code,
  requestId: n.request.toString(),
  read: n.read,
  at: n.createdAt
});

notificationsRouter.get("/", async (req, res) => {
  const limit = req.query.limit === undefined ? 20 : Number(req.query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw badRequest("Limit must be between 1 and 50.");
  const [items, unread] = await Promise.all([
    Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ user: req.user._id, read: false })
  ]);
  res.json({ ok: true, data: items.map(toJSON), meta: { unread } });
});

notificationsRouter.post("/read-all", async (req, res) => {
  const result = await Notification.updateMany({ user: req.user._id, read: false }, { $set: { read: true } });
  res.json({ ok: true, data: { updated: result.modifiedCount } });
});

notificationsRouter.patch("/:id/read", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) throw badRequest("The notification id is not valid.");
  // The user filter means someone else's notification looks the same as a missing one (404)
  const item = await Notification.findOneAndUpdate(
    { _id: req.params.id, user: req.user._id },
    { $set: { read: true } },
    { returnDocument: "after" }
  );
  if (!item) throw notFound("Notification not found.");
  res.json({ ok: true, data: toJSON(item) });
});
