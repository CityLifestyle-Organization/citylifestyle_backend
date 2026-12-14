const mongoose = require("mongoose");

/**
 * Sparkle Inquiry
 *
 * Entries submitted through the PUBLIC form at /city-sparkle. The form has the
 * same fields as /form, but these submissions are kept in their OWN collection:
 * they never appear in Guest List / Contact Book, never create a pass and never
 * count on a Form Link. Admin sees them only in the panel -> "Sparkle Inquire".
 */
const str = { type: String, trim: true, default: "" };

const sparkleInquirySchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    whatsappNumber: { type: String, required: true, trim: true },
    companyName: str,
    designation: str,
    address: str,
    area: str,
    instagramId: str,
    email: { ...str, lowercase: true },

    references: { type: [{ type: String, trim: true }], default: [] },

    companyCategory: { type: mongoose.Schema.Types.ObjectId, ref: "CompanyCategory", default: null },
    companyCategoryName: str,

    profileImage: str,
    profileImagePublicId: str,

    // Admin follow-up status.
    status: { type: String, enum: ["new", "contacted", "closed"], default: "new" },
    statusUpdatedAt: { type: Date, default: null },

    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

sparkleInquirySchema.index({ isDeleted: 1, createdAt: -1 });
sparkleInquirySchema.index({ status: 1 });
sparkleInquirySchema.index({ whatsappNumber: 1 });

module.exports = mongoose.model("SparkleInquiry", sparkleInquirySchema);
