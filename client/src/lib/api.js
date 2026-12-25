// api.js: one place that talks to the Express API.
// The login token is in an httpOnly cookie, so this code never sees it; the browser sends it.

export class ApiError extends Error {
  constructor(message, status, body = {}) {
    super(message);
    this.status = status;
    this.fields = body.fields ?? {};
    this.body = body;
  }
}

let onUnauthorized = () => {};
/** The auth context registers a handler so an expired session sends the user to login. */
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

export async function api(path, { method = "GET", body, signal } = {}) {
  const options = { method, credentials: "same-origin", headers: { Accept: "application/json" }, signal };
  if (body !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`/api${path}`, options);
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError("Could not reach the server. Check that the API is running, then try again.", 0);
  }

  if (response.status === 204) return { ok: true, data: null };

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // not JSON (for example a proxy error page)
  }

  if (!response.ok || !payload?.ok) {
    if (response.status === 401 && !path.startsWith("/auth/")) onUnauthorized();
    throw new ApiError(payload?.error || `The server answered with an error (${response.status}).`, response.status, payload ?? {});
  }
  return payload;
}

/** Build "?a=1&b=2" from an object, leaving out empty values. */
export function toQuery(params) {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== "" && value !== "all" && value !== false && value !== undefined && value !== null) {
      search.set(key, String(value));
    }
  });
  const text = search.toString();
  return text ? `?${text}` : "";
}

/** Upload photos (multipart). The custom header proves the request comes from this app. */
export async function uploadPhotos(requestId, files) {
  const form = new FormData();
  [...files].forEach(file => form.append("photos", file));
  let response;
  try {
    response = await fetch(`/api/requests/${requestId}/photos`, {
      method: "POST",
      credentials: "same-origin",
      headers: { Accept: "application/json", "X-Requested-With": "fetch" },
      body: form
    });
  } catch {
    throw new ApiError("Could not reach the server to upload the photos.", 0);
  }
  let payload = null;
  try { payload = await response.json(); } catch { /* not JSON */ }
  if (!response.ok || !payload?.ok) {
    throw new ApiError(payload?.error || `Upload failed (${response.status}).`, response.status, payload ?? {});
  }
  return payload;
}

/** Download a file from the API (used for the CSV export). */
export async function downloadFile(path, filename) {
  const response = await fetch(`/api${path}`, { credentials: "same-origin" });
  if (!response.ok) {
    let message = `Download failed (${response.status}).`;
    try { message = (await response.json()).error || message; } catch { /* not JSON */ }
    throw new ApiError(message, response.status);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
