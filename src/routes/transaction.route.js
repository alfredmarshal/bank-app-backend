import { Router } from "express";
import {
  deposit,
  withdraw,
  transfer,
  getTransactions,
} from "../controllers/transaction.controller.js";
import { protect, restrictTo } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  depositSchema,
  withdrawSchema,
  transferSchema,
} from "../validators/transaction.validator.js";

const router = Router();

// Every route below needs a logged-in user
router.use(protect);

// Only admins can credit an account
router.post("/deposit", restrictTo("admin"), validate(depositSchema), deposit);

router.post("/withdraw", validate(withdrawSchema), withdraw);
router.post("/transfer", validate(transferSchema), transfer);
router.get("/", getTransactions);

export default router;