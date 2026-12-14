const express = require("express");
const router = express.Router();

const { protect } = require("../middlewares/auth.middleware");
const authorize = require("../middlewares/authorize.middleware");
const asyncHandler = require("../utils/asyncHandler");
const AppError = require("../utils/AppError");
const SparkleInquiry = require("../models/sparkleInquiry.model");

// Admin panel -> "Sparkle Inquire": entries submitted from /city-sparkle.
router.use(protect, authorize("admin"));

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SORTABLE = ["fullName", "whatsappNumber", "area", "status", "createdAt"];

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limitRaw = parseInt(req.query.limit, 10);
    const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 100000) : 10;

    const query = { isDeleted: { $ne: true } };
    if (["new", "contacted", "closed"].includes(req.query.status)) query.status = req.query.status;

    const search = String(req.query.search || "").trim();
    if (search) {
      const re = new RegExp(escapeRegex(search), "i");
      query.$or = [
        { fullName: re },
        { whatsappNumber: re },
        { companyName: re },
        { area: re },
        { email: re },
        { references: re },
      ];
    }

    const sortBy = SORTABLE.includes(req.query.sortBy) ? req.query.sortBy : "createdAt";
    const sortOrder = req.query.sortOrder === "asc" ? 1 : -1;

    const [data, total, counts] = await Promise.all([
      SparkleInquiry.find(query)
        .sort({ [sortBy]: sortOrder, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      SparkleInquiry.countDocuments(query),
      SparkleInquiry.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
    ]);

    const statusCounts = { new: 0, contacted: 0, closed: 0 };
    counts.forEach((c) => {
      if (c._id in statusCounts) statusCounts[c._id] = c.count;
    });

    res.json({
      success: true,
      data,
      pagination: { total, page, limit, totalPages: Math.max(Math.ceil(total / limit), 1) },
      statusCounts,
    });
  })
);

router.patch(
  "/:id/status",
  asyncHandler(async (req, res) => {
    const status = String(req.body?.status || "");
    if (!["new", "contacted", "closed"].includes(status)) {
      throw new AppError("Invalid status.", 400);
    }
    const doc = await SparkleInquiry.findOneAndUpdate(
      { _id: req.params.id, isDeleted: { $ne: true } },
      { status, statusUpdatedAt: new Date() },
      { new: true }
    );
    if (!doc) throw new AppError("Inquiry not found.", 404);
    res.json({ success: true, message: "Status updated.", data: doc });
  })
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const doc = await SparkleInquiry.findOneAndUpdate(
      { _id: req.params.id, isDeleted: { $ne: true } },
      { isDeleted: true, deletedAt: new Date() },
      { new: true }
    );
    if (!doc) throw new AppError("Inquiry not found.", 404);
    res.json({ success: true, message: "Inquiry deleted." });
  })
);

module.exports = router;
