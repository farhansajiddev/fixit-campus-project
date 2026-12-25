// PhotoPanel.jsx: photos on a request, with upload and remove (where allowed).
import { useState } from "react";
import { api, uploadPhotos } from "../lib/api.js";
import { formatBytes } from "../lib/format.js";
import { useApp } from "../context/AppContext.jsx";

export default function PhotoPanel({ request, onChanged }) {
  const { meta, showToast } = useApp();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [inputKey, setInputKey] = useState(0);
  const photos = request.photos ?? [];
  const room = meta.maxPhotos - photos.length;

  async function handleFiles(fileList) {
    const files = [...fileList];
    setError("");
    if (!files.length) return;
    if (files.length > room) return setError(`You can add ${room} more photo${room === 1 ? "" : "s"}.`);
    const big = files.find(f => f.size > meta.maxPhotoBytes);
    if (big) return setError(`${big.name} is ${formatBytes(big.size)}; the limit is ${formatBytes(meta.maxPhotoBytes)}.`);
    setBusy(true);
    try {
      const { data } = await uploadPhotos(request.id, files);
      showToast(`${files.length} photo${files.length === 1 ? "" : "s"} added`);
      onChanged(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      setInputKey(k => k + 1);
    }
  }

  async function remove(photo) {
    if (!window.confirm("Remove this photo?")) return;
    try {
      await api(`/requests/${request.id}/photos/${photo.id}`, { method: "DELETE" });
      const { data } = await api(`/requests/${request.id}`);
      showToast("Photo removed");
      onChanged(data);
    } catch (err) {
      setError(err.message);
    }
  }

  if (!photos.length && !request.permissions.canAddPhoto) return null;

  return (
    <section className="photos" aria-labelledby="photos-title">
      <h2 id="photos-title" className="section-title">Photos</h2>
      {photos.length === 0 && <p className="hint">No photos yet. A photo of the fault can save the technician a trip.</p>}
      {photos.length > 0 && (
        <ul className="photo-grid">
          {photos.map((photo, i) => (
            <li key={photo.id}>
              <button type="button" className="photo-thumb" onClick={() => setViewing(photo)} aria-label={`Open photo ${i + 1} of ${photos.length}`}>
                <img src={photo.url} alt={`Photo ${i + 1} of the fault`} loading="lazy" />
              </button>
              {photo.canDelete && (
                <button type="button" className="link-quiet photo-remove" onClick={() => remove(photo)}>Remove</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {request.permissions.canAddPhoto && (
        <div className="field photo-upload">
          <label htmlFor="photo-input">{busy ? "Uploading…" : `Add photos (${room} left)`}</label>
          <input id="photo-input" key={inputKey} type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy}
                 onChange={e => handleFiles(e.target.files)} aria-describedby="photo-help" />
          <small id="photo-help" className="help">JPEG, PNG or WebP, up to {formatBytes(meta.maxPhotoBytes)} each.</small>
        </div>
      )}
      {error && <p className="field-error" role="alert">{error}</p>}

      {viewing && (
        <div className="lightbox" role="dialog" aria-modal="true" aria-label="Photo" onClick={() => setViewing(null)}>
          <img src={viewing.url} alt="Photo of the fault, full size" />
          <button type="button" className="btn btn-small btn-primary" onClick={() => setViewing(null)} autoFocus>Close</button>
        </div>
      )}
    </section>
  );
}
