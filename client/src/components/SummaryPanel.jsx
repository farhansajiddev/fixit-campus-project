// SummaryPanel.jsx: the summary view (counts, overdue, per-category and per-building bars).
import { LoadingState, ErrorState } from "./States.jsx";

function BarList({ title, rows }) {
  const max = Math.max(1, ...rows.map(r => r.count));
  return (
    <div className="breakdown">
      <h3>{title}</h3>
      {rows.length === 0 ? (
        <p className="bar-empty">Nothing unresolved.</p>
      ) : (
        <ul className="bars">
          {rows.map(row => (
            <li className="bar-row" key={row.label}>
              <span className="bar-label">{row.label}</span>
              <span className="bar-track"><span className="bar-fill" style={{ width: `${(row.count / max) * 100}%` }} /></span>
              <span className="bar-value">{row.count}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function SummaryPanel({ summary, error, onRetry, onPick, role }) {
  if (error) return <ErrorState message={error} onRetry={onRetry} />;
  if (!summary) return <div className="summary-loading"><LoadingState label="Loading summary…" /></div>;

  const personal = role === "technician"
    ? `You have ${summary.assignedToMe} active job${summary.assignedToMe === 1 ? "" : "s"}.`
    : role === "student" ? `You have ${summary.mineActive} active request${summary.mineActive === 1 ? "" : "s"}.` : "";

  const stats = [
    { key: "active", label: "Need work", value: summary.active, className: "" },
    { key: "Open", label: "Unassigned", value: summary.unassigned, className: "stat-open" },
    { key: "In progress", label: "In progress", value: summary.byStatus["In progress"], className: "stat-progress" },
    { key: "overdue", label: "Overdue", value: summary.overdue, className: "stat-overdue" },
    { key: "Resolved", label: "Resolved", value: summary.byStatus.Resolved, className: "stat-resolved" },
    { key: "Closed", label: "Closed", value: summary.byStatus.Closed, className: "stat-resolved" }
  ];

  return (
    <div className="summary-grid">
      <div>
        <ul className="stats" aria-label="Request counts. Select a count to filter the tracker.">
          {stats.map(stat => (
            <li key={stat.key}>
              <button type="button" className={`stat ${stat.className}`} onClick={() => onPick(stat.key)}>
                <span className="stat-num">{stat.value}</span>
                <span className="stat-label">{stat.label}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="summary-note">
          {summary.averageResolutionDays === null
            ? "No resolved requests yet."
            : `Requests are resolved in ${summary.averageResolutionDays} days on average.`}
          {" "}{personal}
        </p>
      </div>
      <BarList title="Unresolved by category" rows={summary.unresolvedByCategory.map(r => ({ label: r.category, count: r.count }))} />
      <BarList title="Unresolved by building" rows={summary.unresolvedByBuilding.map(r => ({ label: r.building, count: r.count }))} />
    </div>
  );
}
