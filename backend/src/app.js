const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const morgan = require("morgan");
const cookieParser = require("cookie-parser");
const mongoSanitize = require("express-mongo-sanitize");
const xss = require("xss-clean");

const authRoutes = require("./routes/authRoutes");
const chatRoutes = require("./routes/chatRoutes");
const documentRoutes = require("./routes/documentRoutes");
const roadmapRoutes = require("./routes/roadmapRoutes");
const quizRoutes = require("./routes/quizRoutes");
const noteRoutes = require("./routes/noteRoutes");
const plannerRoutes = require("./routes/plannerRoutes");
const adminRoutes = require("./routes/adminRoutes");
const userRoutes = require("./routes/userRoutes");
const careerRoutes = require("./routes/careerRoutes");
const { notFound, errorHandler } = require("./middleware/errorHandler");

const app = express();

app.set("trust proxy", 1); // required on Render for secure cookies

// CLIENT_URL may hold one URL or several separated by commas. Trailing slashes are
// stripped so "https://app.vercel.app/" and "https://app.vercel.app" both work.
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin(origin, callback) {
      // No Origin header = same-origin / server-to-server / curl: allow.
      if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ""))) return callback(null, true);
      const err = new Error(`Origin ${origin} is not allowed by CORS`);
      err.statusCode = 403;
      return callback(err);
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(mongoSanitize());
app.use(xss());
app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));

app.get("/", (req, res) => res.json({ success: true, service: "EduMind Pro AI API" }));
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "EduMind Pro AI API is running",
    groqConfigured: Boolean(process.env.GROQ_API_KEY),
    webSearchConfigured: Boolean(process.env.TAVILY_API_KEY),
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/roadmaps", roadmapRoutes);
app.use("/api/quizzes", quizRoutes);
app.use("/api/notes", noteRoutes);
app.use("/api/planner", plannerRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/users", userRoutes);
app.use("/api/career", careerRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;
