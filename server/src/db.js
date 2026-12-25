// db.js: connect to MongoDB and make sure the indexes (including the duplicate rule) exist.
import mongoose from "mongoose";
import { config } from "./config.js";
import { Request } from "./models/Request.js";
import { User } from "./models/User.js";
import { Notification } from "./models/Notification.js";

export async function connectDB(uri = config.mongoUri) {
  mongoose.set("strictQuery", true);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await Promise.all([User.syncIndexes(), Request.syncIndexes(), Notification.syncIndexes()]);
  return mongoose.connection;
}

export async function disconnectDB() {
  await mongoose.disconnect();
}
