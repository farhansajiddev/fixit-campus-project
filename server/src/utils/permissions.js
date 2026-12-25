// permissions.js: who may do what. Every route checks these on the server;
// the client only uses them to decide which buttons to show.
import { ACTIVE_STATUSES, MANAGER_ROLES, MAX_PHOTOS, TRANSITIONS } from "../constants.js";

const idOf = value => String(value?._id ?? value);

export const isManager = user => MANAGER_ROLES.includes(user?.role);   // staff or admin
export const isAdmin = user => user?.role === "admin";
export const isTechnician = user => user?.role === "technician";

export const ownsRequest = (user, request) => idOf(request.owner) === idOf(user._id);
export const isAssignee = (user, request) => Boolean(request.assignee) && idOf(request.assignee) === idOf(user._id);
export const isAffected = (user, request) => request.affected.some(id => idOf(id) === idOf(user._id));

/** Owners edit their own request while it is still Open. */
export const canEdit = (user, request) => ownsRequest(user, request) && request.status === "Open";

/** Owners delete while Open; staff and admin delete anything. */
export const canDelete = (user, request) => isManager(user) || canEdit(user, request);

/**
 * Lifecycle actions:
 *   assign  — staff/admin
 *   start   — the assigned technician, or staff/admin
 *   resolve — the assigned technician, or staff/admin
 *   close   — the reporter (with optional feedback), or staff/admin
 *   reopen  — the reporter, or staff/admin
 */
export function canTransition(user, request, action) {
  const rule = TRANSITIONS[action];
  if (!rule || !rule.from.includes(request.status)) return false;
  switch (action) {
    case "assign": return isManager(user);
    case "start":
    case "resolve": return isManager(user) || isAssignee(user, request);
    case "close":
    case "reopen": return isManager(user) || ownsRequest(user, request);
    default: return false;
  }
}

/** The reporter, the technician on the job, anyone who said "me too", and staff/admin can comment. */
export const canComment = (user, request) =>
  isManager(user) || ownsRequest(user, request) || isAssignee(user, request) || isAffected(user, request);

/** "Me too": anyone except the reporter, while the request still needs work. */
export const canJoin = (user, request) =>
  ACTIVE_STATUSES.includes(request.status) && !ownsRequest(user, request) && !isAffected(user, request);

/** Photos: the reporter, the technician on the job, or staff/admin; not after closing. */
export const canAddPhoto = (user, request) =>
  request.status !== "Closed" &&
  request.photos.length < MAX_PHOTOS &&
  (isManager(user) || ownsRequest(user, request) || isAssignee(user, request));

export const canDeletePhoto = (user, photo) => isManager(user) || idOf(photo.uploadedBy) === idOf(user._id);
