import { AuditLog } from '../models/AuditLog.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordHash',
  'newPassword',
  'currentPassword',
  'temporaryPassword',
  'token',
  'jwt',
  'secret',
]);

function sanitizeMetadata(input) {
  if (!input || typeof input !== 'object') return {};
  if (Array.isArray(input)) return input.map((item) => sanitizeMetadata(item));

  const clean = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(key)) continue;
    if (value && typeof value === 'object' && !(value instanceof Date)) {
      clean[key] = sanitizeMetadata(value);
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

export async function recordAudit({
  companyId = null,
  actor = null,
  actorRole = 'system',
  action,
  resourceType,
  resourceId = null,
  metadata = {},
}) {
  try {
    await AuditLog.create({
      companyId,
      actorId: actor?._id || actor?.id || null,
      actorName: actor?.name || 'System',
      actorRole,
      action,
      resourceType,
      resourceId,
      metadata: sanitizeMetadata(metadata),
    });
  } catch (err) {
    // Audit failure is logged safely without leaking credentials
    console.error('[AuditLog Error]', err.message);
  }
}
