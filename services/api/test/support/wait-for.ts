// W1-C: the anonymous guardian-link routes answer first and do their writes and sends afterwards
// (runInBackground), so e2e specs wait for the observable effect instead of reading it straight after the response.
export async function waitFor<T>(read: () => Promise<T> | T, done: (value: T) => boolean = Boolean, timeoutMs = 5000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (done(value)) return value;
    if (Date.now() > deadline) throw new Error('waitFor: timed out waiting for the background work to finish');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

// Gives background work that is expected to do NOTHING time to prove it.
export const settle = (ms = 150): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));
