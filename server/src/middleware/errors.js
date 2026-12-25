// errors.js: 404 for unknown API routes and one place that turns errors into JSON.
import mongoose from "mongoose";
import { HttpError } from "../utils/httpError.js";

export function notFoundRoute(req, res) {
  res.status(404).json({ ok: false, error: `No API route for ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  // Errors we threw on purpose
  if (err instanceof HttpError) {
    return res.status(err.status).json({ ok: false, error: err.message, ...err.extra });
  }

  // Mongoose schema validation (second line of defence after our own checks)
  if (err instanceof mongoose.Error.ValidationError) {
    const fields = Object.fromEntries(Object.entries(err.errors).map(([key, e]) => [key, e.message]));
    return res.status(422).json({ ok: false, error: "Please fix the highlighted fields.", fields });
  }

  // Bad ObjectId in the URL
  if (err instanceof mongoose.Error.CastError) {
    return res.status(400).json({ ok: false, error: `Invalid ${err.path}.` });
  }

  // Unique index broken (duplicate email, or duplicate active request caught by the index)
  if (err?.code === 11000) {
    const message = err.keyPattern?.email
      ? "An account with this email already exists."
      : "An active request already exists for this room and category.";
    return res.status(409).json({ ok: false, error: message });
  }

  // Photo route hit with a non-existent sub-document id, or a file missing on disk
  if (err?.code === "ENOENT") {
    return res.status(404).json({ ok: false, error: "File not found." });
  }

  // Body that is not valid JSON
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ ok: false, error: "The request body is not valid JSON." });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ ok: false, error: "The request body is too large." });
  }

  // Anything else: log it, but never show internals to the client
  console.error(err);
  res.status(500).json({ ok: false, error: "Something went wrong on the server. Please try again." });
}
