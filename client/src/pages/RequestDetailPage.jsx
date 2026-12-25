// RequestDetailPage.jsx: one request with its photos, activity timeline, comments, and the
// actions this user is allowed (edit/delete, "me too", lifecycle steps, feedback).
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api } from "../lib/api.js";
import { dueNote, formatDate } from "../lib/format.js";
import { useApp } from "../context/AppContext.jsx";
import { RequestBadges } from "../components/Badges.jsx";
import RequestForm from "../components/RequestForm.jsx";
import WorkflowPanel from "../components/WorkflowPanel.jsx";
import PhotoPanel from "../components/PhotoPanel.jsx";
import { CommentForm, Timeline } from "../components/Timeline.jsx";
import { Alert, ErrorState, LoadingState } from "../components/States.jsx";

function Stars({ rating }) {
  return (
    <span className="stars-read" aria-label={`${rating} out of 5`}>
      {"★★★★★".slice(0, rating)}<span className="stars-off">{"★★★★★".slice(rating)}</span>
    </span>
  );
}

export default function RequestDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useApp();
  const [state, setState] = useState({ status: "loading", request: null, error: "", code: 0 });
  const [editing, setEditing] = useState(false);
  const [actionError, setActionError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setState(s => ({ ...s, status: "loading", error: "" }));
    try {
      const { data } = await api(`/requests/${id}`);
      setState({ status: "ready", request: data, error: "", code: 200 });
    } catch (err) {
      setState({ status: "error", request: null, error: err.message, code: err.status });
    }
  }, [id]);

  useEffect(() => { load(); setEditing(false); }, [load]);

  const update = request => setState(s => ({ ...s, request }));

  async function run(label, fn) {
    setActionError("");
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const handleDelete = () => run("delete", async () => {
    const r = state.request;
    if (!window.confirm(`Delete ${r.code} "${r.title}"? This cannot be undone.`)) return;
    await api(`/requests/${r.id}`, { method: "DELETE" });
    showToast(`${r.code} deleted`);
    navigate("/", { replace: true });
  });

  const toggleAffected = join => run("affected", async () => {
    const r = state.request;
    const { data } = await api(`/requests/${r.id}/affected`, { method: join ? "POST" : "DELETE", body: join ? {} : undefined });
    showToast(join ? `Added you to ${r.code}` : `Removed you from ${r.code}`);
    update(data);
  });

  if (state.status === "loading" && !state.request) {
    return <main id="main" className="container detail-page"><LoadingState label="Loading request…" /></main>;
  }
  if (state.status === "error") {
    return (
      <main id="main" className="container detail-page">
        <p><Link to="/">← Back to dashboard</Link></p>
        <ErrorState message={state.code === 404 ? "This request does not exist, or it was deleted." : state.error}
                    onRetry={state.code === 404 ? undefined : load} />
      </main>
    );
  }

  const r = state.request;
  const p = r.permissions;
  const people = r.affectedCount + 1;

  return (
    <main id="main" className="container detail-page">
      <p className="back-link"><Link to="/">← Back to dashboard</Link></p>

      <div className="detail-grid">
        <div className="detail-col">
          <article className={`panel detail-main${r.isOverdue ? " is-overdue" : ""}`} aria-labelledby="detail-title">
            <div className="card-top">
              <span className="card-id">{r.code}</span>
              <RequestBadges request={r} />
            </div>

            {editing ? (
              <>
                <h1 id="detail-title" className="detail-title">Edit {r.code}</h1>
                <RequestForm initial={r} onSaved={data => { update(data); setEditing(false); }} onCancel={() => setEditing(false)} />
              </>
            ) : (
              <>
                <h1 id="detail-title" className="detail-title">{r.title}</h1>
                <p className="card-where">{r.category} · {r.building}, {r.room}</p>
                <p className="detail-desc">{r.description}</p>
                <dl className="card-meta detail-meta">
                  <div><dt>Reported</dt><dd>{formatDate(r.createdDate)} by {r.reporter?.name}</dd></div>
                  <div className={r.isOverdue ? "meta-overdue" : ""}><dt>Target</dt><dd>{formatDate(r.dueDate)} ({dueNote(r.daysLeft)})</dd></div>
                  <div><dt>Assigned</dt><dd>{r.assignee?.name ?? "Not yet assigned"}</dd></div>
                  <div><dt>Affected</dt><dd>{people === 1 ? "1 person (the reporter)" : `${people} people`}</dd></div>
                  {r.visitDate && <div><dt>Visit</dt><dd>{formatDate(r.visitDate)}</dd></div>}
                  {r.feedback && <div><dt>Rating</dt><dd><Stars rating={r.feedback.rating} />{r.feedback.text && ` "${r.feedback.text}"`}</dd></div>}
                </dl>

                {r.affectedUsers?.length > 0 && (
                  <p className="hint">Also affected: {r.affectedUsers.map(u => u.name).join(", ")}</p>
                )}

                <div className="card-actions">
                  {p.canJoin && (
                    <button type="button" className="btn btn-small btn-primary" onClick={() => toggleAffected(true)} disabled={busy}>
                      Me too: this affects me
                    </button>
                  )}
                  {p.canLeave && (
                    <button type="button" className="btn btn-small btn-ghost" onClick={() => toggleAffected(false)} disabled={busy}>
                      It no longer affects me
                    </button>
                  )}
                  {p.canEdit && <button type="button" className="btn btn-small btn-ghost" onClick={() => setEditing(true)}>Edit</button>}
                  {p.canDelete && (
                    <button type="button" className="btn btn-small btn-danger" onClick={handleDelete} disabled={busy}>Delete</button>
                  )}
                </div>
                {p.isMine && !p.canEdit && r.status !== "Closed" && (
                  <p className="hint">Work has started, so the details can no longer be edited. Add a comment instead.</p>
                )}
                <Alert type="error">{actionError}</Alert>
              </>
            )}
          </article>

          <div className="panel">
            <PhotoPanel request={r} onChanged={update} />
            {!r.photos?.length && !p.canAddPhoto && <p className="hint">No photos.</p>}
          </div>
        </div>

        <aside className="panel detail-side" aria-labelledby="activity-title">
          <WorkflowPanel request={r} onChanged={update} />
          <h2 id="activity-title">Activity</h2>
          <Timeline activity={r.activity} />
          {p.canComment
            ? <CommentForm requestId={r.id} onAdded={update} />
            : <p className="hint">The reporter, the technician on the job, affected users and staff can comment. Use "Me too" to join.</p>}
        </aside>
      </div>
    </main>
  );
}
