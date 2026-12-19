import mongoose from 'mongoose';

export const PROJECT_STATUSES = ['planned', 'active', 'on_hold', 'completed', 'archived'];

const projectSchema = new mongoose.Schema(
  {
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Company',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    code: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'PRJ',
      maxlength: 12,
    },
    category: {
      type: String,
      trim: true,
      default: 'Engineering',
      maxlength: 60,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },
    startDate: {
      type: Date,
      default: null,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: PROJECT_STATUSES,
      default: 'active',
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    taskSeq: {
      type: Number,
      default: 0,
      min: 0,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

projectSchema.index({ companyId: 1, status: 1 });
projectSchema.index({ companyId: 1, dueDate: 1 });
projectSchema.index({ companyId: 1, ownerId: 1 });

export const Project = mongoose.model('Project', projectSchema);
