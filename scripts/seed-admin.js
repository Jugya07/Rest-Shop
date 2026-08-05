// Create or promote an admin user. Signup always creates customers, so this is
// how the first admin is provisioned.
//
//   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=supersecret node scripts/seed-admin.js
//
// If the user already exists their role is set to "admin" (password unchanged).

const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const Config = require("../api/config");
const Models = require("../api/models");
const Logger = require("../api/utils/logger");

async function main() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    Logger.error("ADMIN_EMAIL and ADMIN_PASSWORD must be set");
    process.exit(1);
  }

  await mongoose.connect(Config.mongoUri, { serverSelectionTimeoutMS: 5000 });

  const existing = await Models.User.findOne({ email });
  if (existing) {
    existing.role = "admin";
    await existing.save();
    Logger.info(`Promoted existing user ${email} to admin`);
  } else {
    const hash = await bcrypt.hash(password, 10);
    await Models.User.create({ email, password: hash, role: "admin" });
    Logger.info(`Created admin user ${email}`);
  }

  await mongoose.disconnect();
}

main().catch((err) => {
  Logger.error(err, "Failed to seed admin user");
  process.exit(1);
});
