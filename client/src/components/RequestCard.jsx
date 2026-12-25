// RequestCard.jsx: one request in a list.
import { Link } from "react-router-dom";
import { dueNote, formatDate, plural } from "../lib/format.js";
import { RequestBadges } from "./Badges.jsx";

export default function RequestCard({ request: r }) {
  const done = r.status === "Resolved" || r.status === "Closed";
  const classes = ["card", r.isOverdue && "is-overdue", done && "is-resolved"].filter(Boolean).join(" ");
  return (
    <li className={classes}>
      <div className="card-top">
        <span className="card-id">{r.code}</span>
        <RequestBadges request={r} />
      </div>
      <h3 className="card-title">
        <Link to={`/requests/${r.id}`} className="card-link">{r.title}</Link>
      </h3>
      <p className="card-where">{r.category} · {r.building}, {r.room}</p>
      <p className="card-desc">{r.description}</p>
      <dl className="card-meta">
        <div><dt>Reported</dt><dd>{formatDate(r.createdDate)} by {r.reporter?.name ?? "unknown"}</dd></div>
        <div className={r.isOverdue ? "meta-overdue" : ""}>
          <dt>Target</dt><dd>{formatDate(r.dueDate)} ({dueNote(r.daysLeft)})</dd>
        </div>
        <div><dt>Assigned</dt><dd>{r.assignee?.name ?? "Not yet"}</dd></div>
      </dl>
      {(r.affectedCount > 0 || r.photoCount > 0 || r.commentCount > 0) && (
        <p className="card-counts">
          {r.affectedCount > 0 && <span>{r.affectedCount + 1} people affected</span>}
          {r.photoCount > 0 && <span>{plural(r.photoCount, "photo")}</span>}
          {r.commentCount > 0 && <span>{plural(r.commentCount, "comment")}</span>}
        </p>
      )}
    </li>
  );
}
