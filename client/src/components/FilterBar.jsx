// FilterBar.jsx: search, filters and sort for the tracker (the server does the filtering).
import { useApp } from "../context/AppContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";

export const DEFAULT_FILTERS = {
  q: "", status: "all", category: "all", priority: "all", building: "all", assignee: "all", overdue: false
};

export default function FilterBar({ filters, onChange, sort, onSortChange, mine, onMineChange, onClear, technicians = [] }) {
  const { meta } = useApp();
  const { isManager, isTechnician } = useAuth();
  const set = (name, value) => onChange({ ...filters, [name]: value });

  const select = (name, label, allLabel, options) => (
    <div className="field">
      <label htmlFor={`filter-${name}`}>{label}</label>
      <select id={`filter-${name}`} value={filters[name]} onChange={e => set(name, e.target.value)}>
        <option value="all">{allLabel}</option>
        {options.map(o => (typeof o === "string" ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
    </div>
  );

  const assigneeOptions = [
    { value: "none", label: "Unassigned" },
    ...(isTechnician ? [{ value: "me", label: "Assigned to me" }] : []),
    ...technicians.map(t => ({ value: t.id, label: t.name }))
  ];

  return (
    <form className="filters filters-wide" role="search" aria-label="Filter requests" onSubmit={e => e.preventDefault()}>
      <div className="field filter-search">
        <label htmlFor="filter-q">Search</label>
        <input id="filter-q" type="search" placeholder="REQ number, title, room, description…" maxLength={60}
               value={filters.q} onChange={e => set("q", e.target.value)} />
      </div>
      {select("status", "Status", "All statuses", [{ value: "active", label: "Needs work (not resolved)" }, ...meta.statuses])}
      {select("category", "Category", "All categories", meta.categories)}
      {select("priority", "Priority", "All priorities", [...meta.priorities].reverse())}
      {select("building", "Building", "All buildings", meta.buildings)}
      {(isManager || isTechnician) && select("assignee", "Assigned to", "Anyone", assigneeOptions)}
      <div className="field">
        <label htmlFor="filter-sort">Sort by</label>
        <select id="filter-sort" value={sort} onChange={e => onSortChange(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="priority">Priority (urgent first)</option>
          <option value="due">Due date (soonest first)</option>
          <option value="affected">Most people affected</option>
        </select>
      </div>
      <div className="field filter-end">
        <label className="check"><input type="checkbox" checked={filters.overdue} onChange={e => set("overdue", e.target.checked)} /> Overdue only</label>
        <label className="check"><input type="checkbox" checked={mine} onChange={e => onMineChange(e.target.checked)} /> Reported by me</label>
        <button type="button" className="btn btn-small btn-ghost" onClick={onClear}>Clear filters</button>
      </div>
    </form>
  );
}
