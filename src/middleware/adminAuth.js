const { timingSafeEqual } = require("crypto");

function checkAdmin(req, res, next) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) {
    return res
      .status(503)
      .json({ error: "Admin authentication is not configured" });
  }

  const expected = Buffer.from(
    `Basic ${Buffer.from(`admin:${password}`).toString("base64")}`,
  );
  const actual = Buffer.from(req.get("authorization") || "");

  if (
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  ) {
    return res.status(401).json({ error: "Unauthorized – invalid credentials" });
  }

  next();
}

module.exports = checkAdmin;
