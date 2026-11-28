/**
 * The public demo runs on free hosting that puts its services to sleep after a while without visits. The
 * first request then fails (the API answers 502 while the vision service wakes) or cannot connect at all,
 * usually for one or two minutes (a cold start of the vision image has taken three). Instead of an error, the
 * library keeps retrying while it explains the wait.
 */

/** How long to keep retrying before giving up; a cold start of both services can take a few minutes. */
export const WAKE_WINDOW_MS = 240_000
/**
 * Cap on a single attempt. While a service wakes, a request can hang instead of failing; without a cap the
 * retries above never start and the page waits forever. Longer than the API's own cap on the vision service,
 * so a slow wake normally comes back as a 502 from the API rather than as a client timeout.
 */
export const WAKE_ATTEMPT_TIMEOUT_MS = 20_000
/** A load still running after this long is probably a sleeping service: say so. */
export const SLOW_LOAD_MS = 4_000
const RETRY_DELAYS_MS = [2_000, 3_000, 5_000]

/** Pause before retry number `attempt` (0-based). */
export function wakeRetryDelay(attempt: number): number {
  return RETRY_DELAYS_MS[Math.min(Math.max(attempt, 0), RETRY_DELAYS_MS.length - 1)]
}

/**
 * Whether a failed load is worth retrying: no answer at all (`status` undefined) or a server error, still
 * within the wake window. A 4xx is a real answer, not a sleeping service.
 */
export function shouldKeepWaking(status: number | undefined, elapsedMs: number): boolean {
  return (status === undefined || status >= 500) && elapsedMs < WAKE_WINDOW_MS
}
