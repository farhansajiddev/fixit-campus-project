// httpError.js: throw one of these anywhere in a route; the error handler turns it into JSON.

export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra; // e.g. { fields: {...} } or { duplicateId }
  }
}

export const badRequest = (msg, extra) => new HttpError(400, msg, extra);
export const unauthorized = (msg = "Please log in first.") => new HttpError(401, msg);
export const forbidden = (msg = "You are not allowed to do that.") => new HttpError(403, msg);
export const notFound = (msg = "Not found.") => new HttpError(404, msg);
export const conflict = (msg, extra) => new HttpError(409, msg, extra);
export const unprocessable = (fields, msg = "Please fix the highlighted fields.") => new HttpError(422, msg, { fields });
