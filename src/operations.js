export const DEFAULT_RETRIES = 2;

export function createRetryPolicy({ retries = DEFAULT_RETRIES, delayMs = 250 } = {}) {
  const maxRetries = Math.max(0, Math.floor(retries));
  return {
    async run(operation) {
      let attempts = 0;
      while (attempts <= maxRetries) {
        attempts += 1;
        try {
          return { ok: true, attempts, value: await operation(attempts) };
        } catch (error) {
          if (attempts > maxRetries) return { ok: false, attempts, error };
          if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }
  };
}
