// Counter.js: keeps the last request number, so codes go REQ-1001, REQ-1002, ...
// (SQLite's AUTOINCREMENT did this in Assignment 2; MongoDB ObjectIds are not sequential.)
import mongoose from "mongoose";

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 }
});

export const Counter = mongoose.model("Counter", counterSchema);
