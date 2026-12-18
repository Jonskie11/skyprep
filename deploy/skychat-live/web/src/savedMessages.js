export function toggleSavedId(ids, id) {
  if (!id) return ids;
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

export function removeSavedId(ids, id) {
  return ids.filter((item) => item !== id);
}

export function savedMessagesFor(ids, messages) {
  const byId = new Map((messages || []).map((message) => [message.id, message]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

export function missingSavedIds(ids, messages) {
  const known = new Set((messages || []).map((message) => message.id));
  return ids.filter((id) => !known.has(id));
}
