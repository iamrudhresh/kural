// A small fixed-window limit per caller, kept in memory.
//
// It protects a paid speech key behind a public link, not a bank: each server instance
// counts on its own and a restart forgets. When it says no, the phone falls back to the
// browser's own recognition, so a limited person can still record their day.

export interface Limiter {
  /** True if this caller may go ahead now. */
  take(key: string, now?: number): boolean;
}

export function fixedWindow(limit: number, windowMs: number, maxKeys = 5000): Limiter {
  const seen = new Map<string, { start: number; count: number }>();
  return {
    take(key, now = Date.now()) {
      const hit = seen.get(key);
      if (!hit || now - hit.start >= windowMs) {
        if (!hit && seen.size >= maxKeys) {
          // Forget the oldest caller rather than grow without bound.
          const oldest = seen.keys().next().value;
          if (oldest !== undefined) seen.delete(oldest);
        }
        seen.set(key, { start: now, count: 1 });
        return true;
      }
      if (hit.count >= limit) return false;
      hit.count += 1;
      return true;
    },
  };
}

/** The caller's address as the platform reports it; one bucket for unknown callers. */
export function callerOf(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip') || 'unknown';
}
