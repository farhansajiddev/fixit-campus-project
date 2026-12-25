// AnalyticsPage.jsx: how the facilities office is doing against the target dates (staff and admin).
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, downloadFile } from "../lib/api.js";
import { todayISO } from "../lib/format.js";
import { useApp } from "../context/AppContext.jsx";
import { BarRows, WeeklyChart } from "../components/Charts.jsx";
import { ErrorState, LoadingState } from "../components/States.jsx";

const pct = v => (v === null ? "–" : `${v}%`);
const days = v => (v === null ? "–" : `${v} d`);

function Kpi({ label, value, note, tone }) {
  return (
    <div className={`kpi${tone ? ` kpi-${tone}` : ""}`}>
      <span className="kpi-value">{value}</span>
      <span className="kpi-label">{label}</span>
      {note && <span className="kpi-note">{note}</span>}
    </div>
  );
}

export default function AnalyticsPage() {
  const { showToast } = useApp();
  const [weeks, setWeeks] = useState(8);
  const [state, setState] = useState({ status: "loading", data: null, error: "" });

  const load = useCallback(async () => {
    setState(s => ({ ...s, status: "loading", error: "" }));
    try {
      const { data } = await api(`/analytics?weeks=${weeks}`);
      setState({ status: "ready", data, error: "" });
    } catch (err) {
      setState({ status: "error", data: null, error: err.message });
    }
  }, [weeks]);

  useEffect(() => { load(); }, [load]);

  async function exportAll() {
    try {
      await downloadFile("/requests/export.csv", `fixit-requests-${todayISO()}.csv`);
      showToast("CSV downloaded");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  const d = state.data;

  return (
    <main id="main" className="container page-pad analytics">
      <div className="page-head">
        <div>
          <h1>Analytics</h1>
          <p className="lead-dark">How the facilities office is doing against the target dates (Urgent 1 day, High 3, Medium 7, Low 14).</p>
        </div>
        <div className="page-tools">
          <label htmlFor="weeks">Period</label>
          <select id="weeks" value={weeks} onChange={e => setWeeks(Number(e.target.value))}>
            <option value={4}>Last 4 weeks</option>
            <option value={8}>Last 8 weeks</option>
            <option value={12}>Last 12 weeks</option>
            <option value={26}>Last 26 weeks</option>
          </select>
          <button type="button" className="btn btn-small btn-ghost" onClick={exportAll}>Export all as CSV</button>
        </div>
      </div>

      {state.status === "loading" && !d && <LoadingState label="Working out the figures…" />}
      {state.status === "error" && <ErrorState message={state.error} onRetry={load} />}

      {d && (
        <div aria-busy={state.status === "loading"}>
          <section className="kpis" aria-label="Headline figures">
            <Kpi label="Resolved on time" value={pct(d.onTimeRate)} note={`${d.resolved} resolved in the period`}
                 tone={d.onTimeRate === null ? "" : d.onTimeRate >= 80 ? "good" : d.onTimeRate >= 60 ? "warn" : "bad"} />
            <Kpi label="Average time to resolve" value={days(d.averageResolutionDays)} />
            <Kpi label="Reporter satisfaction" value={d.satisfaction.average === null ? "–" : `${d.satisfaction.average} / 5`}
                 note={`${d.satisfaction.responses} rating${d.satisfaction.responses === 1 ? "" : "s"}`} />
            <Kpi label="Reopened after a fix" value={pct(d.reopenRate)} />
          </section>

          <section className="panel analytics-panel" aria-labelledby="weekly-title">
            <h2 id="weekly-title">Created and resolved per week</h2>
            <WeeklyChart weeks={d.weekly} />
          </section>

          <div className="analytics-grid">
            <section className="panel analytics-panel" aria-labelledby="active-title">
              <h2 id="active-title">Open work by priority</h2>
              <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th scope="col">Priority</th><th scope="col">Needs work</th><th scope="col">Overdue</th></tr></thead>
                <tbody>
                  {d.activeByPriority.map(r => (
                    <tr key={r.priority}>
                      <th scope="row">{r.priority}</th>
                      <td>{r.active}</td>
                      <td className={r.overdue ? "cell-bad" : ""}>{r.overdue}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </section>

            <section className="panel analytics-panel" aria-labelledby="sat-title">
              <h2 id="sat-title">Ratings from reporters</h2>
              <BarRows label="Number of ratings by stars" rows={[...d.satisfaction.counts].reverse().map(c => ({ label: `${c.rating} ★`, value: c.count, color: "var(--accent)" }))} />
            </section>
          </div>

          <section className="panel analytics-panel" aria-labelledby="cat-title">
            <h2 id="cat-title">By category</h2>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th scope="col">Category</th><th scope="col">Resolved</th><th scope="col">Average time</th><th scope="col">On time</th></tr></thead>
                <tbody>
                  {d.byCategory.map(c => (
                    <tr key={c.category}>
                      <th scope="row">{c.category}</th>
                      <td>{c.resolved}</td>
                      <td>{days(c.averageDays)}</td>
                      <td className={c.onTimeRate !== null && c.onTimeRate < 60 ? "cell-bad" : ""}>{pct(c.onTimeRate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <div className="analytics-grid">
            <section className="panel analytics-panel" aria-labelledby="tech-title">
              <h2 id="tech-title">Technicians</h2>
              <div className="table-scroll">
                <table className="data-table">
                  <thead><tr><th scope="col">Name</th><th scope="col">Active jobs</th><th scope="col">Resolved</th><th scope="col">Average</th><th scope="col">On time</th></tr></thead>
                  <tbody>
                    {d.technicians.map(t => (
                      <tr key={t.id}>
                        <th scope="row">{t.name}{!t.active && " (inactive)"}</th>
                        <td>{t.activeJobs}</td>
                        <td>{t.resolved}</td>
                        <td>{days(t.averageDays)}</td>
                        <td>{pct(t.onTimeRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="panel analytics-panel" aria-labelledby="affected-title">
              <h2 id="affected-title">Affecting the most people</h2>
              {d.mostAffected.length === 0
                ? <p className="hint">No open request has extra affected users.</p>
                : (
                  <ol className="affected-list">
                    {d.mostAffected.map(r => (
                      <li key={r.id}>
                        <Link to={`/requests/${r.id}`}>{r.code} {r.title}</Link>
                        <span className="hint"> {r.affectedCount + 1} people · {r.status}</span>
                      </li>
                    ))}
                  </ol>
                )}
            </section>
          </div>
          <p className="hint">Period: {d.period.from} to {d.period.to}. "On time" means resolved before the end of the target day.</p>
        </div>
      )}
    </main>
  );
}
