import { Router } from "express";
import {
  registerUser,
  loginUser,
  getMe,
} from "../controllers/auth.controller.js";
import { protect } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { registerSchema, loginSchema } from "../validators/auth.validator.js";
import { authLimiter } from "../middleware/rateLimiter.middleware.js";



const router = Router();

router.post("/register", validate(registerSchema),authLimiter, registerUser);
router.post("/login", validate(loginSchema),authLimiter, loginUser);
router.get("/me", protect, getMe);

export default router;