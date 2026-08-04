const pino = require("pino");
const Config = require("../config");

// Single shared structured logger. Silent under test so the suite stays quiet.
const logger = pino({ level: Config.logLevel });

module.exports = logger;
