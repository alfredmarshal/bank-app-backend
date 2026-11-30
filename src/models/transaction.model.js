import mongoose, { Schema } from "mongoose";

const transactionSchema = new Schema(
  {
    account: {
      type: Schema.Types.ObjectId,
      ref: "Account",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["deposit", "withdrawal", "transfer_in", "transfer_out"],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Amount must be a whole number of kobo",
      },
    },
    balanceAfter: {
      type: Number,
      required: true,
    },
    reference: {
      type: String,
      required: true,
      unique: true,
    },
    transferId: {
      type: String,
      index: true,
    },
    counterparty: {
      type: Schema.Types.ObjectId,
      ref: "Account",
    },
    idempotencyKey: {
      type: String,
    },
    description: {
      type: String,
      trim: true,
      maxLength: 100,
      default: "",
    },
  },
  { timestamps: true }
);

// One idempotency key can only be used once per account
transactionSchema.index(
  { account: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);

export const Transaction = mongoose.model("Transaction", transactionSchema);
