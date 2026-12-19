import mongoose from 'mongoose';

export const TASK_PRIORITIES = ['low', 'medium', 'high', 'urgent'];
export const TASK_STATUSES = [
  'todo',
  'in_progress',
  'under_review',
  'revision_required',
  'completed',
  'blocked',
];

const progressNoteSchema = new mongoose.Schema(
  {
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1500,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: true }
);

const taskSchema = new mongoose.Schema(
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
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Team',
      default: null,
    },
    taskCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'TSK-1',
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 180,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 3000,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    priority: {
      type: String,
      enum: TASK_PRIORITIES,
      default: 'medium',
    },
    status: {
      type: String,
      enum: TASK_STATUSES,
      default: 'todo',
    },
    progressPercent: {
      type: Number,
      min: 0,
      max: 100,
      default: 0,
    },
    blockerReason: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    progressNotes: [progressNoteSchema],
  },
  { timestamps: true }
);

taskSchema.index({ companyId: 1, projectId: 1, status: 1 });
taskSchema.index({ companyId: 1, projectId: 1, taskCode: 1 }, { unique: true });
taskSchema.index({ companyId: 1, assignedTo: 1, status: 1 });
taskSchema.index({ companyId: 1, dueDate: 1 });
taskSchema.index({ companyId: 1, teamId: 1, status: 1 });

export const Task = mongoose.model('Task', taskSchema);
