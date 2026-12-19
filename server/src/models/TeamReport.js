import mongoose from 'mongoose';

export const REPORT_STATUSES = ['draft', 'pending_review', 'approved', 'revision_requested'];

const teamReportSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 160,
    },
    reportPeriodStart: {
      type: Date,
      required: true,
    },
    reportPeriodEnd: {
      type: Date,
      required: true,
    },
    revisionNumber: {
      type: Number,
      default: 1,
      min: 1,
    },
    content: {
      summary: { type: String, required: true, trim: true, maxlength: 4000 },
      completedWork: { type: String, trim: true, default: '', maxlength: 4000 },
      openWork: { type: String, trim: true, default: '', maxlength: 4000 },
      blockers: { type: String, trim: true, default: '', maxlength: 3000 },
      metricsSnapshot: {
        totalTasks: { type: Number, default: 0 },
        completedTasks: { type: Number, default: 0 },
        overdueTasks: { type: Number, default: 0 },
        approvedSubmissions: { type: Number, default: 0 },
      },
    },
    status: {
      type: String,
      enum: REPORT_STATUSES,
      default: 'draft',
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastDecisionBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    lastDecisionAt: {
      type: Date,
      default: null,
    },
    lastDecisionComments: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
  },
  { timestamps: true }
);

teamReportSchema.index({ companyId: 1, teamId: 1, status: 1 });
teamReportSchema.index({ companyId: 1, submittedAt: -1 });
teamReportSchema.index({ companyId: 1, _id: 1, status: 1, revisionNumber: 1 });

export const TeamReport = mongoose.model('TeamReport', teamReportSchema);
