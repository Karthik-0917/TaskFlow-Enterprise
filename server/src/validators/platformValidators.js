import { z } from 'zod';
import { COMPANY_STATUSES } from '../models/Company.js';

export const approveRegistrationSchema = z.object({
  adminEmployeeId: z.string().trim().toUpperCase().min(2).max(40).optional().default('ADM-001'),
  temporaryPassword: z.string().min(8).max(128).optional(),
  reviewNotes: z.string().trim().max(500).optional().default('Approved for workspace provisioning.'),
});

export const rejectRegistrationSchema = z.object({
  reviewNotes: z.string().trim().min(5, 'Rejection reason is required (at least 5 characters)').max(500),
});

export const createManualCompanySchema = z.object({
  name: z.string().trim().min(2).max(120),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, 'Slug can only contain lowercase letters, numbers, and hyphens'),
  industry: z.string().trim().max(80).optional().default('Technology'),
  status: z.enum(['active', 'approved', 'suspended']).optional().default('active'),
  adminName: z.string().trim().min(2).max(100),
  adminEmail: z.string().trim().email(),
  adminEmployeeId: z.string().trim().toUpperCase().min(2).max(40).optional().default('ADM-001'),
  temporaryPassword: z.string().min(8, 'Temporary password must be at least 8 characters').max(128),
});

export const updateCompanyStatusSchema = z.object({
  status: z.enum(COMPANY_STATUSES),
  reason: z.string().trim().min(3, 'A reason for status change is required').max(500),
});
