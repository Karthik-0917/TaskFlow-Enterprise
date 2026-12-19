import mongoose from 'mongoose';

export const COMPANY_ROLES = ['company_admin', 'manager', 'team_lead', 'employee'];

const companyMembershipSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    role: {
      type: String,
      enum: COMPANY_ROLES,
      required: true,
      default: 'employee',
    },
    employeeId: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 40,
    },
    jobTitle: {
      type: String,
      trim: true,
      default: '',
      maxlength: 100,
    },
    departmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
    tokenVersion: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

companyMembershipSchema.index({ companyId: 1, userId: 1 }, { unique: true });
companyMembershipSchema.index({ companyId: 1, employeeId: 1 }, { unique: true });
companyMembershipSchema.index({ userId: 1, status: 1 });

export const CompanyMembership = mongoose.model('CompanyMembership', companyMembershipSchema);
