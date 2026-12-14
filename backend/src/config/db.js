const mongoose = require("mongoose");

const REQUIRED_ENV = ["MONGO_URI", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"];

function checkEnv() {
  const missing = REQUIRED_ENV.filter((k) => !process.env[k] || !String(process.env[k]).trim());
  if (missing.length) {
    console.error(
      `\n[startup] Missing required environment variables: ${missing.join(", ")}\n` +
        "  - Local: put them in backend/.env (copy .env.example). No spaces around '='.\n" +
        "  - Render: add them under Environment, then redeploy.\n"
    );
    process.exit(1);
  }
  if (!process.env.GROQ_API_KEY) {
    console.warn("[startup] GROQ_API_KEY is not set: login works, but every AI feature will fail until you add it.");
  }
}

function explain(err) {
  const m = err.message || "";
  if (/bad auth|authentication failed/i.test(m)) return "Wrong database username or password in MONGO_URI (special characters in the password must be URL-encoded, e.g. @ -> %40).";
  if (/ENOTFOUND|querySrv/i.test(m)) return "The cluster hostname in MONGO_URI can't be resolved. Re-copy the connection string from Atlas.";
  if (/whitelist|not allowed|ECONNREFUSED|timed out|Server selection/i.test(m)) return "Atlas is rejecting the connection. In Atlas > Network Access, add 0.0.0.0/0.";
  return "Check MONGO_URI.";
}

async function connectDB() {
  checkEnv();
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 15000 });
    console.log(`MongoDB connected: ${conn.connection.host}`);
  } catch (err) {
    console.error(`MongoDB connection error: ${err.message}\n  -> ${explain(err)}`);
    process.exit(1);
  }
}

module.exports = connectDB;
