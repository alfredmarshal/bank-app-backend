import { Account } from "../models/account.model.js";
import generateAccountNumber from "../utils/generateAccountNumber.js";
import ApiError from "../utils/ApiError.js";
import { koboToNaira } from "../utils/money.js";

const formatAccount = (account) => ({
  id: account._id,
  accountNumber: account.accountNumber,
  balance: koboToNaira(account.balance),
  currency: account.currency,
  status: account.status,
});

const createAccount = async (req, res) => {
  const existing = await Account.findOne({ user: req.user._id });
  if (existing) throw new ApiError(409, "You already have an account");

  // Find an account number nobody else has
  let accountNumber;
  let taken = true;
  for (let tries = 0; taken && tries < 5; tries++) {
    accountNumber = generateAccountNumber();
    taken = await Account.exists({ accountNumber });
  }
  if (taken) throw new ApiError(500, "Could not create account, try again");

  const account = await Account.create({
    user: req.user._id,
    accountNumber,
  });

  return res.status(201).json({
    message: "Account created successfully",
    account: formatAccount(account),
  });
};

const getMyAccount = async (req, res) => {
  const account = await Account.findOne({ user: req.user._id });
  if (!account) throw new ApiError(404, "No account found");

  return res.status(200).json({ account: formatAccount(account) });
};

export { createAccount, getMyAccount };