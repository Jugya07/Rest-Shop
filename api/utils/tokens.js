const crypto = require("crypto");

// Opaque tokens (email verification, password reset, refresh tokens) are sent
// to the user in the clear but only ever stored as a SHA-256 hash, so a leaked
// database can't be used to impersonate anyone.
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function generateToken() {
  const token = crypto.randomBytes(32).toString("hex");
  return { token, hash: hashToken(token) };
}

module.exports = { hashToken, generateToken };
