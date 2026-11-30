import jwt from "jsonwebtoken";
import { User } from "../models/user.model.js";

const protect = async (req, res, next) => {
  try {
    // 1. Read the Authorization header: "Bearer <token>"
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      return res.status(401).json({ message: "Not authorized, token missing" });
    }
    const token = header.split(" ")[1];

    // 2. Check the token is real and not expired
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // 3. Make sure the user still exists
    const user = await User.findById(decoded.id);
    if (!user) {
      return res.status(401).json({ message: "Not authorized, user not found" });
    }

    // 4. Attach the user to the request and continue
    req.user = user;
    next();
  } catch (error) {
    return res
      .status(401)
      .json({ message: "Not authorized, token invalid or expired" });
  }
};
const restrictTo = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res
      .status(403)
      .json({ message: "You do not have permission to do this" });
  }
  next();
};
export { protect, restrictTo };
