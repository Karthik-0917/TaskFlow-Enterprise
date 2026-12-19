import mongoose from 'mongoose';

export const PROJECT_ROLES = ['owner', 'manager', 'lead', 'contributor'];

const projectMembershipSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    projectId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Project',
      required: true,
    },
    targetType: {
      type: String,
      enum: ['user', 'team'],
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    projectRole: {
      type: String,
      enum: PROJECT_ROLES,
      default: 'contributor',
    },
    status: {
      type: String,
      enum: ['active', 'inactive'],
      default: 'active',
    },
    addedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: true }
);

projectMembershipSchema.index({ companyId: 1, projectId: 1, status: 1 });
projectMembershipSchema.index(
  { companyId: 1, projectId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { targetType: 'user', userId: { $type: 'objectId' } } }
);
projectMembershipSchema.index(
  { companyId: 1, projectId: 1, teamId: 1 },
  { unique: true, partialFilterExpression: { targetType: 'team', teamId: { $type: 'objectId' } } }
);

export const ProjectMembership = mongoose.model('ProjectMembership', projectMembershipSchema);
