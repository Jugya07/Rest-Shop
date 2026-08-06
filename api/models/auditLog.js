const mongoose = require("mongoose");

// Append-only record of admin-authorized mutations, for accountability.
const auditLogSchema = mongoose.Schema(
  {
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    actorEmail: { type: String },
    method: { type: String, required: true },
    path: { type: String, required: true },
    statusCode: { type: Number },
  },
  { timestamps: true }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
