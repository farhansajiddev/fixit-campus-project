// serialize.js: turn a request document into the JSON the client receives (for one user).
import {
  canAddPhoto, canComment, canDelete, canDeletePhoto, canEdit, canJoin, canTransition,
  isAffected, isAssignee, isManager, ownsRequest
} from "./permissions.js";
import { daysBetween, toISODate } from "./dates.js";
import { TRANSITIONS } from "../constants.js";

const person = p => (p && p.name ? { id: p._id.toString(), name: p.name } : null);

export function requestToJSON(doc, user, { withDetail = false } = {}) {
  const done = !doc.isActive;
  const daysLeft = done ? null : daysBetween(new Date(), doc.dueDate);

  const json = {
    id: doc._id.toString(),
    code: `REQ-${doc.code}`,
    title: doc.title,
    category: doc.category,
    building: doc.building,
    room: doc.room,
    priority: doc.priority,
    status: doc.status,
    safety: doc.safety,
    description: doc.description,
    visitDate: doc.visitDate ? toISODate(doc.visitDate) : null,
    reporter: person(doc.owner),
    assignee: person(doc.assignee),
    affectedCount: doc.affectedCount,
    photoCount: doc.photos.length,
    commentCount: doc.activity.filter(a => a.type === "comment").length,
    createdAt: doc.createdAt,
    createdDate: toISODate(doc.createdAt),
    dueDate: toISODate(doc.dueDate),
    daysLeft,
    isOverdue: !done && daysLeft < 0,
    resolvedAt: doc.resolvedAt,
    closedAt: doc.closedAt,
    feedback: doc.feedback?.rating ? { rating: doc.feedback.rating, text: doc.feedback.text ?? null } : null,
    permissions: {
      isMine: ownsRequest(user, doc),
      isAssignedToMe: isAssignee(user, doc),
      isAffected: isAffected(user, doc),
      canEdit: canEdit(user, doc),
      canDelete: canDelete(user, doc),
      canComment: canComment(user, doc),
      canJoin: canJoin(user, doc),
      canLeave: isAffected(user, doc),
      canAddPhoto: canAddPhoto(user, doc),
      actions: Object.keys(TRANSITIONS).filter(action => canTransition(user, doc, action))
    }
  };

  if (withDetail) {
    json.photos = doc.photos.map(p => ({
      id: p._id.toString(),
      url: `/api/requests/${doc._id}/photos/${p._id}`,
      mime: p.mime,
      size: p.size,
      at: p.at,
      canDelete: canDeletePhoto(user, p)
    }));
    json.activity = doc.activity.map(a => ({
      id: a._id.toString(),
      type: a.type,
      by: { id: a.by.toString(), name: a.byName, role: a.byRole },
      text: a.text ?? null,
      from: a.from ?? null,
      to: a.to ?? null,
      at: a.at
    }));
    // Staff see who else is affected; others see only the count
    if (isManager(user)) json.affectedUsers = doc.affected.map(u => person(u)).filter(Boolean);
  }
  return json;
}
