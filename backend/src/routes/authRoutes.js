const express = require("express");
const rateLimit = require("express-rate-limit");
const {
  signup,
  login,
  refresh,
  logout,
  forgotPassword,
  resetPassword,
  getMe,
} = require("../controllers/authController");
const { protect } = require("../middleware/auth");

const router = express.Router();

// Tighter limiter on brute-forceable endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  message: { success: false, message: "Too many attempts. Please try again later." },
  standardHeaders: true,
  legacyHeaders: false,
  // Requests can pass through Vercel then Render; use the first X-Forwarded-For entry (the client).
  keyGenerator: (req) => (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.ip,
  validate: { xForwardedForHeader: false, trustProxy: false, ip: false },
});

router.post("/signup", authLimiter, signup);
router.post("/login", authLimiter, login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/forgot-password", authLimiter, forgotPassword);
router.post("/reset-password", authLimiter, resetPassword);
router.get("/me", protect, getMe);

module.exports = router;
