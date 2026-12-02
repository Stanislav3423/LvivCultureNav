/**
 * Обмеження частоти: кожен виклик повертає проміс, що виконується не раніше ніж
 * через minIntervalMs після попереднього слоту (політика OSRM: ≤ 1 запит/с).
 */
export function createThrottle(minIntervalMs: number): () => Promise<void> {
  let nextSlot = 0;
  return async function waitForSlot() {
    const now = Date.now();
    const wait = Math.max(0, nextSlot - now);
    nextSlot = Math.max(now, nextSlot) + minIntervalMs;
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
  };
}

/**
 * Ліміт запитів у ковзному вікні: allow() повертає false, якщо за останні windowMs
 * уже було max дозволених викликів. Захищає платний API від зловживань на кіоску.
 */
export function createRateLimiter(max: number, windowMs: number, now: () => number = Date.now) {
  const calls: number[] = [];
  return function allow(): boolean {
    const t = now();
    while (calls.length && t - calls[0] > windowMs) calls.shift();
    if (calls.length >= max) return false;
    calls.push(t);
    return true;
  };
}
