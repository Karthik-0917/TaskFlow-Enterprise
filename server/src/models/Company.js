import mongoose from 'mongoose';

export const COMPANY_STATUSES = [
  'pending',
  'approved',
  'active',
  'rejected',
  'suspended',
  'deactivated',
];

const companySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9-]+$/,
      maxlength: 80,
    },
    logoUrl: {
      type: String,
      trim: true,
      default: '',
    },
    industry: {
      type: String,
      trim: true,
      default: 'Technology',
      maxlength: 80,
    },
    status: {
      type: String,
      enum: COMPANY_STATUSES,
      default: 'active',
    },
    statusReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    settings: {
      defaultTheme: {
        type: String,
        enum: ['light', 'dark'],
        default: 'dark',
      },
      timezone: {
        type: String,
        default: 'UTC',
      },
      employeeIdPrefix: {
        type: String,
        trim: true,
        uppercase: true,
        default: 'EMP',
        maxlength: 10,
      },
      requireSubmissionLinks: {
        type: Boolean,
        default: false,
      },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

companySchema.index({ slug: 1 }, { unique: true });
companySchema.index({ status: 1 });

export const Company = mongoose.model('Company', companySchema);
