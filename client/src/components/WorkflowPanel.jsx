// WorkflowPanel.jsx: the lifecycle actions this user is allowed on this request.
// The server sends permissions.actions (assign | start | resolve | close | reopen) and checks again.
import { useEffect, useState } from "react";
import { api } from "../lib/api.js";
import { useApp } from "../context/AppContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";

const LABEL = { assign: "Assign", start: "Start work", resolve: "Mark resolved", close: "Close request", reopen: "Reopen" };

function Stars({ value, onChange }) {
  return (
    <fieldset className="stars">
      <legend>How happy are you with the fix? (optional)</legend>
      {[1, 2, 3, 4, 5].map(n => (
        <label key={n} className={n <= value ? "star is-on" : "star"}>
          <input type="radio" name="rating" value={n} checked={value === n} onChange={() => onChange(n)} />
          <span aria-hidden="true">★</span>
          <span className="visually-hidden">{n} out of 5</span>
        </label>
      ))}
      {value > 0 && <button type="button" className="link-quiet" onClick={() => onChange(0)}>Clear</button>}
    </fieldset>
  );
}

export default function WorkflowPanel({ request, onChanged }) {
  const { showToast } = useApp();
  const { isManager } = useAuth();
  const actions = request.permissions.actions;
  const [action, setAction] = useState(actions[0] ?? "");
  const [technicians, setTechnicians] = useState([]);
  const [assigneeId, setAssigneeId] = useState("");
  const [note, setNote] = useState("");
  const [rating, setRating] = useState(0);
  const [feedback, setFeedback] = useState("");
  const [errors, setErrors] = useState({});
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { setAction(actions[0] ?? ""); }, [request.status]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!actions.includes("assign")) return;
    api("/users/technicians")
      .then(({ data }) => {
        setTechnicians(data);
        setAssigneeId(current => current || data.find(t => t.id !== request.assignee?.id)?.id || "");
      })
      .catch(err => setError(err.message));
  }, [actions.join(), request.assignee?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!actions.length) return null;

  const isOwnerClosing = action === "close" && request.permissions.isMine;

  async function handleSubmit(event) {
    event.preventDefault();
    setErrors({});
    setError("");
    setSaving(true);
    try {
      const body = { action, note };
      if (action === "assign") body.assigneeId = assigneeId;
      if (isOwnerClosing) Object.assign(body, { rating: rating || null, feedback });
      const { data } = await api(`/requests/${request.id}/transitions`, { method: "POST", body });
      showToast(action === "assign" ? `${data.code} assigned to ${data.assignee.name}` : `${data.code} is now ${data.status}`);
      setNote("");
      setRating(0);
      setFeedback("");
      onChanged(data);
    } catch (err) {
      if (err.status === 422) setErrors(err.fields);
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const noteLabel = {
    assign: "Note for the technician (optional)",
    start: "Note (optional)",
    resolve: "What was done? (optional)",
    close: "Note (optional)",
    reopen: "Why is it being reopened? (required)"
  }[action];

  return (
    <form className="status-control" onSubmit={handleSubmit}>
      <h3>Next step {isManager && <span className="badge badge-staff">Staff</span>}</h3>

      {actions.length > 1 && (
        <div className="segmented" role="radiogroup" aria-label="Choose an action">
          {actions.map(a => (
            <label key={a} className={a === action ? "is-on" : ""}>
              <input type="radio" name="action" value={a} checked={a === action} onChange={() => setAction(a)} />
              {LABEL[a]}
            </label>
          ))}
        </div>
      )}

      {action === "assign" && (
        <div className="field">
          <label htmlFor="assignee">Technician</label>
          <select id="assignee" value={assigneeId} onChange={e => setAssigneeId(e.target.value)}
                  aria-invalid={errors.assigneeId ? true : undefined}>
            {technicians.length === 0 && <option value="">No active technicians</option>}
            {technicians.map(t => (
              <option key={t.id} value={t.id} disabled={t.id === request.assignee?.id}>
                {t.name} ({t.activeJobs} active job{t.activeJobs === 1 ? "" : "s"}){t.id === request.assignee?.id ? ", current" : ""}
              </option>
            ))}
          </select>
          {errors.assigneeId && <small className="field-error">{errors.assigneeId}</small>}
        </div>
      )}

      {isOwnerClosing && (
        <>
          <Stars value={rating} onChange={setRating} />
          <div className="field">
            <label htmlFor="feedback">Feedback (optional)</label>
            <input id="feedback" type="text" maxLength={300} value={feedback} onChange={e => setFeedback(e.target.value)}
                   placeholder="e.g. Fixed the same day" />
            {errors.feedback && <small className="field-error">{errors.feedback}</small>}
          </div>
        </>
      )}

      {!isOwnerClosing && (
        <div className="field">
          <label htmlFor="status-note">{noteLabel}</label>
          <input id="status-note" type="text" maxLength={300} value={note} onChange={e => setNote(e.target.value)}
                 required={action === "reopen"} minLength={action === "reopen" ? 5 : undefined}
                 aria-invalid={errors.note ? true : undefined} />
          {errors.note && <small className="field-error">{errors.note}</small>}
        </div>
      )}

      {error && !Object.keys(errors).length && <p className="field-error" role="alert">{error}</p>}
      <button type="submit" className="btn btn-small btn-primary" disabled={saving || (action === "assign" && !assigneeId)}>
        {saving ? "Saving…" : LABEL[action]}
      </button>
    </form>
  );
}
