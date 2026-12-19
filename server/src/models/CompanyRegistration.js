import mongoose from 'mongoose';

export const REGISTRATION_STATUSES = ['pending', 'approved', 'rejected'];

const companyRegistrationSchema = new mongoose.Schema(
  {
    companyName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    desiredSlug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9-]+$/,
      maxlength: 80,
    },
    businessEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    contactName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    contactDetails: {
      phone: { type: String, trim: true, default: '' },
      industry: { type: String, trim: true, default: 'Technology' },
      companySize: { type: String, trim: true, default: '10-50' },
      notes: { type: String, trim: true, default: '', maxlength: 1000 },
    },
    status: {
      type: String,
      enum: REGISTRATION_STATUSES,
      default: 'pending',
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewNotes: {
      type: String,
      trim: true,
      default: '',
      maxlength: 500,
    },
    provisionedCompanyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      default: null,
    },
  },
  { timestamps: true }
);

companyRegistrationSchema.index({ status: 1, createdAt: -1 });
companyRegistrationSchema.index({ desiredSlug: 1, status: 1 });
companyRegistrationSchema.index({ businessEmail: 1, status: 1 });

export const CompanyRegistration = mongoose.model('CompanyRegistration', companyRegistrationSchema);
