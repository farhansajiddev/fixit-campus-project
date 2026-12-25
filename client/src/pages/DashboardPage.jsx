// DashboardPage.jsx: summary, the report form and the searchable tracker.
import { useCallback, useEffect, useState } from "react";
import { api, downloadFile, toQuery } from "../lib/api.js";
import { plural, todayISO } from "../lib/format.js";
import { useDebounced, useStoredState } from "../lib/hooks.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useApp } from "../context/AppContext.jsx";
import SummaryPanel from "../components/SummaryPanel.jsx";
import RequestForm from "../components/RequestForm.jsx";
import FilterBar, { DEFAULT_FILTERS } from "../components/FilterBar.jsx";
import RequestCard from "../components/RequestCard.jsx";
import Pagination from "../components/Pagination.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";

const PAGE_SIZE = 12;

export default function DashboardPage() {
  const { user, isManager, isTechnician } = useAuth();
  const { showToast } = useApp();
  const [technicians, setTechnicians] = useState([]);
  const [exporting, setExporting] = useState(false);

  // Summary view
  const [summary, setSummary] = useState(null);
  const [summaryError, setSummaryError] = useState("");

  // Tracker list
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sort, setSort] = useStoredState("fixit-sort", "newest");   // non-sensitive preference
  const [mine, setMine] = useStoredState("fixit-mine-only", false); // non-sensitive preference
  const [page, setPage] = useState(1);
  const [list, setList] = useState({ state: "loading", items: [], meta: null, error: "" });
  const [reloadKey, setReloadKey] = useState(0);
  const q = useDebounced(filters.q.trim(), 300);

  const loadSummary = useCallback(async () => {
    setSummaryError("");
    try {
      const { data } = await api("/requests/summary");
      setSummary(data);
    } catch (err) {
      setSummaryError(err.message);
    }
  }, []);

  useEffect(() => { loadSummary(); }, [loadSummary, reloadKey]);

  // Reload the list whenever a filter, the sort or the page changes
  useEffect(() => {
    const controller = new AbortController();
    setList(current => ({ ...current, state: "loading", error: "" }));
    const query = toQuery({ ...filters, q, sort, mine, page, limit: PAGE_SIZE });
    api(`/requests${query}`, { signal: controller.signal })
      .then(({ data, meta }) => setList({ state: "ready", items: data, meta, error: "" }))
      .catch(err => {
        if (err.name !== "AbortError") setList({ state: "error", items: [], meta: null, error: err.message });
      });
    return () => controller.abort(); // a newer search replaces an older one
  }, [filters.status, filters.category, filters.priority, filters.building, filters.assignee, filters.overdue, q, sort, mine, page, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Staff and admin can filter by technician
  useEffect(() => {
    if (!isManager) return;
    api("/users/technicians").then(({ data }) => setTechnicians(data)).catch(() => setTechnicians([]));
  }, [isManager, reloadKey]);

  async function exportCSV() {
    setExporting(true);
    try {
      await downloadFile(`/requests/export.csv${toQuery({ ...filters, q, sort, mine })}`, `fixit-requests-${todayISO()}.csv`);
      showToast("CSV downloaded");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setExporting(false);
    }
  }

  const changeFilters = next => { setFilters(next); setPage(1); };
  const clearFilters = () => { setFilters(DEFAULT_FILTERS); setMine(false); setPage(1); };
  const reload = () => setReloadKey(k => k + 1);

  function pickStat(key) {
    const next = { ...DEFAULT_FILTERS };
    if (key === "overdue") next.overdue = true;
    else if (key !== "all") next.status = key;
    changeFilters(next);
    setMine(false);
    document.getElementById("tracker")?.scrollIntoView({ behavior: "smooth" });
  }

  const hasFilters = mine || JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS);

  return (
    <main id="main">
      <section className="intro" aria-labelledby="intro-title">
        <div className="container">
          <h1 id="intro-title">Hello, {user.name.split(" ")[0]}</h1>
          <p className="lead">
            {isManager
              ? "Assign new requests to a technician, watch what is overdue, and see the trends on the Analytics page."
              : isTechnician
                ? "Your jobs are under My jobs. Open a request to start work, add photos and mark it resolved."
                : "Report a problem, then follow it until it is fixed. If someone has already reported it, press \"Me too\" instead."}
          </p>
          <h2 className="visually-hidden">Summary</h2>
          <SummaryPanel summary={summary} error={summaryError} onRetry={loadSummary} onPick={pickStat} role={user.role} />
        </div>
      </section>

      <div className="container layout">
        <section className="panel form-panel" id="new-request" aria-labelledby="form-title">
          <h2 id="form-title">Report a problem</h2>
          <p className="hint">Reporting as <strong>{user.name}</strong>. Fields marked * are required.</p>
          <RequestForm onSaved={reload} />
        </section>

        <section className="panel tracker-panel" id="tracker" aria-labelledby="tracker-title">
          <div className="tracker-head">
            <h2 id="tracker-title">Request tracker</h2>
            <div className="tracker-tools">
              {isManager && (
                <button type="button" className="btn btn-small btn-ghost" onClick={exportCSV} disabled={exporting}>
                  {exporting ? "Exporting…" : "Export CSV"}
                </button>
              )}
              <button type="button" className="btn btn-small btn-ghost" onClick={reload}>Refresh</button>
            </div>
          </div>

          <FilterBar filters={filters} onChange={changeFilters} sort={sort} onSortChange={s => { setSort(s); setPage(1); }}
                     mine={mine} onMineChange={m => { setMine(m); setPage(1); }} onClear={clearFilters} technicians={technicians} />

          <p className="result-count" aria-live="polite">
            {list.state === "ready" && `${plural(list.meta.total, "request")} found`}
          </p>

          {list.state === "loading" && <LoadingState label="Loading requests…" />}
          {list.state === "error" && <ErrorState message={list.error} onRetry={reload} />}
          {list.state === "ready" && list.items.length === 0 && (
            hasFilters
              ? <EmptyState title="No requests match these filters." hint="Try a different search, or clear the filters." actionLabel="Clear filters" onAction={clearFilters} />
              : <EmptyState title="No requests yet." hint="Use the form to report the first one." />
          )}
          {list.state === "ready" && list.items.length > 0 && (
            <>
              <ul className="request-list">
                {list.items.map(r => <RequestCard key={r.id} request={r} />)}
              </ul>
              <Pagination page={list.meta.page} pages={list.meta.pages} onPage={setPage} />
            </>
          )}
        </section>
      </div>
    </main>
  );
}
