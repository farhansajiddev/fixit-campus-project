// User.js: the users collection. Group project: four roles and account deactivation.
import mongoose from "mongoose";
import { CAMPUS_EMAIL_PATTERN, ROLES } from "../constants.js";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 40 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      match: [CAMPUS_EMAIL_PATTERN, "Use a university email (.edu or .edu.pk)."]
    },
    // bcrypt hash; never sent to the client (select: false + removed in toJSON)
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: "student", index: true },
    // A deactivated account cannot log in, and its existing sessions stop working
    active: { type: Boolean, default: true }
  },
  {
    timestamps: true,
    toJSON: {
      transform(doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        delete ret.passwordHash;
        return ret;
      }
    }
  }
);

export const User = mongoose.model("User", userSchema);
