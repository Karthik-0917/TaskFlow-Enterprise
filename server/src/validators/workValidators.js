import { z } from 'zod';
import { PROJECT_STATUSES } from '../models/Project.js';
import { PROJECT_ROLES } from '../models/ProjectMembership.js';
import { TASK_PRIORITIES, TASK_STATUSES } from '../models/Task.js';
import { REVIEW_DECISIONS } from '../models/Review.js';
import { isValidCalendarDate } from '../utils/dates.js';
import { isSafeHttpUrl } from '../utils/urls.js';

const dateStringSchema = z
  .string()
  .trim()
  .min(1)
  .refine(isValidCalendarDate, {
    message: 'Invalid calendar date (use YYYY-MM-DD or valid ISO-8601 datetime)',
  });

export const createProjectSchema = z.object({
  name: z.string().trim().min(2).max(140),
  code: z.string().trim().toUpperCase().min(2).max(12).optional(),
  category: z.string().trim().max(60).optional().default('Engineering'),
  description: z.string().trim().max(2000).optional().default(''),
  startDate: dateStringSchema.nullable().optional(),
  dueDate: dateStringSchema.nullable().optional(),
  status: z.enum(PROJECT_STATUSES).optional().default('active'),
  teamIds: z.array(z.string()).optional().default([]),
  memberUserIds: z.array(z.string()).optional().default([]),
});

export const updateProjectSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  category: z.string().trim().max(60).optional(),
  description: z.string().trim().max(2000).optional(),
  startDate: dateStringSchema.nullable().optional(),
  dueDate: dateStringSchema.nullable().optional(),
  status: z.enum(PROJECT_STATUSES).optional(),
});

export const addProjectMemberSchema = z
  .object({
    targetType: z.enum(['user', 'team']),
    userId: z.string().optional(),
    teamId: z.string().optional(),
    projectRole: z.enum(PROJECT_ROLES).optional().default('contributor'),
  })
  .superRefine((data, ctx) => {
    if (data.targetType === 'user' && !data.userId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['userId'], message: 'userId is required' });
    }
    if (data.targetType === 'team' && !data.teamId) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['teamId'], message: 'teamId is required' });
    }
  });

export const createTaskSchema = z.object({
  projectId: z.string().min(1),
  teamId: z.string().nullable().optional().default(null),
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(3000).optional().default(''),
  assignedTo: z.string().min(1),
  priority: z.enum(TASK_PRIORITIES).optional().default('medium'),
  dueDate: dateStringSchema,
});

export const updateTaskSchema = z.object({
  title: z.string().trim().min(2).max(180).optional(),
  description: z.string().trim().max(3000).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  progressPercent: z.number().min(0).max(100).optional(),
  blockerReason: z.string().trim().max(1000).optional(),
  dueDate: dateStringSchema.optional(),
  teamId: z.string().nullable().optional(),
});

export const assignTaskSchema = z.object({
  assignedTo: z.string().min(1),
  teamId: z.string().nullable().optional(),
});

export const addTaskNoteSchema = z.object({
  body: z.string().trim().min(1, 'Comment cannot be empty').max(1500),
});

export const createSubmissionSchema = z.object({
  workSummary: z.string().trim().min(5, 'Provide a meaningful work summary (min 5 chars)').max(4000),
  deliverableNotes: z.string().trim().max(2000).optional().default(''),
  deliverableLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(100),
        url: z
          .string()
          .trim()
          .max(500)
          .refine(isSafeHttpUrl, { message: 'Must be a valid http:// or https:// URL' }),
      })
    )
    .optional()
    .default([]),
});

export const reviewDecisionSchema = z
  .object({
    decision: z.enum(REVIEW_DECISIONS),
    comments: z.string().trim().max(2000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'revision_requested' && data.comments.trim().length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['comments'],
        message: 'Meaningful feedback (at least 5 characters) is required when requesting a revision',
      });
    }
  });

export const createTeamReportSchema = z.object({
  teamId: z.string().min(1),
  title: z.string().trim().min(3).max(160),
  reportPeriodStart: dateStringSchema,
  reportPeriodEnd: dateStringSchema,
  content: z.object({
    summary: z.string().trim().min(10, 'Summary must be at least 10 characters').max(4000),
    completedWork: z.string().trim().max(4000).optional().default(''),
    openWork: z.string().trim().max(4000).optional().default(''),
    blockers: z.string().trim().max(3000).optional().default(''),
  }),
});

export const updateTeamReportSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  reportPeriodStart: dateStringSchema.optional(),
  reportPeriodEnd: dateStringSchema.optional(),
  content: z
    .object({
      summary: z.string().trim().min(10).max(4000).optional(),
      completedWork: z.string().trim().max(4000).optional(),
      openWork: z.string().trim().max(4000).optional(),
      blockers: z.string().trim().max(3000).optional(),
    })
    .optional(),
});

export const reviewReportSchema = z
  .object({
    decision: z.enum(['approved', 'revision_requested']),
    expectedRevision: z.number().int().min(1).optional(),
    comments: z.string().trim().max(2000).optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.decision === 'revision_requested' && data.comments.trim().length < 5) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['comments'],
        message: 'Feedback (at least 5 characters) is required when requesting revisions',
      });
    }
  });
