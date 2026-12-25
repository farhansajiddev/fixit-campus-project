// MyJobsPage.jsx: a technician's queue — active jobs first (most urgent at the top), then recent finished ones.
import { useCallback, useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useAuth } from "../context/AuthContext.jsx";
import RequestCard from "../components/RequestCard.jsx";
import { EmptyState, ErrorState, LoadingState } from "../components/States.jsx";

export default function MyJobsPage() {
  const { user } = useAuth();
  const [state, setState] = useState({ status: "loading", active: [], done: [], error: "" });

  const load = useCallback(async () => {
    setState(s => ({ ...s, status: "loading", error: "" }));
    try {
      const [active, done] = await Promise.all([
        api("/requests?assignee=me&status=active&sort=due&limit=100"),
        api("/requests?assignee=me&status=Resolved&sort=newest&limit=12")
      ]);
      setState({ status: "ready", active: active.data, done: done.data, error: "" });
    } catch (err) {
      setState({ status: "error", active: [], done: [], error: err.message });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const overdue = state.active.filter(r => r.isOverdue).length;

  return (
    <main id="main" className="container page-pad">
      <h1>My jobs</h1>
      <p className="lead-dark">
        {state.status === "ready"
          ? `${user.name}, you have ${state.active.length} active job${state.active.length === 1 ? "" : "s"}${overdue ? `, ${overdue} overdue` : ""}. The soonest target date is first.`
          : "Your assigned jobs, soonest target first."}
      </p>

      {state.status === "loading" && <LoadingState label="Loading your jobs…" />}
      {state.status === "error" && <ErrorState message={state.error} onRetry={load} />}
      {state.status === "ready" && (
        <>
          <section aria-labelledby="active-title" className="jobs-section">
            <h2 id="active-title">To do</h2>
            {state.active.length === 0
              ? <EmptyState title="No active jobs." hint="New jobs appear here when staff assign them to you." />
              : <ul className="request-list">{state.active.map(r => <RequestCard key={r.id} request={r} />)}</ul>}
          </section>
          <section aria-labelledby="done-title" className="jobs-section">
            <h2 id="done-title">Resolved, waiting for the reporter to close</h2>
            {state.done.length === 0
              ? <p className="hint">Nothing waiting.</p>
              : <ul className="request-list">{state.done.map(r => <RequestCard key={r.id} request={r} />)}</ul>}
          </section>
        </>
      )}
    </main>
  );
}
