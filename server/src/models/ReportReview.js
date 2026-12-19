import mongoose from 'mongoose';

const reportReviewSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    reportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TeamReport',
      required: true,
    },
    reportRevision: {
      type: Number,
      required: true,
      min: 1,
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    decision: {
      type: String,
      enum: ['approved', 'revision_requested'],
      required: true,
    },
    comments: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    reviewedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

reportReviewSchema.index({ companyId: 1, reportId: 1, reportRevision: 1, reviewedAt: -1 });

export const ReportReview = mongoose.model('ReportReview', reportReviewSchema);
