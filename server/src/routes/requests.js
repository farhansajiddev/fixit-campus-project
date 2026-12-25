// routes/requests.js: REST API for maintenance requests.
//
//   GET    /api/requests                       list, with search, filters, sort and pages
//   GET    /api/requests/summary               counts for the summary view
//   GET    /api/requests/export.csv            CSV of the filtered list            (staff/admin)
//   GET    /api/requests/:id                   one request, with photos and activity
//   POST   /api/requests                       create                              (any logged-in user)
//   PATCH  /api/requests/:id                   edit details                        (reporter, while Open)
//   DELETE /api/requests/:id                   delete                              (reporter while Open, or staff/admin)
//   POST   /api/requests/:id/transitions       assign | start | resolve | close | reopen   (see permissions.js)
//   POST   /api/requests/:id/comments          add a comment                       (reporter, assignee, affected, staff/admin)
//   POST   /api/requests/:id/affected          "me too"                            (anyone but the reporter, while active)
//   DELETE /api/requests/:id/affected          undo "me too"
//   POST   /api/requests/:id/photos            upload 1-3 photos (multipart, field "photos")
//   GET    /api/requests/:id/photos/:photoId   view a photo                        (any logged-in user)
//   DELETE /api/requests/:id/photos/:photoId   remove a photo                      (uploader or staff/admin)
import { Router } from "express";
import mongoose from "mongoose";
import multer from "multer";
import {
  ACTIVE_STATUSES, BUILDINGS, CATEGORIES, MAX_PHOTO_BYTES, MAX_PHOTOS, PRIORITIES, STATUSES, TRANSITIONS
} from "../constants.js";
import { Request } from "../models/Request.js";
import { User } from "../models/User.js";
import { requireAuth, requireRole } from "../middleware/auth.js";
import { HttpError, badRequest, conflict, forbidden, notFound, unprocessable } from "../utils/httpError.js";
import {
  canAddPhoto, canComment, canDelete, canDeletePhoto, canEdit, canJoin, canTransition,
  isAffected, isManager, ownsRequest
} from "../utils/permissions.js";
import { requestToJSON } from "../utils/serialize.js";
import { startOfDay, toISODate } from "../utils/dates.js";
import { followers, notify } from "../utils/notify.js";
import { photoPath, removePhoto, savePhoto, sniffImageType } from "../utils/files.js";
import { toCSV } from "../utils/csv.js";
import { validateComment, validateFeedback, validateNote, validateRequestInput } from "../utils/validate.js";

export const requestsRouter = Router();
requestsRouter.use(requireAuth); // every route below needs a logged-in user

const SORTS = {
  newest: { createdAt: -1, code: -1 },
  oldest: { createdAt: 1, code: 1 },
  priority: { isActive: -1, priorityRank: 1, dueDate: 1 },
  due: { isActive: -1, dueDate: 1, priorityRank: 1 },
  affected: { isActive: -1, affectedCount: -1, dueDate: 1 }
};

const POPULATE = [
  { path: "owner", select: "name" },
  { path: "assignee", select: "name" }
];

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const hasErrors = errors => Object.keys(errors).length > 0;
const activityBy = user => ({ by: user._id, byName: user.name, byRole: user.role });
const codeOf = doc => `REQ-${doc.code}`;

/** Look up the request in the URL (404 if it does not exist). */
requestsRouter.param("id", async (req, res, next, id) => {
  if (!mongoose.isValidObjectId(id)) throw badRequest("The request id is not valid.");
  const doc = await Request.findById(id).populate(POPULATE).populate("affected", "name");
  if (!doc) throw notFound("Request not found.");
  req.doc = doc;
  next();
});

async function sendDetail(res, doc, user, status = 200) {
  await doc.populate(POPULATE);
  await doc.populate("affected", "name");
  res.status(status).json({ ok: true, data: requestToJSON(doc, user, { withDetail: true }) });
}

/** The duplicate rule: one active request per building + category + room. */
async function findDuplicate({ building, category, room }, ignoreId) {
  return Request.findOne({
    isActive: true,
    building,
    category,
    roomKey: room.trim().toLowerCase(),
    ...(ignoreId && { _id: { $ne: ignoreId } })
  }).select("code room status");
}

function duplicateError(dup, data) {
  return conflict(
    `REQ-${dup.code} already covers ${data.category} in ${data.building}, ${dup.room} and is still ${dup.status.toLowerCase()}. ` +
    "Add yourself to it with \"Me too\" instead.",
    { duplicateId: dup._id.toString(), duplicateCode: `REQ-${dup.code}` }
  );
}

/* ---------- Read ---------- */

/** Build a MongoDB filter from the query string, rejecting values that are not allowed. */
function buildListQuery(query, user) {
  const errors = {};
  const filter = {};
  const pick = (name, allowed) => {
    const value = query[name];
    if (value === undefined || value === "" || value === "all") return;
    if (typeof value !== "string" || !allowed.includes(value)) errors[name] = `Unknown ${name}.`;
    else filter[name] = value;
  };
  pick("category", CATEGORIES);
  pick("priority", PRIORITIES);
  pick("building", BUILDINGS);

  // status: one status, or "active" for everything that still needs work
  if (query.status === "active") filter.status = { $in: ACTIVE_STATUSES };
  else pick("status", STATUSES);

  if (query.mine === "true") filter.owner = user._id;
  if (query.involved === "true") filter.affected = user._id;
  if (query.assignee !== undefined && query.assignee !== "" && query.assignee !== "all") {
    if (query.assignee === "me") filter.assignee = user._id;
    else if (query.assignee === "none") filter.assignee = null;
    else if (mongoose.isValidObjectId(query.assignee)) filter.assignee = query.assignee;
    else errors.assignee = "Assignee must be me, none or a user id.";
  }
  if (query.overdue === "true") {
    filter.isActive = true;
    filter.dueDate = { $lt: startOfDay() };
  }

  if (query.q !== undefined && query.q !== "") {
    if (typeof query.q !== "string" || query.q.length > 60) {
      errors.q = "Search must be up to 60 characters.";
    } else {
      const term = query.q.trim();
      const codeMatch = term.match(/^(?:req-?)?(\d{4,})$/i);
      const pattern = new RegExp(escapeRegex(term), "i");
      filter.$or = [{ title: pattern }, { description: pattern }, { room: pattern }];
      if (codeMatch) filter.$or.push({ code: Number(codeMatch[1]) });
    }
  }

  const sort = query.sort ?? "newest";
  if (!SORTS[sort]) errors.sort = "Sort must be newest, oldest, priority, due or affected.";

  const page = query.page === undefined ? 1 : Number(query.page);
  const limit = query.limit === undefined ? 50 : Number(query.limit);
  if (!Number.isInteger(page) || page < 1) errors.page = "Page must be a whole number from 1.";
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) errors.limit = "Limit must be between 1 and 100.";

  if (hasErrors(errors)) throw badRequest("Some search options are not valid.", { fields: errors });
  return { filter, sort: SORTS[sort], page, limit };
}

requestsRouter.get("/", async (req, res) => {
  const { filter, sort, page, limit } = buildListQuery(req.query, req.user);
  const [docs, total] = await Promise.all([
    Request.find(filter).sort(sort).skip((page - 1) * limit).limit(limit).populate(POPULATE),
    Request.countDocuments(filter)
  ]);
  res.json({
    ok: true,
    data: docs.map(doc => requestToJSON(doc, req.user)),
    meta: { total, page, limit, pages: Math.max(1, Math.ceil(total / limit)) }
  });
});

/** Summary view: counts by status, overdue, per category and building, and this user's own numbers. */
requestsRouter.get("/summary", async (req, res) => {
  const today = startOfDay();
  const me = req.user._id;
  const [result] = await Request.aggregate([
    {
      $facet: {
        byStatus: [{ $group: { _id: "$status", n: { $sum: 1 } } }],
        overdue: [{ $match: { isActive: true, dueDate: { $lt: today } } }, { $count: "n" }],
        byCategory: [{ $match: { isActive: true } }, { $group: { _id: "$category", n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }],
        byBuilding: [{ $match: { isActive: true } }, { $group: { _id: "$building", n: { $sum: 1 } } }, { $sort: { n: -1, _id: 1 } }],
        mine: [{ $match: { owner: me, isActive: true } }, { $count: "n" }],
        assignedToMe: [{ $match: { assignee: me, isActive: true } }, { $count: "n" }],
        unassigned: [{ $match: { status: "Open" } }, { $count: "n" }],
        resolution: [
          { $match: { resolvedAt: { $ne: null } } },
          { $group: { _id: null, avgMs: { $avg: { $subtract: ["$resolvedAt", "$createdAt"] } } } }
        ]
      }
    }
  ]);

  const toMap = rows => Object.fromEntries(rows.map(r => [r._id, r.n]));
  const byStatus = Object.fromEntries(STATUSES.map(s => [s, 0]));
  Object.assign(byStatus, toMap(result.byStatus));
  const first = rows => rows[0]?.n ?? 0;
  const resolution = result.resolution[0];

  res.json({
    ok: true,
    data: {
      total: Object.values(byStatus).reduce((a, b) => a + b, 0),
      byStatus,
      active: ACTIVE_STATUSES.reduce((sum, s) => sum + byStatus[s], 0),
      overdue: first(result.overdue),
      unassigned: first(result.unassigned),
      mineActive: first(result.mine),
      assignedToMe: first(result.assignedToMe),
      unresolvedByCategory: result.byCategory.map(r => ({ category: r._id, count: r.n })),
      unresolvedByBuilding: result.byBuilding.map(r => ({ building: r._id, count: r.n })),
      averageResolutionDays: resolution ? Math.round((resolution.avgMs / 86_400_000) * 10) / 10 : null
    }
  });
});

/** CSV export of the same filtered list (staff and admin). */
requestsRouter.get("/export.csv", requireRole("staff", "admin"), async (req, res) => {
  const { filter, sort } = buildListQuery({ ...req.query, page: undefined, limit: undefined }, req.user);
  const docs = await Request.find(filter).sort(sort).limit(5000).populate(POPULATE);
  const header = ["Code", "Title", "Category", "Building", "Room", "Priority", "Status", "Safety",
    "Reporter", "Assignee", "Affected", "Created", "Due", "Overdue", "Resolved", "Closed", "Rating"];
  const rows = docs.map(d => {
    const j = requestToJSON(d, req.user);
    return [j.code, j.title, j.category, j.building, j.room, j.priority, j.status, j.safety ? "yes" : "no",
      j.reporter?.name, j.assignee?.name, j.affectedCount, j.createdDate, j.dueDate, j.isOverdue ? "yes" : "no",
      d.resolvedAt ? toISODate(d.resolvedAt) : "", d.closedAt ? toISODate(d.closedAt) : "", j.feedback?.rating ?? ""];
  });
  res.set("Content-Type", "text/csv; charset=utf-8");
  res.set("Content-Disposition", `attachment; filename="fixit-requests-${toISODate(new Date())}.csv"`);
  res.send("\uFEFF" + toCSV(header, rows)); // BOM so Excel reads UTF-8 correctly
});

requestsRouter.get("/:id", async (req, res) => {
  res.json({ ok: true, data: requestToJSON(req.doc, req.user, { withDetail: true }) });
});

/* ---------- Create ---------- */

requestsRouter.post("/", async (req, res) => {
  const { data, errors } = validateRequestInput(req.body);
  if (hasErrors(errors)) throw unprocessable(errors);

  const dup = await findDuplicate(data);
  if (dup) throw duplicateError(dup, data);

  const doc = await Request.create({
    ...data,
    owner: req.user._id,
    activity: [{ type: "created", ...activityBy(req.user) }]
  });
  res.location(`/api/requests/${doc._id}`);
  await sendDetail(res, doc, req.user, 201);
});

/* ---------- Edit details ---------- */

const EDITABLE = ["title", "category", "building", "room", "priority", "safety", "description", "visitDate"];

requestsRouter.patch("/:id", async (req, res) => {
  const doc = req.doc;
  if (!canEdit(req.user, doc)) {
    throw forbidden(ownsRequest(req.user, doc)
      ? "You can only edit a request while it is still Open."
      : "You can only edit requests that you reported.");
  }
  if (req.body && "status" in req.body) {
    throw badRequest("Use POST /api/requests/:id/transitions to change the status.");
  }

  const { data, errors } = validateRequestInput(req.body);
  if (hasErrors(errors)) throw unprocessable(errors);

  const dup = await findDuplicate(data, doc._id);
  if (dup) throw duplicateError(dup, data);

  const changed = EDITABLE.filter(key => {
    const before = doc[key] instanceof Date ? doc[key].getTime() : doc[key];
    const after = data[key] instanceof Date ? data[key].getTime() : data[key];
    return before !== after;
  });
  if (changed.length) {
    Object.assign(doc, data);
    doc.activity.push({ type: "edited", text: `Changed ${changed.join(", ")}`, ...activityBy(req.user) });
    await doc.save();
  }
  await sendDetail(res, doc, req.user);
});

/* ---------- Lifecycle ---------- */

requestsRouter.post("/:id/transitions", async (req, res) => {
  const doc = req.doc;
  const user = req.user;
  const action = req.body?.action;
  const rule = TRANSITIONS[action];
  if (!rule) throw unprocessable({ action: "Action must be assign, start, resolve, close or reopen." });

  if (!rule.from.includes(doc.status)) {
    throw conflict(`${codeOf(doc)} is ${doc.status}, so it cannot be ${action === "close" ? "closed" : `${action}ed`} now.`);
  }
  if (!canTransition(user, doc, action)) {
    throw forbidden({
      assign: "Only staff can assign requests.",
      start: "Only the assigned technician or staff can start this job.",
      resolve: "Only the assigned technician or staff can mark this resolved.",
      close: "Only the reporter or staff can close this request.",
      reopen: "Only the reporter or staff can reopen this request."
    }[action]);
  }

  const { note, error: noteError } = validateNote(req.body?.note, { required: action === "reopen" });
  if (noteError) throw unprocessable({ note: noteError });

  const from = doc.status;
  let notifyTo = followers(doc);
  let message;

  if (action === "assign") {
    const assigneeId = req.body?.assigneeId;
    if (!mongoose.isValidObjectId(assigneeId)) throw unprocessable({ assigneeId: "Choose a technician." });
    const tech = await User.findOne({ _id: assigneeId, role: "technician", active: true });
    if (!tech) throw unprocessable({ assigneeId: "That person is not an active technician." });
    if (String(doc.assignee?._id ?? "") === String(tech._id)) throw conflict(`${codeOf(doc)} is already assigned to ${tech.name}.`);
    doc.assignee = tech._id;
    doc.activity.push({ type: "assigned", text: `Assigned to ${tech.name}${note ? `: ${note}` : ""}`, from, to: "Assigned", ...activityBy(user) });
    await notify(doc, user, [tech._id], "assigned", `${codeOf(doc)} "${doc.title}" was assigned to you`);
    notifyTo = [doc.owner, ...doc.affected];
    message = `${codeOf(doc)} was assigned to a technician`;
  }

  if (action === "reopen") {
    // Reopening must not break the one-active-request rule
    const dup = await findDuplicate(doc, doc._id);
    if (dup) throw duplicateError(dup, doc);
    doc.reopenCount += 1;
    doc.resolvedAt = null;
    doc.assignee = null;
  }

  if (action === "close") {
    const { data: fb, errors } = validateFeedback(req.body);
    if (hasErrors(errors)) throw unprocessable(errors);
    if ((fb.rating || fb.feedback) && !ownsRequest(user, doc)) {
      throw forbidden("Only the person who reported the problem can leave feedback.");
    }
    if (fb.rating) {
      doc.feedback = { rating: fb.rating, text: fb.feedback ?? undefined, at: new Date() };
      doc.activity.push({ type: "feedback", text: `Rated ${fb.rating}/5${fb.feedback ? `: ${fb.feedback}` : ""}`, ...activityBy(user) });
    }
    doc.closedAt = new Date();
  }

  if (action === "resolve") doc.resolvedAt = new Date();

  doc.status = rule.to;
  if (action !== "assign") {
    doc.activity.push({ type: "status", from, to: rule.to, text: note ?? undefined, ...activityBy(user) });
    message = `${codeOf(doc)} is now ${rule.to}${note ? `: ${note}` : ""}`;
  }
  await doc.save();
  await notify(doc, user, notifyTo, action === "close" && doc.feedback?.rating ? "feedback" : "status", message);
  await sendDetail(res, doc, user);
});

/* ---------- Comments ---------- */

requestsRouter.post("/:id/comments", async (req, res) => {
  const doc = req.doc;
  if (!canComment(req.user, doc)) {
    throw forbidden("Only the reporter, the technician on the job, affected users and staff can comment.");
  }
  const { comment, error } = validateComment(req.body?.text);
  if (error) throw unprocessable({ text: error });

  doc.activity.push({ type: "comment", text: comment, ...activityBy(req.user) });
  await doc.save();
  await notify(doc, req.user, followers(doc), "comment", `${req.user.name} commented on ${codeOf(doc)}: ${comment}`);
  await sendDetail(res, doc, req.user, 201);
});

/* ---------- "Me too" ---------- */

requestsRouter.post("/:id/affected", async (req, res) => {
  const doc = req.doc;
  if (ownsRequest(req.user, doc)) throw conflict("You reported this request, so you are already following it.");
  if (isAffected(req.user, doc)) throw conflict("You have already said this affects you.");
  if (!canJoin(req.user, doc)) throw conflict(`${codeOf(doc)} is ${doc.status}, so it no longer needs reports.`);

  doc.affected.push(req.user._id);
  doc.activity.push({ type: "affected", text: "Also affected", ...activityBy(req.user) });
  await doc.save();
  await notify(doc, req.user, [doc.owner, doc.assignee], "affected",
    `${doc.affected.length + 1} people are now affected by ${codeOf(doc)}`);
  await sendDetail(res, doc, req.user, 201);
});

requestsRouter.delete("/:id/affected", async (req, res) => {
  const doc = req.doc;
  if (!isAffected(req.user, doc)) throw notFound("You are not on the affected list for this request.");
  doc.affected = doc.affected.filter(u => String(u._id ?? u) !== String(req.user._id));
  await doc.save();
  await sendDetail(res, doc, req.user);
});

/* ---------- Photos ---------- */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_BYTES, files: MAX_PHOTOS, fields: 0 }
});

function receivePhotos(req, res, next) {
  upload.array("photos", MAX_PHOTOS)(req, res, err => {
    if (!err) return next();
    if (err.code === "LIMIT_FILE_SIZE") return next(new HttpError(413, "Each photo must be 2 MB or smaller."));
    if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
      return next(unprocessable({ photos: `Send up to ${MAX_PHOTOS} photos in the "photos" field.` }));
    }
    next(badRequest("The upload could not be read."));
  });
}

requestsRouter.post("/:id/photos", (req, res, next) => {
  // Check permission before reading the files
  if (!canAddPhoto(req.user, req.doc)) {
    const doc = req.doc;
    if (doc.photos.length >= MAX_PHOTOS) return next(conflict(`A request can have at most ${MAX_PHOTOS} photos.`));
    if (doc.status === "Closed") return next(conflict("Photos cannot be added to a closed request."));
    return next(forbidden("Only the reporter, the technician on the job or staff can add photos."));
  }
  next();
}, receivePhotos, async (req, res) => {
  const doc = req.doc;
  const files = req.files ?? [];
  if (!files.length) throw unprocessable({ photos: "Choose at least one photo." });
  if (doc.photos.length + files.length > MAX_PHOTOS) {
    throw conflict(`A request can have at most ${MAX_PHOTOS} photos (it has ${doc.photos.length}).`);
  }

  // Check the real file type from its bytes before saving anything
  const typed = files.map(f => ({ file: f, mime: sniffImageType(f.buffer) }));
  const bad = typed.find(t => !t.mime);
  if (bad) throw new HttpError(415, `${bad.file.originalname || "A file"} is not a JPEG, PNG or WebP image.`);

  for (const { file, mime } of typed) {
    const stored = await savePhoto(file.buffer, mime);
    doc.photos.push({ file: stored, mime, size: file.size, uploadedBy: req.user._id });
  }
  doc.activity.push({ type: "photo", text: `Added ${files.length} photo${files.length === 1 ? "" : "s"}`, ...activityBy(req.user) });
  await doc.save();
  await sendDetail(res, doc, req.user, 201);
});

requestsRouter.get("/:id/photos/:photoId", (req, res) => {
  const photo = req.doc.photos.id(req.params.photoId);
  if (!photo) throw notFound("Photo not found.");
  res.set("Content-Type", photo.mime);
  res.set("Cache-Control", "private, max-age=3600");
  res.set("X-Content-Type-Options", "nosniff");
  res.sendFile(photoPath(photo.file));
});

requestsRouter.delete("/:id/photos/:photoId", async (req, res) => {
  const doc = req.doc;
  const photo = doc.photos.id(req.params.photoId);
  if (!photo) throw notFound("Photo not found.");
  if (!canDeletePhoto(req.user, photo)) throw forbidden("Only the person who added the photo or staff can remove it.");
  const file = photo.file;
  photo.deleteOne();
  await doc.save();
  await removePhoto(file);
  res.status(204).end();
});

/* ---------- Delete ---------- */

requestsRouter.delete("/:id", async (req, res) => {
  if (!canDelete(req.user, req.doc)) {
    throw forbidden(isManager(req.user) ? "Not allowed." : "You can only delete your own requests while they are Open.");
  }
  const files = req.doc.photos.map(p => p.file);
  await req.doc.deleteOne();
  await Promise.all(files.map(removePhoto));
  res.status(204).end();
});
