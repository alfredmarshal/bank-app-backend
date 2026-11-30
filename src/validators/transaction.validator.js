import { z } from "zod";

const amount = z
  .number({ error: "Amount must be a number" })
  .positive("Amount must be greater than zero")
  .max(1_000_000, "Amount exceeds the limit of ₦1,000,000");

const description = z
  .string()
  .trim()
  .max(100, "Description must be at most 100 characters")
  .optional();

const accountNumber = (label) =>
  z
    .string({ error: `${label} is required` })
    .regex(/^\d{10}$/, `${label} must be exactly 10 digits`);

const depositSchema = z.strictObject({
  accountNumber: accountNumber("Account number"),
  amount,
  description,
});

const withdrawSchema = z.strictObject({
  amount,
  description,
});

const transferSchema = z.strictObject({
  toAccountNumber: accountNumber("Recipient account number"),
  amount,
  description,
});

export { depositSchema, withdrawSchema, transferSchema };
