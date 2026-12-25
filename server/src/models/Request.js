// Request.js: the requests collection.
// Group project additions: assignee, affected users ("me too"), photos, feedback, a 5-step lifecycle.
import mongoose from "mongoose";
import { ACTIVE_STATUSES, BUILDINGS, CATEGORIES, PRIORITIES, ROOM_PATTERN, SLA_DAYS, STATUSES } from "../constants.js";
import { addDays, startOfDay } from "../utils/dates.js";
import { Counter } from "./Counter.js";

const { ObjectId } = mongoose.Schema.Types;

const activitySchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["created", "edited", "status", "comment", "assigned", "photo", "affected", "feedback"],
      required: true
    },
    by: { type: ObjectId, ref: "User", required: true },
    byName: { type: String, required: true },   // copied so the timeline reads well without a lookup
    byRole: { type: String, required: true },
    text: { type: String, trim: true, maxlength: 300 },
    from: { type: String, enum: [...STATUSES, null] },
    to: { type: String, enum: [...STATUSES, null] },
    at: { type: Date, default: Date.now }
  },
  { _id: true }
);

const photoSchema = new mongoose.Schema(
  {
    file: { type: String, required: true },     // random file name on disk, never the user's name
    mime: { type: String, required: true },
    size: { type: Number, required: true },
    uploadedBy: { type: ObjectId, ref: "User", required: true },
    at: { type: Date, default: Date.now }
  },
  { _id: true }
);

const requestSchema = new mongoose.Schema(
  {
    code: { type: Number, unique: true },        // shown as REQ-1001
    owner: { type: ObjectId, ref: "User", required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 5, maxlength: 60 },
    category: { type: String, required: true, enum: CATEGORIES },
    building: { type: String, required: true, enum: BUILDINGS },
    room: { type: String, required: true, trim: true, match: ROOM_PATTERN },
    roomKey: { type: String },                   // lower-case room, for the duplicate rule
    priority: { type: String, required: true, enum: PRIORITIES },
    priorityRank: { type: Number },              // Urgent 0 ... Low 3, for sorting
    status: { type: String, enum: STATUSES, default: "Open" },
    isActive: { type: Boolean, default: true },  // Open, Assigned or In progress (used by the unique index)
    safety: { type: Boolean, default: false },
    description: { type: String, required: true, trim: true, minlength: 20, maxlength: 400 },
    visitDate: { type: Date, default: null },
    dueDate: { type: Date },

    assignee: { type: ObjectId, ref: "User", default: null, index: true },
    affected: { type: [{ type: ObjectId, ref: "User" }], default: [] },
    affectedCount: { type: Number, default: 0 },  // stored so the list can sort by it
    photos: { type: [photoSchema], default: [] },
    feedback: {
      rating: { type: Number, min: 1, max: 5 },
      text: { type: String, trim: true, maxlength: 300 },
      at: { type: Date }
    },
    resolvedAt: { type: Date, default: null },
    closedAt: { type: Date, default: null },
    reopenCount: { type: Number, default: 0 },
    activity: { type: [activitySchema], default: [] }
  },
  { timestamps: true }
);

// Assigned rule, enforced by the database layer too
requestSchema.pre("validate", function applyRules() {
  if (this.safety) this.priority = "Urgent";
  if (this.room) this.roomKey = this.room.trim().toLowerCase();
  this.isActive = ACTIVE_STATUSES.includes(this.status);
  this.priorityRank = ["Urgent", "High", "Medium", "Low"].indexOf(this.priority);
  this.affectedCount = this.affected.length;
  const created = this.createdAt || new Date();
  if (SLA_DAYS[this.priority]) this.dueDate = addDays(startOfDay(created), SLA_DAYS[this.priority]);
});

requestSchema.pre("save", async function assignCode() {
  if (this.isNew && !this.code) {
    const counter = await Counter.findByIdAndUpdate(
      "requests",
      { $inc: { seq: 1 } },
      { returnDocument: "after", upsert: true }
    );
    this.code = 1000 + counter.seq;
  }
});

// One active request per building + category + room, refused by the database itself
requestSchema.index(
  { building: 1, category: 1, roomKey: 1 },
  { unique: true, partialFilterExpression: { isActive: true }, name: "one_active_request_per_room_category" }
);
requestSchema.index({ status: 1, dueDate: 1 });
requestSchema.index({ createdAt: -1 });

export const Request = mongoose.model("Request", requestSchema);
