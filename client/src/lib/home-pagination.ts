export function mergeById<T extends { id: number }>(current: T[], incoming: T[]) {
  const merged = new Map(current.map(item => [item.id, item]));
  incoming.forEach(item => merged.set(item.id, item));
  return [...merged.values()];
}
