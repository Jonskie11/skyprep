export const MESSAGE_EDIT_WINDOW_MS = 10 * 60 * 1000;

export function messageEditRemaining(message, userId, now = Date.now()) {
  if (!message || message.senderId !== userId || message.kind !== 'text' || message.encrypted) return 0;
  const createdAt = new Date(message.createdAt).getTime();
  if (!Number.isFinite(createdAt)) return 0;
  return Math.max(0, createdAt + MESSAGE_EDIT_WINDOW_MS - now);
}

export function canEditMessage(message, userId, now = Date.now()) {
  return messageEditRemaining(message, userId, now) > 0;
}
