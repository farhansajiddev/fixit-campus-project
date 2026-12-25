// server.js: connect to MongoDB, then start listening.
import { config } from "./config.js";
import { connectDB } from "./db.js";
import { createApp } from "./app.js";

try {
  await connectDB();
  createApp().listen(config.port, () => {
    console.log(`FixIt Campus API running on http://localhost:${config.port} (${config.env})`);
  });
} catch (err) {
  console.error("Could not start the server:", err.message);
  console.error("Is MongoDB running, and is MONGODB_URI in .env correct?");
  process.exit(1);
}
