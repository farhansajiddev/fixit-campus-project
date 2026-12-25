// Notification.js: in-app notifications (group project feature).
import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },   // who receives it
    request: { type: mongoose.Schema.Types.ObjectId, ref: "Request", required: true },
    code: { type: String, required: true },                                       // "REQ-1004", for display
    type: { type: String, enum: ["assigned", "status", "comment", "affected", "feedback"], required: true },
    text: { type: String, required: true, maxlength: 200 },
    read: { type: Boolean, default: false }
  },
  { timestamps: true }
);

notificationSchema.index({ user: 1, read: 1, createdAt: -1 });
// Old notifications are removed automatically after 60 days
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 24 * 60 * 60 });

export const Notification = mongoose.model("Notification", notificationSchema);
