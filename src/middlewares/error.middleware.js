import ApiError from "../utils/ApiError.js";

const notFound = (req, res) => {
  res.status(404).json({ message: "Route not found" });
};

const errorHandler = (err, req, res, next) => {
  // Errors we threw on purpose
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({ message: err.message });
  }

  // Broken JSON or a body that is too big
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON" });
  }
  if (err.type === "entity.too.large") {
    return res.status(413).json({ message: "Request body too large" });
  }

  // MongoDB unique index hit (duplicate email, idempotency key, etc.)
  if (err.code === 11000) {
    return res
      .status(409)
      .json({ message: "Duplicate request or record already exists" });
  }

  // Anything unexpected: log it, but don't leak details to the client
  console.error(err);
  return res.status(500).json({ message: "Internal server error" });
};

export { notFound, errorHandler };
