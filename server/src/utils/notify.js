import { Notification } from '../models/Notification.js';

export async function createNotification({
  companyId = null,
  recipientId,
  type,
  title,
  message,
  resourceType = '',
  resourceId = null,
}) {
  if (!recipientId) return null;
  try {
    return await Notification.create({
      companyId,
      recipientId,
      type,
      title,
      message,
      resourceType,
      resourceId,
    });
  } catch (err) {
    console.error('[Notification Error]', err.message);
    return null;
  }
}

export async function notifyMany(recipientIds, payload) {
  const uniqueIds = [...new Set(recipientIds.filter(Boolean).map((id) => id.toString()))];
  if (uniqueIds.length === 0) return [];
  return Promise.all(
    uniqueIds.map((recipientId) => createNotification({ ...payload, recipientId }))
  );
}
