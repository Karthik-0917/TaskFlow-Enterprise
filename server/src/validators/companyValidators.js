import { z } from 'zod';
import { COMPANY_ROLES } from '../models/CompanyMembership.js';
import { TEAM_ROLES } from '../models/TeamMembership.js';
import { isValidTimeZone } from '../utils/dates.js';
import { isSafeHttpUrl } from '../utils/urls.js';

export const updateCompanyProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  industry: z.string().trim().max(80).optional(),
  logoUrl: z
    .string()
    .trim()
    .max(500)
    .refine((val) => val === '' || isSafeHttpUrl(val), {
      message: 'Logo URL must be a valid http:// or https:// URL',
    })
    .optional(),
  settings: z
    .object({
      defaultTheme: z.enum(['light', 'dark']).optional(),
      timezone: z
        .string()
        .trim()
        .max(60)
        .refine(isValidTimeZone, { message: 'Invalid IANA timezone identifier' })
        .optional(),
      employeeIdPrefix: z.string().trim().toUpperCase().min(2).max(10).optional(),
      requireSubmissionLinks: z.boolean().optional(),
    })
    .optional(),
});

export const createCompanyUserSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  employeeId: z.string().trim().toUpperCase().min(2).max(40).optional(),
  role: z.enum(COMPANY_ROLES).default('employee'),
  jobTitle: z.string().trim().max(100).optional().default(''),
  departmentId: z.string().trim().nullable().optional().default(null),
  temporaryPassword: z.string().min(8, 'Temporary password must be at least 8 characters').max(128),
});

export const updateCompanyUserSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  role: z.enum(COMPANY_ROLES).optional(),
  employeeId: z.string().trim().toUpperCase().min(2).max(40).optional(),
  jobTitle: z.string().trim().max(100).optional(),
  departmentId: z.string().trim().nullable().optional(),
});

export const updateUserStatusSchema = z.object({
  status: z.enum(['active', 'inactive']),
});

export const createDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().default(''),
});

export const updateDepartmentSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const createTeamSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(500).optional().default(''),
  departmentId: z.string().trim().nullable().optional().default(null),
});

export const updateTeamSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  description: z.string().trim().max(500).optional(),
  departmentId: z.string().trim().nullable().optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

export const addTeamMemberSchema = z.object({
  userId: z.string().trim().min(1),
  teamRole: z.enum(TEAM_ROLES).default('employee'),
});

export const updateTeamMemberSchema = z.object({
  teamRole: z.enum(TEAM_ROLES).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});
