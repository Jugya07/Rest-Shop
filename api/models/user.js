const mongoose = require("mongoose");

const userSchema = mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      match:
        /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/,
    },
    password: { type: String, required: true },
    // Role drives authorization: "admin" may manage the catalog, "customer"
    // is the default for anyone who signs up.
    role: {
      type: String,
      enum: ["customer", "admin"],
      default: "customer",
    },
    // Optional profile.
    name: { type: String, trim: true },
    phone: { type: String, trim: true },
    // Email verification + password reset: only token hashes are stored.
    emailVerified: { type: Boolean, default: false },
    verifyTokenHash: { type: String, default: null },
    verifyExpires: { type: Date, default: null },
    resetTokenHash: { type: String, default: null },
    resetExpires: { type: Date, default: null },
  },
  { timestamps: true }
);

// Never expose the password hash, version key, or any auth-token material.
userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    delete ret.password;
    delete ret.__v;
    delete ret.verifyTokenHash;
    delete ret.verifyExpires;
    delete ret.resetTokenHash;
    delete ret.resetExpires;
    return ret;
  },
});

module.exports = mongoose.model("User", userSchema);
