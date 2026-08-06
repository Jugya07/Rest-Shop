const express = require("express");

const Middlewares = require("../middlewares");
const Controllers = require("../controllers");

const router = express.Router();

// The entire admin surface requires an admin.
router.use(Middlewares.CheckAuth, Middlewares.Authorize("admin"));

router.get("/reports/sales", Controllers.Report.report_sales);
router.get("/reports/inventory", Controllers.Report.report_inventory);
router.get("/reports/top-products", Controllers.Report.report_top_products);
router.get("/audit-logs", Controllers.Report.audit_logs);

module.exports = router;
