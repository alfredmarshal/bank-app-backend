import mongoose from "mongoose";
import { randomUUID } from "node:crypto";
import { Account } from "../models/account.model.js";
import { Transaction } from "../models/transaction.model.js";
import ApiError from "../utils/ApiError.js";
import { nairaToKobo, koboToNaira } from "../utils/money.js";

const MAX_AMOUNT_KOBO = 100_000_000; // ₦1,000,000 per transaction

// Second layer of protection on anything that touches money
const parseAmount = (value) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    throw new ApiError(400, "Amount must be a positive number");
  }
  const kobo = nairaToKobo(value);
  if (Math.abs(value * 100 - kobo) > 1e-6) {
    throw new ApiError(400, "Amount can have at most 2 decimal places");
  }
  if (kobo > MAX_AMOUNT_KOBO) {
    throw new ApiError(400, "Amount exceeds the limit of ₦1,000,000");
  }
  return kobo;
};

const cleanDescription = (value) =>
  typeof value === "string" ? value.trim().slice(0, 100) : "";

const formatTransaction = (t) => ({
  id: t._id,
  type: t.type,
  amount: koboToNaira(t.amount),
  balanceAfter: koboToNaira(t.balanceAfter),
  reference: t.reference,
  description: t.description,
  createdAt: t.createdAt,
});

// Admin only: credit any active account
const deposit = async (req, res) => {
  const amount = parseAmount(req.body.amount);
  const { accountNumber } = req.body;
  const description = cleanDescription(req.body.description);

  const result = await mongoose.connection.transaction(async (session) => {
    const account = await Account.findOneAndUpdate(
      { accountNumber, status: "active" },
      { $inc: { balance: amount } },
      { new: true, session }
    );
    if (!account) throw new ApiError(404, "Account not found or not active");

    const [transaction] = await Transaction.create(
      [
        {
          account: account._id,
          type: "deposit",
          amount,
          balanceAfter: account.balance,
          reference: randomUUID(),
          description,
        },
      ],
      { session }
    );

    return { account, transaction };
  });

  return res.status(201).json({
    message: "Deposit successful",
    balance: koboToNaira(result.account.balance),
    transaction: formatTransaction(result.transaction),
  });
};

const withdraw = async (req, res) => {
  const amount = parseAmount(req.body.amount);
  const description = cleanDescription(req.body.description);

  const result = await mongoose.connection.transaction(async (session) => {
    // The balance check and the subtraction happen in one step
    const account = await Account.findOneAndUpdate(
      { user: req.user._id, status: "active", balance: { $gte: amount } },
      { $inc: { balance: -amount } },
      { new: true, session }
    );

    if (!account) {
      const found = await Account.findOne({ user: req.user._id }).session(
        session
      );
      if (!found) throw new ApiError(404, "No account found");
      if (found.status !== "active") {
        throw new ApiError(403, `Account is ${found.status}`);
      }
      throw new ApiError(400, "Insufficient funds");
    }

    const [transaction] = await Transaction.create(
      [
        {
          account: account._id,
          type: "withdrawal",
          amount,
          balanceAfter: account.balance,
          reference: randomUUID(),
          description,
        },
      ],
      { session }
    );

    return { account, transaction };
  });

  return res.status(201).json({
    message: "Withdrawal successful",
    balance: koboToNaira(result.account.balance),
    transaction: formatTransaction(result.transaction),
  });
};

const transfer = async (req, res) => {
  const amount = parseAmount(req.body.amount);
  const { toAccountNumber } = req.body;
  const description = cleanDescription(req.body.description);
  const key = req.get("Idempotency-Key");

  if (!key || key.length < 8 || key.length > 100) {
    throw new ApiError(
      400,
      "Idempotency-Key header is required (8 to 100 characters)"
    );
  }

  const sender = await Account.findOne({ user: req.user._id });
  if (!sender) throw new ApiError(404, "No account found");
  if (sender.accountNumber === toAccountNumber) {
    throw new ApiError(400, "You cannot transfer to your own account");
  }

  // Same request sent before? Return the earlier result, move no money
  const previous = await Transaction.findOne({
    account: sender._id,
    idempotencyKey: key,
  });
  if (previous) {
    return res.status(200).json({
      message: "Transfer already processed",
      transaction: formatTransaction(previous),
    });
  }

  // All steps succeed together, or none are saved
  const result = await mongoose.connection.transaction(async (session) => {
    const debited = await Account.findOneAndUpdate(
      { _id: sender._id, status: "active", balance: { $gte: amount } },
      { $inc: { balance: -amount } },
      { new: true, session }
    );
    if (!debited) {
      const current = await Account.findById(sender._id).session(session);
      if (current.status !== "active") {
        throw new ApiError(403, `Your account is ${current.status}`);
      }
      throw new ApiError(400, "Insufficient funds");
    }

    const credited = await Account.findOneAndUpdate(
      { accountNumber: toAccountNumber, status: "active" },
      { $inc: { balance: amount } },
      { new: true, session }
    );
    if (!credited) {
      throw new ApiError(404, "Recipient account not found or not active");
    }

    const transferId = randomUUID();
    const [outEntry] = await Transaction.create(
      [
        {
          account: debited._id,
          type: "transfer_out",
          amount,
          balanceAfter: debited.balance,
          reference: randomUUID(),
          transferId,
          counterparty: credited._id,
          description,
          idempotencyKey: key,
        },
        {
          account: credited._id,
          type: "transfer_in",
          amount,
          balanceAfter: credited.balance,
          reference: randomUUID(),
          transferId,
          counterparty: debited._id,
          description,
        },
      ],
      { session, ordered: true }
    );

    return { debited, outEntry };
  });

  return res.status(201).json({
    message: "Transfer successful",
    balance: koboToNaira(result.debited.balance),
    transaction: formatTransaction(result.outEntry),
  });
};

const getTransactions = async (req, res) => {
  const account = await Account.findOne({ user: req.user._id });
  if (!account) throw new ApiError(404, "No account found");

  const page = Math.max(parseInt(req.query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit) || 10, 1), 50);

  const [items, total] = await Promise.all([
    Transaction.find({ account: account._id })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Transaction.countDocuments({ account: account._id }),
  ]);

  return res.status(200).json({
    page,
    limit,
    total,
    transactions: items.map(formatTransaction),
  });
};

export { deposit, withdraw, transfer, getTransactions };
