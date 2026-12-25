// Badges.jsx: small coloured labels used on cards and the detail page.
// Each badge says its meaning in words, so colour is never the only signal.
import { slug } from "../lib/format.js";

export const PriorityBadge = ({ priority }) => <span className={`badge priority-${slug(priority)}`}>{priority}</span>;

export const StatusBadge = ({ status }) => <span className={`badge status-${slug(status)}`}>{status}</span>;

export function RequestBadges({ request }) {
  const p = request.permissions;
  return (
    <div className="badges">
      <PriorityBadge priority={request.priority} />
      <StatusBadge status={request.status} />
      {request.safety && <span className="badge badge-safety">Safety</span>}
      {p.isMine && <span className="badge badge-mine">Yours</span>}
      {p.isAssignedToMe && <span className="badge badge-staff">Your job</span>}
      {p.isAffected && <span className="badge badge-mine">Affects you</span>}
    </div>
  );
}
