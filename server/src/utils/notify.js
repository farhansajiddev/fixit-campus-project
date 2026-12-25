// notify.js: create in-app notifications for everyone involved, except the person who acted.
import { Notification } from "../models/Notification.js";

/**
 * @param {object} request  the request document
 * @param {object} actor    the user who did the action (never notified about their own action)
 * @param {Array}  users    user ids (or documents) to notify
 * @param {string} type     assigned | status | comment | affected | feedback
 * @param {string} text     short message, e.g. "REQ-1004 is now In progress"
 */
export async function notify(request, actor, users, type, text) {
  const actorId = String(actor._id);
  const ids = [...new Set(users.filter(Boolean).map(u => String(u._id ?? u)))].filter(id => id !== actorId);
  if (!ids.length) return;
  await Notification.insertMany(
    ids.map(user => ({ user, request: request._id, code: `REQ-${request.code}`, type, text: text.slice(0, 200) }))
  );
}

/** Everyone who follows a request: the reporter, the assignee and the affected users. */
export const followers = request => [request.owner, request.assignee, ...request.affected];
