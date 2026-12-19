import mongoose from 'mongoose';

export const SUBMISSION_STATUSES = ['submitted', 'approved', 'revision_requested'];

const submissionSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    taskId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Task',
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    employeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    revisionNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    workSummary: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 4000,
    },
    deliverableNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    deliverableLinks: [
      {
        label: { type: String, trim: true, maxlength: 100 },
        url: { type: String, trim: true, maxlength: 500 },
      },
    ],
    status: {
      type: String,
      enum: SUBMISSION_STATUSES,
      default: 'submitted',
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

submissionSchema.index({ companyId: 1, taskId: 1, revisionNumber: 1 }, { unique: true });
submissionSchema.index({ companyId: 1, employeeId: 1, submittedAt: -1 });
submissionSchema.index({ companyId: 1, status: 1, submittedAt: -1 });
submissionSchema.index({ companyId: 1, teamId: 1, submittedAt: -1 });

export const Submission = mongoose.model('Submission', submissionSchema);
