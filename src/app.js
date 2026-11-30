import express from "express";
import helmet from "helmet";
import authRouter from "./routes/auth.route.js";
import accountRouter from "./routes/account.route.js";
import transactionRouter from "./routes/transaction.route.js";
import {
  apiLimiter,
  authLimiter,
} from "./middlewares/rateLimiter.middleware.js";
import cors from "cors";
import { notFound, errorHandler } from "./middlewares/error.middleware.js";

const app = express();

app.use(helmet());
app.use(express.json({ limit: "10kb" }));
app.use("/api", apiLimiter);
app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:8000" }));

app.get("/api/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/auth", authLimiter, authRouter);
app.use("/api/accounts", accountRouter);
app.use("/api/transactions", transactionRouter);

// These two must stay LAST
app.use(notFound);
app.use(errorHandler);

export default app;
