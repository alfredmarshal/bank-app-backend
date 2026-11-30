import jwt from "jsonwebtoken";
import { User } from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";

const registerUser = async (req, res) => {
  // Zod has already checked and cleaned req.body
  const { username, email, password } = req.body;

  const existing = await User.findOne({
    $or: [{ email }, { username: username.toLowerCase() }],
  });
  if (existing) throw new ApiError(409, "User already exists");

  const user = await User.create({ username, email, password });

  return res.status(201).json({
    message: "User created successfully",
    user: { id: user._id, username: user.username, email: user.email },
  });
};

const loginUser = async (req, res) => {
  const { email, password } = req.body;

  const user = await User.findOne({ email }).select("+password");
  if (!user) throw new ApiError(401, "Invalid email or password");

  const isMatch = await user.isPasswordCorrect(password);
  if (!isMatch) throw new ApiError(401, "Invalid email or password");

  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN,
  });

  return res.status(200).json({
    message: "Login successful",
    token,
    user: { id: user._id, username: user.username, email: user.email },
  });
};

const getMe = async (req, res) => {
  return res.status(200).json({
    user: {
      id: req.user._id,
      username: req.user.username,
      email: req.user.email,
    },
  });
};

export { registerUser, loginUser, getMe };