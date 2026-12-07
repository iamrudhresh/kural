// Retrying a connection that never opened.
//
// Node's fetch abandons a TCP connect after 10 seconds, and that limit cannot
// be raised without depending on undici. A cold DNS lookup on an unfamiliar
// network can exceed it, which makes the first call of a session the one most
// likely to fail — on a demo day, the worst possible moment.
//
// Trying again costs a moment and usually succeeds, because the lookup is
// cached by then. It also covers a momentary drop in a weak connection.
// Retrying a rejected key or exhausted credit, by contrast, can never help,
// so only connection failures and server faults are retried.

export interface RetryOptions {
  /** Extra attempts after the first. Default 2. */
  retries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Sends a request, retrying a failed connection or a 5xx reply.
 * A 4xx reply is returned as it is, for the caller to interpret.
 *
 * @param send one attempt; must build any single-use body itself
 * @param describe what is being reached, for the error message
 */
export async function sendWithRetry(
  send: () => Promise<Response>,
  describe: string,
  options: RetryOptions = {},
): Promise<Response> {
  const retries = options.retries ?? 2;
  const sleep = options.sleep ?? defaultSleep;

  let networkError: Error | null = null;
  for (let tries = 0; tries <= retries; tries++) {
    if (tries > 0) await sleep(300 * 3 ** (tries - 1));
    try {
      const res = await send();
      // A server fault may be momentary; keep trying while attempts remain.
      if (res.status >= 500 && tries < retries) continue;
      return res;
    } catch (err) {
      networkError = err as Error;
    }
  }

  const why = networkError?.message || 'unknown error';
  throw new Error(
    `Could not reach ${describe} after ${retries + 1} attempt(s): ${why}. ` +
    'Check the network; a cold connection can take longer than fetch allows.',
  );
}
