import mongoose from 'mongoose';

export const REVIEW_DECISIONS = ['approved', 'revision_requested'];

const reviewSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    submissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Submission',
      required: true,
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    decision: {
      type: String,
      enum: REVIEW_DECISIONS,
      required: true,
    },
    comments: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    submissionRevision: {
      type: Number,
      required: true,
      min: 1,
    },
    reviewedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

reviewSchema.index({ companyId: 1, submissionId: 1, reviewedAt: -1 });
reviewSchema.index({ companyId: 1, taskId: 1, reviewedAt: -1 });

export const Review = mongoose.model('Review', reviewSchema);
