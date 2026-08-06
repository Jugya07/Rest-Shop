const Logger = require("../utils/logger");

// Mock transactional-email service. A real deployment would swap this for an
// SES/SendGrid adapter (ideally queue-backed). Sent messages are kept in a
// small in-memory outbox so dev and tests can inspect them; production would
// not retain message bodies.
const MAX_OUTBOX = 100;
const outbox = [];

async function sendEmail({ to, subject, text, meta = {} }) {
  const message = { to, subject, text, meta, sentAt: new Date() };
  outbox.push(message);
  if (outbox.length > MAX_OUTBOX) outbox.shift();
  Logger.info({ to, subject }, "email sent (mock)");
  return message;
}

// Most-recent message addressed to a recipient (used by tests/dev tooling).
function lastEmailTo(to) {
  for (let i = outbox.length - 1; i >= 0; i--) {
    if (outbox[i].to === to) return outbox[i];
  }
  return null;
}

module.exports = { sendEmail, lastEmailTo, outbox };
