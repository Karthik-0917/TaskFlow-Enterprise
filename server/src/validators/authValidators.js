import { z } from 'zod';

export const registerCompanySchema = z.object({
  companyName: z.string().trim().min(2, 'Company name is required').max(120),
  desiredSlug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2, 'Workspace slug must be at least 2 characters')
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
  businessEmail: z.string().trim().email('Valid business email is required'),
  contactName: z.string().trim().min(2, 'Representative name is required').max(100),
  phone: z.string().trim().max(40).optional().default(''),
  industry: z.string().trim().max(80).optional().default('Technology'),
  companySize: z.string().trim().max(40).optional().default('10-50'),
  notes: z.string().trim().max(1000).optional().default(''),
});

export const loginSchema = z
  .object({
    mode: z.enum(['workspace', 'platform']).optional().default('workspace'),
    workspaceSlug: z.string().trim().toLowerCase().optional(),
    employeeId: z.string().trim().toUpperCase().optional(),
    email: z.string().trim().toLowerCase().email().optional(),
    password: z.string().min(1, 'Password is required'),
  })
  .superRefine((data, ctx) => {
    if (data.mode === 'platform') {
      if (!data.email) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['email'],
          message: 'Email is required for platform administrator sign-in',
        });
      }
    } else {
      if (!data.workspaceSlug) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['workspaceSlug'],
          message: 'Workspace slug is required',
        });
      }
      if (!data.employeeId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['employeeId'],
          message: 'Employee ID is required',
        });
      }
    }
  });

export const switchCompanySchema = z.object({
  workspaceSlug: z.string().trim().toLowerCase().min(2),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128, 'Password too long'),
});

export const updatePreferencesSchema = z.object({
  themePreference: z.enum(['light', 'dark']).optional(),
  name: z.string().trim().min(2).max(100).optional(),
});
