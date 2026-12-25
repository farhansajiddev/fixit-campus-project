// Charts.jsx: small SVG charts for the analytics page (no chart library).
// Each chart has a text alternative: an aria-label summary and a visually hidden data table.

const COLORS = { created: "var(--medium)", resolved: "var(--ok)" };

function shortWeek(iso) {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]}`;
}

/** Grouped bars: created vs resolved per week. */
export function WeeklyChart({ weeks }) {
  const W = 640, H = 240, left = 36, right = 12, top = 16, bottom = 40;
  const max = Math.max(1, ...weeks.flatMap(w => [w.created, w.resolved]));
  const step = Math.max(1, Math.ceil(max / 4));
  const yMax = step * 4;
  const plotW = W - left - right, plotH = H - top - bottom;
  const slot = plotW / weeks.length, bar = Math.min(22, slot / 3);
  const y = v => top + plotH - (v / yMax) * plotH;
  const totalCreated = weeks.reduce((s, w) => s + w.created, 0);
  const totalResolved = weeks.reduce((s, w) => s + w.resolved, 0);

  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img"
           aria-label={`Requests created and resolved per week: ${totalCreated} created, ${totalResolved} resolved over ${weeks.length} weeks`}>
        {[0, 1, 2, 3, 4].map(i => (
          <g key={i}>
            <line x1={left} x2={W - right} y1={y(i * step)} y2={y(i * step)} className="chart-grid" />
            <text x={left - 8} y={y(i * step) + 4} textAnchor="end" className="chart-tick">{i * step}</text>
          </g>
        ))}
        {weeks.map((w, i) => {
          const cx = left + slot * i + slot / 2;
          return (
            <g key={w.week}>
              <rect x={cx - bar - 1} y={y(w.created)} width={bar} height={y(0) - y(w.created)} rx="3" fill={COLORS.created}>
                <title>{`Week of ${shortWeek(w.week)}: ${w.created} created`}</title>
              </rect>
              <rect x={cx + 1} y={y(w.resolved)} width={bar} height={y(0) - y(w.resolved)} rx="3" fill={COLORS.resolved}>
                <title>{`Week of ${shortWeek(w.week)}: ${w.resolved} resolved`}</title>
              </rect>
              <text x={cx} y={H - bottom + 18} textAnchor="middle" className="chart-tick">{shortWeek(w.week)}</text>
            </g>
          );
        })}
        <line x1={left} x2={W - right} y1={y(0)} y2={y(0)} className="chart-axis" />
      </svg>
      <figcaption className="chart-legend">
        <span><i style={{ background: COLORS.created }} /> Created</span>
        <span><i style={{ background: COLORS.resolved }} /> Resolved</span>
      </figcaption>
      <table className="visually-hidden">
        <caption>Requests per week</caption>
        <thead><tr><th>Week of</th><th>Created</th><th>Resolved</th></tr></thead>
        <tbody>{weeks.map(w => <tr key={w.week}><td>{w.week}</td><td>{w.created}</td><td>{w.resolved}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}

/** Horizontal bars with a label and value on each row. */
export function BarRows({ rows, max, format = v => v, label }) {
  const top = Math.max(1, max ?? Math.max(...rows.map(r => r.value ?? 0)));
  return (
    <ul className="hbars" aria-label={label}>
      {rows.map(r => (
        <li key={r.label} className="hbar-row">
          <span className="hbar-label">{r.label}</span>
          <span className="hbar-track"><span className="hbar-fill" style={{ width: `${((r.value ?? 0) / top) * 100}%`, background: r.color }} /></span>
          <span className="hbar-value">{r.value === null || r.value === undefined ? "–" : format(r.value)}</span>
        </li>
      ))}
    </ul>
  );
}
