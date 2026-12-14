const express = require("express");
const router = express.Router();

const upload = require("../middlewares/upload.middleware");
const publicRateLimit = require("../middlewares/publicRateLimit.middleware");
const AppError = require("../utils/AppError");
const { uploadToLocal } = require("../utils/localUpload.util");
const { findPublicCategories } = require("../utils/publicCategories");
const SparkleInquiry = require("../models/sparkleInquiry.model");
const {
  parseContactFormData,
  createContactValidation,
  validate,
} = require("../validators/contact.validator");

// PUBLIC (no login) form at <frontend>/city-sparkle.
// Same fields + same validation as the /form contact form, but the data is
// saved ONLY in the Sparkle Inquiry collection (shown in panel -> Sparkle
// Inquire). Nothing is added to Guest List / Contact Book / Form Links.

const sparkleUpload = upload.publicPhotoUpload.fields([
  { name: "profileImage", maxCount: 1 },
]);

const envNumber = (name, fallback) => {
  const n = parseInt(process.env[name], 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};
const rateLimit = publicRateLimit({
  windowMs: 60 * 60 * 1000,
  max: envNumber("PUBLIC_SPARKLE_LIMIT_PER_HOUR", 100),
});

// Honeypot: bots fill the hidden `website` field -> pretend success, save nothing.
const honeypot = (req, res, next) => {
  if (req.body && String(req.body.website || "").trim()) {
    return res.status(201).json({ success: true, message: "Thank you!" });
  }
  return next();
};

// Category dropdown (same two categories as /form).
router.get("/categories", async (req, res, next) => {
  try {
    return res.status(200).json({ success: true, data: await findPublicCategories() });
  } catch (error) {
    next(error);
  }
});

// Company Category is compulsory and must be one of the allowed categories.
const requirePublicCategory = async (req, res, next) => {
  try {
    const sent = String(req.body.companyCategory || "").trim();
    if (!sent) throw new AppError("Company Category is required.", 400);

    const allowed = await findPublicCategories();
    const match = allowed.find((c) => String(c._id) === sent);
    if (!match) throw new AppError("Please choose a valid Company Category.", 400);

    req.categoryName = match.name || "";
    delete req.body.professionCategory;
    return next();
  } catch (error) {
    return next(error);
  }
};

router.post(
  "/",
  rateLimit,
  sparkleUpload,
  honeypot,
  parseContactFormData,
  // This form has no Entry Type field. The shared validator still wants one, so a
  // dummy value is set for validation only (it is never saved).
  (req, res, next) => {
    req.body.entryType = "Single";
    delete req.body.persons;
    next();
  },
  requirePublicCategory,
  createContactValidation,
  validate,
  async (req, res, next) => {
    try {
      const b = req.body;

      let image = null;
      const file = req.files?.profileImage?.[0];
      if (file) {
        image = await uploadToLocal(file, "event-management/sparkle-inquiries", "image");
      }

      await SparkleInquiry.create({
        fullName: b.fullName,
        whatsappNumber: b.whatsappNumber,
        companyName: b.companyName || "",
        designation: b.designation || "",
        address: b.address || "",
        area: b.area || "",
        instagramId: b.instagramId || "",
        email: b.email || "",
        references: Array.isArray(b.references) ? b.references : [],
        companyCategory: b.companyCategory,
        companyCategoryName: req.categoryName || "",
        profileImage: image?.url || "",
        profileImagePublicId: image?.public_id || "",
      });

      return res.status(201).json({
        success: true,
        message: "Thank you! Your inquiry has been received. Our team will contact you soon.",
      });
    } catch (error) {
      next(error);
    }
  }
);

module.exports = router;
