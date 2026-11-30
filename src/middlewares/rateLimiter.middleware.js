import rateLimit from "express-rate-limit";

const tooMany = (message) => ({ message });

// Login and register: stop password guessing
export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: tooMany("Too many attempts, try again in 15 minutes"),
});

// Whole API: general protection
export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: tooMany("Too many requests, slow down"),
});

// Money routes: counted per logged-in user, not per IP
// Must run AFTER protect, because it needs req.user
export const moneyLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  limit: 10,
  keyGenerator: (req) => req.user._id.toString(),
  standardHeaders: true,
  legacyHeaders: false,
  message: tooMany("Too many transactions, wait a minute"),
});
