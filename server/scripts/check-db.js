// Exits 0 if MongoDB at MONGODB_URI answers within 5 seconds, 1 otherwise.
// Used by run-windows.bat before seeding and starting the server.
import dotenv from "dotenv";
dotenv.config({ quiet: true });
import mongoose from "mongoose";

const uri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/fixit_campus";

try {
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  await mongoose.disconnect();
  console.log("MongoDB is running.");
  process.exit(0);
} catch {
  console.log(`MongoDB is not reachable at ${uri.replace(/\/\/[^@]*@/, "//***@")}`);
  process.exit(1);
}
