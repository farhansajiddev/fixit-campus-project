// RequestForm.jsx: create a new request, or edit an existing one (pass `initial`).
import { useState } from "react";
import { Link } from "react-router-dom";
import { api, uploadPhotos } from "../lib/api.js";
import { addDays, formatBytes, formatDate, plural, todayISO } from "../lib/format.js";
import { useApp } from "../context/AppContext.jsx";
import Field from "./Field.jsx";
import { Alert } from "./States.jsx";

const EMPTY = { title: "", category: "", building: "", room: "", priority: "", safety: false, description: "", visitDate: "" };

const fromRequest = r => ({
  title: r.title, category: r.category, building: r.building, room: r.room, priority: r.priority,
  safety: r.safety, description: r.description, visitDate: r.visitDate ?? ""
});

export default function RequestForm({ initial = null, onSaved, onCancel }) {
  const { meta, showToast } = useApp();
  const [form, setForm] = useState(initial ? fromRequest(initial) : EMPTY);
  const [fieldErrors, setFieldErrors] = useState({});
  const [message, setMessage] = useState(null); // { type, text, link? }
  const [saving, setSaving] = useState(false);
  const [photos, setPhotos] = useState([]);      // File objects, uploaded after the request is created
  const [photoError, setPhotoError] = useState("");
  const [fileKey, setFileKey] = useState(0);     // changing it clears the file input
  const editing = Boolean(initial);
  const today = todayISO();

  const set = (name, value) => {
    setForm(current => ({ ...current, [name]: value }));
    setFieldErrors(current => ({ ...current, [name]: undefined }));
  };

  // Rule: a safety hazard is always Urgent
  const priority = form.safety ? "Urgent" : form.priority;
  const slaDays = priority ? meta.slaDays[priority] : null;

  // Quick checks in the browser; the server checks the real file bytes again
  function choosePhotos(fileList) {
    const files = [...fileList];
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (files.length > meta.maxPhotos) return setPhotoError(`Choose up to ${meta.maxPhotos} photos.`), setPhotos([]);
    const bad = files.find(f => !allowed.includes(f.type));
    if (bad) return setPhotoError(`${bad.name} is not a JPEG, PNG or WebP image.`), setPhotos([]);
    const big = files.find(f => f.size > meta.maxPhotoBytes);
    if (big) return setPhotoError(`${big.name} is ${formatBytes(big.size)}; the limit is ${formatBytes(meta.maxPhotoBytes)}.`), setPhotos([]);
    setPhotoError("");
    setPhotos(files);
  }

  async function joinDuplicate(id, code) {
    try {
      await api(`/requests/${id}/affected`, { method: "POST", body: {} });
      showToast(`Added you to ${code}`);
      setMessage({ type: "success", text: `You are now on ${code} as an affected user. You will get its updates.`, link: { id, code } });
      setForm(EMPTY);
      onSaved?.();
    } catch (err) {
      setMessage({ type: "error", text: err.message, link: { id, code } });
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setMessage(null);
    setFieldErrors({});
    setSaving(true);
    try {
      const body = { ...form, priority };
      const { data } = editing
        ? await api(`/requests/${initial.id}`, { method: "PATCH", body })
        : await api("/requests", { method: "POST", body });
      showToast(editing ? `${data.code} saved` : `${data.code} submitted`);
      if (!editing) {
        let text = `${data.code} submitted. Target response: ${formatDate(data.dueDate)}.`;
        let type = "success";
        if (photos.length) {
          try {
            await uploadPhotos(data.id, photos);
            text += ` ${plural(photos.length, "photo")} attached.`;
          } catch (err) {
            type = "warning";
            text += ` The photos were not attached: ${err.message} You can add them on the request page.`;
          }
        }
        setForm(EMPTY);
        setPhotos([]);
        setFileKey(k => k + 1);
        setMessage({ type, text, link: data });
      }
      onSaved?.(data);
    } catch (err) {
      if (err.status === 422) {
        setFieldErrors(err.fields);
        setMessage({ type: "error", text: err.message });
      } else if (err.status === 409 && err.body.duplicateId) {
        setMessage({ type: "warning", text: err.message, link: { id: err.body.duplicateId, code: err.body.duplicateCode }, duplicate: true });
      } else {
        setMessage({ type: "error", text: err.message });
      }
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setForm(initial ? fromRequest(initial) : EMPTY);
    setFieldErrors({});
    setMessage(null);
    setPhotos([]);
    setPhotoError("");
    setFileKey(k => k + 1);
    onCancel?.();
  }

  const descLength = form.description.trim().length;

  return (
    <form className="request-form" onSubmit={handleSubmit} onReset={handleReset} aria-busy={saving}>
      <div className="field-grid">
        <Field label="Short title" required wide error={fieldErrors.title}>
          {props => (
            <input {...props} type="text" required minLength={5} maxLength={60} placeholder="e.g. Ceiling fan not working"
                   value={form.title} onChange={e => set("title", e.target.value)} />
          )}
        </Field>

        <Field label="Category" required error={fieldErrors.category}>
          {props => (
            <select {...props} required value={form.category} onChange={e => set("category", e.target.value)}>
              <option value="">Choose a category</option>
              {meta.categories.map(c => <option key={c}>{c}</option>)}
            </select>
          )}
        </Field>

        <Field label="Building" required error={fieldErrors.building}>
          {props => (
            <select {...props} required value={form.building} onChange={e => set("building", e.target.value)}>
              <option value="">Choose a building</option>
              {meta.buildings.map(b => <option key={b}>{b}</option>)}
            </select>
          )}
        </Field>

        <Field label="Room or area" required help="Letters, numbers, spaces and hyphens only." error={fieldErrors.room}>
          {props => (
            <input {...props} type="text" required maxLength={20} pattern="[A-Za-z0-9][A-Za-z0-9 \-]{0,19}" placeholder="e.g. B-204"
                   value={form.room} onChange={e => set("room", e.target.value)} />
          )}
        </Field>

        <Field label="Preferred visit date" help="Optional. Today up to 30 days ahead." error={fieldErrors.visitDate}>
          {props => (
            <input {...props} type="date" min={today} max={addDays(today, meta.maxVisitDaysAhead)}
                   value={form.visitDate} onChange={e => set("visitDate", e.target.value)} />
          )}
        </Field>

        <div className="field field-wide">
          <label className="check">
            <input type="checkbox" checked={form.safety} onChange={e => set("safety", e.target.checked)} />
            This is a safety hazard (sparks, burning smell, flooding, gas)
          </label>
        </div>

        <fieldset className="field field-wide priority-group" aria-describedby={fieldErrors.priority ? "priority-error" : undefined}>
          <legend>Priority <span aria-hidden="true">*</span></legend>
          <div className="radio-row">
            {meta.priorities.map(p => (
              <label className="radio" key={p}>
                <input type="radio" name="priority" value={p} required
                       checked={priority === p} disabled={form.safety && p !== "Urgent"}
                       onChange={() => set("priority", p)} /> {p}
              </label>
            ))}
          </div>
          <p className="sla-preview" aria-live="polite">
            {priority
              ? `${priority}: target response within ${plural(slaDays, "day")}, by ${formatDate(addDays(today, slaDays))}.`
              : "Pick a priority to see the target response date."}
          </p>
          {fieldErrors.priority && <small id="priority-error" className="field-error">{fieldErrors.priority}</small>}
        </fieldset>

        <Field label="Describe the problem" required wide error={fieldErrors.description}
               help={`${descLength} / 400 characters (at least 20)`}>
          {props => (
            <textarea {...props} rows={4} required minLength={20} maxLength={400}
                      value={form.description} onChange={e => set("description", e.target.value)} />
          )}
        </Field>
        {!editing && (
          <Field label="Photos" wide help={`Optional. Up to ${meta.maxPhotos} JPEG, PNG or WebP images, ${formatBytes(meta.maxPhotoBytes)} each.`} error={photoError}>
            {props => (
              <input {...props} key={fileKey} type="file" accept="image/jpeg,image/png,image/webp" multiple
                     onChange={e => choosePhotos(e.target.files)} />
            )}
          </Field>
        )}
        {photos.length > 0 && <p className="hint photo-picked">{photos.map(f => `${f.name} (${formatBytes(f.size)})`).join(", ")}</p>}
      </div>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving…" : editing ? "Save changes" : "Submit request"}
        </button>
        <button type="reset" className="btn btn-ghost" disabled={saving}>{editing ? "Cancel" : "Clear form"}</button>
      </div>

      {message && (
        <Alert type={message.type}>
          <p>{message.text}</p>
          <div className="alert-actions">
            {message.duplicate && (
              <button type="button" className="btn btn-small btn-primary" onClick={() => joinDuplicate(message.link.id, message.link.code)}>
                Me too: add me to {message.link.code}
              </button>
            )}
            {message.link && <Link className="btn btn-small btn-ghost" to={`/requests/${message.link.id}`}>Open {message.link.code}</Link>}
          </div>
        </Alert>
      )}
    </form>
  );
}
