import mongoose from 'mongoose';

export const TEAM_ROLES = ['manager', 'team_lead', 'employee'];

const teamMembershipSchema = new mongoose.Schema(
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
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    teamRole: {
      type: String,
      enum: TEAM_ROLES,
      required: true,
      default: 'employee',
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
    joinedAt: {
      type: Date,
      default: Date.now,
    },
    endedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

teamMembershipSchema.index({ companyId: 1, teamId: 1, userId: 1 }, { unique: true });
teamMembershipSchema.index({ companyId: 1, userId: 1, status: 1 });
teamMembershipSchema.index({ companyId: 1, teamId: 1, teamRole: 1, status: 1 });

export const TeamMembership = mongoose.model('TeamMembership', teamMembershipSchema);
