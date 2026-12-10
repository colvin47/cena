export function hasReachedPlayThreshold(currentTime: number, duration: number, thresholdSeconds = 30) {
  if (!Number.isFinite(currentTime) || currentTime < 0) return false;
  if (currentTime >= thresholdSeconds) return true;
  return Number.isFinite(duration) && duration > 0 && currentTime / duration >= 0.5;
}
