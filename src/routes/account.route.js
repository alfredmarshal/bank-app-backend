import { Router } from "express";
import {
  createAccount,
  getMyAccount,
} from "../controllers/account.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(protect);

router.post("/", createAccount);
router.get("/me", getMyAccount);

export default router;
